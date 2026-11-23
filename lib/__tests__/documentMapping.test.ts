import test from "node:test";
import assert from "node:assert/strict";
import {
  EXCEL_REVIEWER_COMMENT_CELL,
  EXCEL_WORK_TYPE_CELL,
  resolveExcelCategoryMark,
  resolveReviewerCommentText,
} from "../documentMapping.ts";

test("resolveExcelCategoryMark maps all 7 SQCDMPE and 3 legacy categories without returning null", () => {
  const categories = [
    "Safety",
    "Quality",
    "Cost",
    "Delivery",
    "Morale",
    "Productivity",
    "Environment",
    "Safety / 5S / Lingkungan",
    "Quality / Product Improvement",
    "Cost Down / Efisiensi Biaya Operasional",
  ];
  for (const cat of categories) {
    const res = resolveExcelCategoryMark(cat);
    assert.ok(res && res.cell && res.markText.includes("✓"), `Missing mapping for ${cat}`);
  }
  assert.equal(resolveExcelCategoryMark("Morale")?.markText, "✓ MORALE");
  assert.equal(resolveExcelCategoryMark("Safety / 5S / Lingkungan")?.cell, resolveExcelCategoryMark("Safety")?.cell);
  assert.equal(resolveExcelCategoryMark("Quality / Product Improvement")?.cell, resolveExcelCategoryMark("Quality")?.cell);
  assert.equal(resolveExcelCategoryMark("Cost Down / Efisiensi Biaya Operasional")?.cell, resolveExcelCategoryMark("Cost")?.cell);
  assert.equal(resolveExcelCategoryMark(undefined), null);
  assert.equal(resolveExcelCategoryMark(null), null);
  assert.equal(resolveExcelCategoryMark("UnknownCategory"), null);
});

test("resolveReviewerCommentText prefers reviewNote and falls back to assessment.notes", () => {
  assert.equal(resolveReviewerCommentText({ reviewNote: "  Mantap  " }), "Mantap");
  assert.equal(resolveReviewerCommentText({ reviewNote: "   ", assessment: { notes: "Catatan rubrik" } }), "Catatan rubrik");
  assert.equal(resolveReviewerCommentText({ assessment: { notes: "Catatan rubrik" } }), "Catatan rubrik");
  assert.equal(resolveReviewerCommentText({}), "-");
});

test("Excel cell constants are valid non-empty cell addresses", () => {
  assert.match(EXCEL_WORK_TYPE_CELL, /^[A-Z]+\d+$/);
  assert.match(EXCEL_REVIEWER_COMMENT_CELL, /^[A-Z]+\d+$/);
});
