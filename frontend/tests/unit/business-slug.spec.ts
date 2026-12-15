import { expect, test } from "@playwright/test";
import {
  isValidBusinessSlug,
  slugFromBusinessName,
} from "../../lib/business-slug";

test.describe("slugFromBusinessName", () => {
  test("builds a lowercase hyphenated slug from a business name", () => {
    expect(slugFromBusinessName("Acme Digital Solutions")).toBe(
      "acme-digital-solutions",
    );
    expect(slugFromBusinessName("  Hello   World  ")).toBe("hello-world");
  });

  test("strips punctuation and accents", () => {
    expect(slugFromBusinessName("Café & Co.")).toBe("cafe-co");
    expect(isValidBusinessSlug(slugFromBusinessName("Café & Co."))).toBe(true);
  });

  test("rejects names that contain no letters or numbers", () => {
    expect(slugFromBusinessName("!!!")).toBe("");
    expect(isValidBusinessSlug("")).toBe(false);
  });
});
