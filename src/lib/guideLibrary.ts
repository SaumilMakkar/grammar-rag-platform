import { STYLE_GUIDES, StyleGuide } from "@/data/styleGuides";

/** The built-in guides, without their (large) text, for listing in the UI. */
export type GuideSummary = Omit<StyleGuide, "content">;

export function listGuides(): GuideSummary[] {
  return STYLE_GUIDES.map(({ content: _content, ...summary }) => summary);
}

export function getGuide(id: unknown): StyleGuide | undefined {
  return typeof id === "string" ? STYLE_GUIDES.find((g) => g.id === id) : undefined;
}
