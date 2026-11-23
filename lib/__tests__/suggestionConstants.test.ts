import test from "node:test";
import assert from "node:assert/strict";
import {
  SQCDMPE_CATEGORIES,
  LEGACY_CATEGORIES,
  ALL_VALID_CATEGORIES,
  WORK_TYPES,
  isLegacyCategory,
  isCostCategory,
  getCategoryMeta,
} from "../suggestionConstants.ts";

test("SQCDMPE_CATEGORIES has exact 7 categories and WORK_TYPES has Office & Non-Office", () => {
  assert.deepEqual([...SQCDMPE_CATEGORIES], [
    "Safety",
    "Quality",
    "Cost",
    "Delivery",
    "Morale",
    "Productivity",
    "Environment",
  ]);
  assert.deepEqual([...WORK_TYPES], ["Office", "Non-Office"]);
  assert.equal(ALL_VALID_CATEGORIES.length, SQCDMPE_CATEGORIES.length + LEGACY_CATEGORIES.length);
});

test("isLegacyCategory, isCostCategory, and getCategoryMeta handle SQCDMPE, legacy, and empty values", () => {
  assert.equal(isLegacyCategory("Safety / 5S / Lingkungan"), true);
  assert.equal(isLegacyCategory("Safety"), false);
  assert.equal(isCostCategory("Cost"), true);
  assert.equal(isCostCategory("Cost Down / Efisiensi Biaya Operasional"), true);
  assert.equal(isCostCategory("Quality"), false);
  assert.equal(getCategoryMeta("Morale").shortLabel, "Morale");
  assert.equal(getCategoryMeta(undefined).shortLabel, "Lainnya");
});

test("all SQCDMPE and legacy categories return consistent metadata and edge-case fallbacks", () => {
  for (const cat of SQCDMPE_CATEGORIES) {
    const meta = getCategoryMeta(cat);
    assert.equal(meta.label, cat);
    assert.equal(meta.shortLabel, cat);
    assert.equal(meta.isLegacy, false);
    assert.ok(meta.badgeClass.length > 0);
  }

  for (const legacyCat of LEGACY_CATEGORIES) {
    assert.equal(isLegacyCategory(legacyCat), true);
    const meta = getCategoryMeta(legacyCat);
    assert.equal(meta.label, legacyCat);
    assert.equal(meta.isLegacy, true);
    assert.ok(meta.badgeClass.includes("slate"));
  }

  assert.equal(isLegacyCategory(null), false);
  assert.equal(isLegacyCategory(""), false);
  assert.equal(isCostCategory(null), false);
  assert.equal(getCategoryMeta(null).shortLabel, "Lainnya");
  assert.equal(getCategoryMeta("").label, "Lainnya");
  assert.equal(getCategoryMeta("Custom").label, "Custom");
  assert.equal(getCategoryMeta("Custom").isLegacy, false);
});
