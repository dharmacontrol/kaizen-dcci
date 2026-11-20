export interface SinglePageSuggestionFormData {
  title: string;
  workType: string;
  category: string;
  department: string;
  problem: string;
  solution: string;
  costEffectiveExplanation: string;
  costEffectiveNominal: string;
  beforeImage: File | null;
  afterImage: File | null;
  additionalImages: File[];
}

export const MIN_PROBLEM_SOLUTION_LENGTH = 50;

export const REQUIRED_SUGGESTION_FIELDS: (keyof SinglePageSuggestionFormData)[] = [
  "title",
  "workType",
  "department",
  "category",
  "problem",
  "solution",
];

/**
 * Returns live completion items for the single-page suggestion form checklist.
 * Photos and cost fields remain optional and are intentionally excluded.
 */
export function getSuggestionChecklist(
  data: SinglePageSuggestionFormData
): { key: string; label: string; done: boolean }[] {
  return [
    {
      key: "title",
      label: "Judul Ide",
      done: data.title.trim().length > 0,
    },
    {
      key: "workType",
      label: "Area Kerja (Office / Non-Office)",
      done: data.workType === "Office" || data.workType === "Non-Office",
    },
    {
      key: "department",
      label: "Departemen Tujuan",
      done: data.department.trim().length > 0,
    },
    {
      key: "category",
      label: "Kategori Improvement",
      done: data.category.trim().length > 0,
    },
    {
      key: "problem",
      label: `Kondisi Saat Ini (min. ${MIN_PROBLEM_SOLUTION_LENGTH} karakter)`,
      done: data.problem.trim().length >= MIN_PROBLEM_SOLUTION_LENGTH,
    },
    {
      key: "solution",
      label: `Usulan Solusi (min. ${MIN_PROBLEM_SOLUTION_LENGTH} karakter)`,
      done: data.solution.trim().length >= MIN_PROBLEM_SOLUTION_LENGTH,
    },
  ];
}

/**
 * Returns true when all mandatory suggestion fields satisfy their requirements.
 */
export function isFormReadyToSubmit(data: SinglePageSuggestionFormData): boolean {
  return getSuggestionChecklist(data).every((item) => item.done);
}

/**
 * Returns a localized validation message for a given field, or null when valid/optional.
 */
export function getFieldValidationError(
  field: string,
  data: SinglePageSuggestionFormData
): string | null {
  switch (field) {
    case "title":
      return data.title.trim().length === 0 ? "Judul ide wajib diisi." : null;
    case "workType":
      return data.workType !== "Office" && data.workType !== "Non-Office"
        ? "Pilih area kerja (Office atau Non-Office)."
        : null;
    case "department":
      return data.department.trim().length === 0
        ? "Pilih departemen tujuan."
        : null;
    case "category":
      return data.category.trim().length === 0
        ? "Pilih salah satu kategori."
        : null;
    case "problem": {
      const length = data.problem.trim().length;
      if (length === 0) return "Deskripsi masalah wajib diisi.";
      if (length < MIN_PROBLEM_SOLUTION_LENGTH) {
        return `Minimal ${MIN_PROBLEM_SOLUTION_LENGTH} karakter (saat ini ${length}).`;
      }
      return null;
    }
    case "solution": {
      const length = data.solution.trim().length;
      if (length === 0) return "Usulan solusi wajib diisi.";
      if (length < MIN_PROBLEM_SOLUTION_LENGTH) {
        return `Minimal ${MIN_PROBLEM_SOLUTION_LENGTH} karakter (saat ini ${length}).`;
      }
      return null;
    }
    default:
      return null;
  }
}
