import { describe, expect, it } from "@/test-utils/test-runner";
import {
  createOrganisationSchema,
  createProjectSchema,
  createRoleSchema,
  updateThemeSchema,
} from "../validation/phase1";
import {
  DEFAULT_THEME_TOKENS,
  mergeThemeWithDefaults,
  themeToCssVariables,
} from "../theme/tokens";

describe("Phase 1 validation schemas", () => {
  it("validates organisation creation payload", () => {
    const parsed = createOrganisationSchema.parse({
      name: "MedixDeck",
      description: "Clinical AI operations",
    });
    expect(parsed.name).toBe("MedixDeck");
    expect(parsed.description).toBe("Clinical AI operations");
  });

  it("rejects short organisation names and invalid slugs", () => {
    expect(() =>
      createOrganisationSchema.parse({ name: "A", slug: "Bad Slug!" })
    ).toThrow();
  });

  it("validates project visibility and defaults", () => {
    const parsed = createProjectSchema.parse({ name: "YC S27" });
    expect(parsed.visibility).toBe("organisation");
    expect(parsed.status).toBe("active");
  });

  it("rejects custom roles with invalid keys or empty permissions", () => {
    expect(() =>
      createRoleSchema.parse({
        name: "Guest",
        key: "Invalid Key",
        permissions: [],
      })
    ).toThrow();
  });

  it("normalizes and validates all 7 theme hex colours", () => {
    const parsed = updateThemeSchema.parse({
      obsidian: "#0b0b0c",
      charcoal: "#242426",
      antique_gold: "#b08d57",
      deep_antique_gold: "#92713d",
      champagne: "#e6d5b8",
      ivory: "#f3efe6",
      muted_ivory: "#d8d1c4",
    });
    expect(parsed.obsidian).toBe("#0B0B0C");
    expect(parsed.antique_gold).toBe("#B08D57");
  });

  it("rejects non-hex theme values", () => {
    expect(() =>
      updateThemeSchema.parse({
        ...DEFAULT_THEME_TOKENS,
        obsidian: "rgb(0,0,0)",
      })
    ).toThrow();
  });
});

describe("Theme token helpers", () => {
  it("falls back to Regal Phoenix defaults for missing or invalid fields", () => {
    const merged = mergeThemeWithDefaults({
      obsidian: "#111215",
      ivory: "not-a-color",
    });
    expect(merged.obsidian).toBe("#111215");
    expect(merged.ivory).toBe(DEFAULT_THEME_TOKENS.ivory);
  });

  it("maps theme tokens to CSS custom properties", () => {
    const vars = themeToCssVariables({ antique_gold: "#c09858" });
    expect(vars["--antique-gold"]).toBe("#C09858");
    expect(vars["--obsidian"]).toBe("#0B0B0C");
  });
});
