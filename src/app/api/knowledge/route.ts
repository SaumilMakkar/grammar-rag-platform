import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  KnowledgeLimitError,
  MAX_DOCUMENT_CHARS,
  deleteSource,
  ingestDocument,
  listSources
} from "@/lib/knowledge";

async function currentUserId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return session?.user ? (session.user as { id: string }).id : null;
}

export async function GET() {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await listSources(userId));
}

// Upload (or replace) a style guide: chunked, embedded and indexed for retrieval.
export async function POST(req: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { source?: unknown; text?: unknown };
  const source = typeof body.source === "string" ? body.source.trim().slice(0, 100) : "";
  const text = typeof body.text === "string" ? body.text : "";

  if (!source) return NextResponse.json({ error: "source (document name) is required" }, { status: 400 });
  if (!text.trim()) return NextResponse.json({ error: "text is required" }, { status: 400 });
  if (text.length > MAX_DOCUMENT_CHARS) {
    return NextResponse.json(
      { error: `Document is too large (max ${MAX_DOCUMENT_CHARS.toLocaleString()} characters).` },
      { status: 413 }
    );
  }

  try {
    const { chunks } = await ingestDocument(userId, source, text);
    return NextResponse.json({ source, chunks }, { status: 201 });
  } catch (err) {
    if (err instanceof KnowledgeLimitError) {
      return NextResponse.json({ error: err.message }, { status: 422 });
    }
    console.error("Knowledge ingest failed:", err);
    return NextResponse.json({ error: "Couldn't index that document." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const source = req.nextUrl.searchParams.get("source");
  if (!source) return NextResponse.json({ error: "source is required" }, { status: 400 });

  const deleted = await deleteSource(userId, source);
  return NextResponse.json({ deleted });
}
