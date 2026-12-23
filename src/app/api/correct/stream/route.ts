import { NextRequest,NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { retrieveGuidance } from "@/lib/guidanceRetrieval";
import { orderGuidance } from "@/lib/guidance";
import { streamCorrectText } from "@/lib/groq";
import { createMetaSplitter, META_MARKER, parseStreamMeta } from "@/lib/correctionParsing";
import { getHistoryCollection } from "@/lib/db";
import { CorrectionRequest, RetrievalLogEntry } from "@/types";
import {checkRateLimit} from "@/lib/rateLimit";
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return new Response("Unauthorized", { status: 401 });
  const userId = (session.user as { id: string }).id;

  const body = (await req.json()) as CorrectionRequest;
  const auto = body.auto === true; // as-you-type check rather than a button click

  const limit = checkRateLimit(userId, auto ? "live" : "manual");
  if(!limit.allowed){
     return NextResponse.json(
      { error: "Rate limit exceeded. Try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  if (!body.text || !body.text.trim()) {
    return new Response("text is required", { status: 400 });
  }

  // Failures here must come back as a readable error. An uncaught throw becomes an empty
  // 500, which the client would show as a blank result.
  let guidance;
  let groqStream;
  try {
    guidance = orderGuidance(await retrieveGuidance(body.text, userId));
    groqStream = await streamCorrectText(body.text, guidance, body.tone, body.translateTo, body.language);
  } catch (err) {
    console.error("Streaming correction failed before the first token:", err);
    return NextResponse.json({ error: "Correction failed. Please try again." }, { status: 500 });
  }

  const splitter = createMetaSplitter();
  // Set when the client disconnects (e.g. the user kept typing and the check was superseded).
  let cancelled = false;

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      try {
        for await (const chunk of groqStream) {
          if (cancelled) break;
          const delta = chunk.choices[0]?.delta?.content ?? "";
          if (!delta) continue;
          // Forward the corrected text live, but never the raw metadata: the model
          // answers with rule *numbers*, which are resolved to rule text below.
          const forward = splitter.push(delta);
          if (forward) controller.enqueue(encoder.encode(forward));
        }
      } catch (err) {
        // Aborting the upstream request on cancel makes the iterator throw; that's expected.
        if (!cancelled) throw err;
      } finally {
        // Nobody is listening any more: don't enqueue into a cancelled stream, and don't
        // record half a correction.
        if (!cancelled) {
          const { flush, corrected: correctedPart, metaRaw } = splitter.finish();
          const meta = parseStreamMeta(metaRaw, guidance);

          // Flush any held-back tail, then send the metadata with rule text resolved.
          if (flush) controller.enqueue(encoder.encode(flush));
          controller.enqueue(encoder.encode(`\n${META_MARKER}\n${JSON.stringify(meta)}`));
          controller.close();

          // Live checks fire on every typing pause; saving each one would flood the history.
          if (!auto) {
            // Runs after the response is already sent — safe on Railway's
            // persistent runtime, unlike short-lived serverless functions.
            const retrievalLog: RetrievalLogEntry[] = guidance.map((g) => ({
              ruleText: g.text,
              kind: g.kind,
              score: g.score,
              wasApplied: meta.appliedRules.includes(g.text)
            }));

            const history = await getHistoryCollection();
            await history.insertOne({
              userId,
              input: body.text,
              output: { corrected: correctedPart?.trim() ?? "", ...meta },
              tone: body.tone ?? null,
              translateTo: body.translateTo ?? null,
              retrieval: retrievalLog,
              createdAt: new Date()
            });
          }
        }
      }
    },
    cancel() {
      cancelled = true;
      groqStream.controller.abort(); // stop paying for tokens nobody will read
    }
  });

  return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
