export const SQCDMPE_CATEGORIES = [
  "Safety",
  "Quality",
  "Cost",
  "Delivery",
  "Morale",
  "Productivity",
  "Environment",
] as const;

export const LEGACY_CATEGORIES = [
  "Safety / 5S / Lingkungan",
  "Quality / Product Improvement",
  "Cost Down / Efisiensi Biaya Operasional",
] as const;

export const ALL_VALID_CATEGORIES = [
  ...SQCDMPE_CATEGORIES,
  ...LEGACY_CATEGORIES,
] as const;

export const WORK_TYPES = ["Office", "Non-Office"] as const;

export type SqcdmpeCategory = (typeof SQCDMPE_CATEGORIES)[number];
export type LegacyCategory = (typeof LEGACY_CATEGORIES)[number];
export type SuggestionCategory = (typeof ALL_VALID_CATEGORIES)[number];
export type WorkType = (typeof WORK_TYPES)[number];

export interface CategoryMeta {
  label: string;
  shortLabel: string;
  badgeClass: string;
  isLegacy: boolean;
}

const NEUTRAL_BADGE_CLASS =
  "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";

const SQCDMPE_META_MAP: Record<SqcdmpeCategory, CategoryMeta> = {
  Safety: {
    label: "Safety",
    shortLabel: "Safety",
    badgeClass:
      "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800",
    isLegacy: false,
  },
  Quality: {
    label: "Quality",
    shortLabel: "Quality",
    badgeClass:
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
    isLegacy: false,
  },
  Cost: {
    label: "Cost",
    shortLabel: "Cost",
    badgeClass:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
    isLegacy: false,
  },
  Delivery: {
    label: "Delivery",
    shortLabel: "Delivery",
    badgeClass:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
    isLegacy: false,
  },
  Morale: {
    label: "Morale",
    shortLabel: "Morale",
    badgeClass:
      "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800",
    isLegacy: false,
  },
  Productivity: {
    label: "Productivity",
    shortLabel: "Productivity",
    badgeClass:
      "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800",
    isLegacy: false,
  },
  Environment: {
    label: "Environment",
    shortLabel: "Environment",
    badgeClass:
      "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800",
    isLegacy: false,
  },
};

const LEGACY_META_MAP: Record<LegacyCategory, CategoryMeta> = {
  "Safety / 5S / Lingkungan": {
    label: "Safety / 5S / Lingkungan",
    shortLabel: "Safety (Lama)",
    badgeClass: NEUTRAL_BADGE_CLASS,
    isLegacy: true,
  },
  "Quality / Product Improvement": {
    label: "Quality / Product Improvement",
    shortLabel: "Quality (Lama)",
    badgeClass: NEUTRAL_BADGE_CLASS,
    isLegacy: true,
  },
  "Cost Down / Efisiensi Biaya Operasional": {
    label: "Cost Down / Efisiensi Biaya Operasional",
    shortLabel: "Cost (Lama)",
    badgeClass: NEUTRAL_BADGE_CLASS,
    isLegacy: true,
  },
};

export function isLegacyCategory(category?: string | null): boolean {
  if (!category) return false;
  return (LEGACY_CATEGORIES as readonly string[]).includes(category);
}

export function isCostCategory(category?: string | null): boolean {
  return (
    category === "Cost" ||
    category === "Cost Down / Efisiensi Biaya Operasional"
  );
}

export function getCategoryMeta(category?: string | null): CategoryMeta {
  if (!category) {
    return {
      label: "Lainnya",
      shortLabel: "Lainnya",
      badgeClass: NEUTRAL_BADGE_CLASS,
      isLegacy: false,
    };
  }

  if (category in SQCDMPE_META_MAP) {
    return SQCDMPE_META_MAP[category as SqcdmpeCategory];
  }

  if (category in LEGACY_META_MAP) {
    return LEGACY_META_MAP[category as LegacyCategory];
  }

  return {
    label: category,
    shortLabel: category,
    badgeClass: NEUTRAL_BADGE_CLASS,
    isLegacy: false,
  };
}
