import {
  LEGACY_CATEGORIES,
  SQCDMPE_CATEGORIES,
  type LegacyCategory,
  type SqcdmpeCategory,
} from "./suggestionConstants.ts";

export interface ExcelCategoryMark {
  cell: string;
  markText: string;
}

/** Verified cell address for Area Kerja (Office / Non-Office) in Form sheet (merged K10:Q10). */
export const EXCEL_WORK_TYPE_CELL = "K10";

/** Verified cell address for Reviewer Comment body in Form sheet (merged J49:O51 below J48 header). */
export const EXCEL_REVIEWER_COMMENT_CELL = "J49";

const SQCDMPE_MARK_MAP: Record<SqcdmpeCategory, ExcelCategoryMark> = {
  Safety: { cell: "E7", markText: "✓ SAFETY" },
  Quality: { cell: "G7", markText: "✓ QUALITY" },
  Cost: { cell: "I7", markText: "✓ COST" },
  Delivery: { cell: "J7", markText: "✓ DELIVERY" },
  Morale: { cell: "L7", markText: "✓ MORALE" },
  Productivity: { cell: "M7", markText: "✓ PRODUKTIVITY" },
  Environment: { cell: "P7", markText: "✓ ENVIRONMENT" },
};

const LEGACY_TO_SQCDMPE: Record<LegacyCategory, SqcdmpeCategory> = {
  "Safety / 5S / Lingkungan": "Safety",
  "Quality / Product Improvement": "Quality",
  "Cost Down / Efisiensi Biaya Operasional": "Cost",
};

/** Maps a SQCDMPE or legacy suggestion category to its Row 7 Excel cell and checkmark label. */
export function resolveExcelCategoryMark(
  category?: string | null
): ExcelCategoryMark | null {
  if (!category) return null;

  if ((SQCDMPE_CATEGORIES as readonly string[]).includes(category)) {
    return SQCDMPE_MARK_MAP[category as SqcdmpeCategory];
  }

  if ((LEGACY_CATEGORIES as readonly string[]).includes(category)) {
    const mapped = LEGACY_TO_SQCDMPE[category as LegacyCategory];
    return SQCDMPE_MARK_MAP[mapped];
  }

  return null;
}

/** Resolves reviewer comment text, preferring reviewNote and falling back to assessment.notes or "-". */
export function resolveReviewerCommentText(suggestion: {
  reviewNote?: string;
  assessment?: { notes?: string };
}): string {
  const note = suggestion?.reviewNote?.trim();
  if (note) return note;

  const assessmentNote = suggestion?.assessment?.notes?.trim();
  if (assessmentNote) return assessmentNote;

  return "-";
}
