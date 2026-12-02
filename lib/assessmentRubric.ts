export type KolomACriterionKey = "original" | "hoshinKanri" | "yokoten";

export interface KolomAOption {
  score: number;
  label: string;
}

export interface KolomACriterion {
  key: KolomACriterionKey;
  number: number;
  label: string;
  max: number;
  description: string;
  options: readonly KolomAOption[];
}

export const KOLOM_A_MAX_SCORE = 60;

export const ASSESSMENT_CRITERIA_A: readonly KolomACriterion[] = [
  {
    key: "original",
    number: 1,
    label: "Original",
    max: 25,
    description: "Tingkat kebaruan dan keaslian ide perbaikan yang diajukan.",
    options: [
      { score: 25, label: "Ide baru dan inovatif" },
      { score: 20, label: "Modifikasi improvement yang sudah ada" },
      { score: 15, label: "Arahan dari pimpinan" },
    ],
  },
  {
    key: "hoshinKanri",
    number: 2,
    label: "Hoshin Kanri",
    max: 20,
    description: "Tingkat keselarasan ide terhadap target perusahaan dan KPI departemen.",
    options: [
      { score: 20, label: "Selaras dengan OYP/SI/AP" },
      { score: 15, label: "Selaras dengan KPI department" },
      { score: 5, label: "Tidak selaras dengan target perusahaan" },
    ],
  },
  {
    key: "yokoten",
    number: 3,
    label: "Yokoten",
    max: 15,
    description: "Cakupan penerapan atau penyebaran horizontal ide di area kerja.",
    options: [
      { score: 15, label: "Dapat digunakan oleh department atau subco lain" },
      { score: 10, label: "Dapat digunakan di proses lain" },
      { score: 5, label: "Hanya digunakan di proses sendiri" },
    ],
  },
] as const;

const CRITERIA_BY_KEY = new Map<KolomACriterionKey, KolomACriterion>(
  ASSESSMENT_CRITERIA_A.map((criterion) => [criterion.key, criterion])
);

export function getCriterionOption(
  key: KolomACriterionKey,
  score: number | null | undefined
): KolomAOption | null {
  if (typeof score !== "number" || !Number.isFinite(score)) {
    return null;
  }
  const criterion = CRITERIA_BY_KEY.get(key);
  if (!criterion) return null;
  return criterion.options.find((opt) => opt.score === score) ?? null;
}

export function isKolomAComplete(assessment: {
  original?: unknown;
  hoshinKanri?: unknown;
  yokoten?: unknown;
} | null | undefined): boolean {
  return validateKolomAAssessment(assessment).ok;
}

export function validateKolomAAssessment(assessment: {
  original?: unknown;
  hoshinKanri?: unknown;
  yokoten?: unknown;
} | null | undefined):
  | {
      ok: true;
      values: { original: number; hoshinKanri: number; yokoten: number };
    }
  | { ok: false; error: string } {
  if (!assessment || typeof assessment !== "object") {
    return {
      ok: false,
      error: "Penilaian Kriteria (Kolom A) wajib diisi.",
    };
  }

  const resolved: Record<KolomACriterionKey, number> = {
    original: 0,
    hoshinKanri: 0,
    yokoten: 0,
  };

  for (const criterion of ASSESSMENT_CRITERIA_A) {
    const rawValue = assessment[criterion.key];
    const numericValue =
      typeof rawValue === "number" ? rawValue : Number(rawValue);
    const allowedScores = criterion.options.map((opt) => opt.score);

    if (
      rawValue === undefined ||
      rawValue === null ||
      rawValue === "" ||
      !Number.isFinite(numericValue) ||
      !allowedScores.includes(numericValue)
    ) {
      return {
        ok: false,
        error: `Pilihan nilai untuk ${criterion.label} harus salah satu dari: ${allowedScores.join(", ")}.`,
      };
    }

    resolved[criterion.key] = numericValue;
  }

  return {
    ok: true,
    values: resolved,
  };
}
