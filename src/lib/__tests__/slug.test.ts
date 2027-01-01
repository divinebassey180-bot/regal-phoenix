import { describe, expect, it } from "@/test-utils/test-runner";
import { generateSlug, makeUniqueSlug } from "../slug";

describe("generateSlug", () => {
  it("normalizes spaces, uppercase, and punctuation into a clean slug", () => {
    expect(generateSlug("Gen-GPT: Clinical AI Assistant (v2.0)!")).toBe(
      "gen-gpt-clinical-ai-assistant-v2-0"
    );
  });

  it("collapses repeated hyphens and trims leading/trailing hyphens", () => {
    expect(generateSlug("  --- Regal   Phoenix ---  ")).toBe("regal-phoenix");
  });

  it("falls back to 'entry' when input produces an empty slug", () => {
    expect(generateSlug("!!!   @@@")).toBe("entry");
  });
});

describe("makeUniqueSlug", () => {
  it("returns base slug when not taken", () => {
    expect(makeUniqueSlug("gen-gpt", ["other-project"])).toBe("gen-gpt");
  });

  it("appends incremental numeric suffix on collision", () => {
    expect(makeUniqueSlug("gen-gpt", ["gen-gpt", "gen-gpt-2"])).toBe(
      "gen-gpt-3"
    );
  });
});
