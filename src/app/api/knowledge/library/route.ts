import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getGuide, listGuides } from "@/lib/guideLibrary";
import { KnowledgeLimitError, deleteLibraryGuide, ingestDocument, listSources } from "@/lib/knowledge";

async function currentUserId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return session?.user ? (session.user as { id: string }).id : null;
}

// The built-in guides, each marked with whether this user has enabled it.
export async function GET() {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const enabled = new Set((await listSources(userId)).map((s) => s.libraryId).filter(Boolean));
  return NextResponse.json(listGuides().map((g) => ({ ...g, enabled: enabled.has(g.id) })));
}

// Enable a guide: it's indexed into this user's own knowledge base, so retrieval, limits
// and deletion all work exactly like an uploaded document.
export async function POST(req: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = (await req.json().catch(() => ({}))) as { id?: unknown };
  const guide = getGuide(id);
  if (!guide) return NextResponse.json({ error: "Unknown guide" }, { status: 404 });

  try {
    const { chunks } = await ingestDocument(userId, guide.title, guide.content, guide.id);
    return NextResponse.json({ id: guide.id, chunks }, { status: 201 });
  } catch (err) {
    if (err instanceof KnowledgeLimitError) {
      return NextResponse.json({ error: err.message }, { status: 422 });
    }
    console.error("Enabling library guide failed:", err);
    return NextResponse.json({ error: "Couldn't add that guide." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const id = req.nextUrl.searchParams.get("id");
  if (!getGuide(id)) return NextResponse.json({ error: "Unknown guide" }, { status: 404 });

  const deleted = await deleteLibraryGuide(userId, id as string);
  return NextResponse.json({ deleted });
}
