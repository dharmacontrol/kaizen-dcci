"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Briefcase,
  Camera,
  CheckCircle2,
  Factory,
  Image as ImageIcon,
  Info,
  Plus,
  Save,
  Send,
  Sparkles,
  Wallet,
  X,
} from "lucide-react";
import Link from "next/link";
import VoiceInputButton from "./VoiceInputButton";
import { compressImageFile } from "@/lib/compressImage";
import {
  SQCDMPE_CATEGORIES,
  WORK_TYPES,
  getCategoryMeta,
  isLegacyCategory,
} from "@/lib/suggestionConstants";
import {
  MIN_PROBLEM_SOLUTION_LENGTH,
  REQUIRED_SUGGESTION_FIELDS,
  getFieldValidationError,
  getSuggestionChecklist,
  isFormReadyToSubmit,
  type SinglePageSuggestionFormData,
} from "@/lib/suggestionFormValidation";

/* ============================================================================
 * Public contract (imported by the create page and the edit page).
 * ========================================================================== */

export type SuggestionFormData = SinglePageSuggestionFormData;

export type SuggestionWizardProps = {
  mode: "create" | "revise";
  initialData?: Partial<SuggestionFormData> & { updatedAt?: string };
  draftId?: string;
  departments: { _id: string; name: string }[];
  onSaveDraft: (data: SuggestionFormData) => Promise<{ _id: string }>;
  onSubmit: (data: SuggestionFormData) => Promise<void>;
};

const MAX_CLIENT_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_ADDITIONAL_IMAGES = 3;

const INPUT_CLASS =
  "w-full px-4 py-3 bg-gray-50 border rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all";

const EMPTY_FORM_DATA: SuggestionFormData = {
  title: "",
  workType: "",
  category: "",
  department: "",
  problem: "",
  solution: "",
  costEffectiveExplanation: "",
  costEffectiveNominal: "",
  beforeImage: null,
  afterImage: null,
  additionalImages: [],
};

function createFormData(initial?: Partial<SuggestionFormData>): SuggestionFormData {
  return {
    title: initial?.title ?? EMPTY_FORM_DATA.title,
    workType: initial?.workType ?? EMPTY_FORM_DATA.workType,
    category: initial?.category ?? EMPTY_FORM_DATA.category,
    department: initial?.department ?? EMPTY_FORM_DATA.department,
    problem: initial?.problem ?? EMPTY_FORM_DATA.problem,
    solution: initial?.solution ?? EMPTY_FORM_DATA.solution,
    costEffectiveExplanation:
      initial?.costEffectiveExplanation ?? EMPTY_FORM_DATA.costEffectiveExplanation,
    costEffectiveNominal:
      initial?.costEffectiveNominal ?? EMPTY_FORM_DATA.costEffectiveNominal,
    beforeImage: initial?.beforeImage ?? EMPTY_FORM_DATA.beforeImage,
    afterImage: initial?.afterImage ?? EMPTY_FORM_DATA.afterImage,
    additionalImages: initial?.additionalImages ?? EMPTY_FORM_DATA.additionalImages,
  };
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim().length > 0) return message;
  }
  return fallback;
}

type QuotaInfo = { used: number; max: number };

type SimilarMatch = {
  _id: string;
  title: string;
  score: number;
  canOpen: boolean;
};

type SimilarCheckState = {
  status: "idle" | "loading" | "done" | "error";
  matches: SimilarMatch[];
  dismissed: boolean;
};

type PhotoSlot = "before" | "after" | "additional";

type StoredDraftFields = {
  title: string;
  workType?: string;
  category: string;
  department: string;
  problem: string;
  solution: string;
  costEffectiveExplanation: string;
  costEffectiveNominal: string;
  beforeImageName: string | null;
  afterImageName: string | null;
  additionalImageNames: string[];
};

type StoredDraftMirror = {
  savedAt: number;
  fields: StoredDraftFields;
};

type ResumePromptState = {
  key: string;
  fields: StoredDraftFields;
};

function draftMirrorKey(effectiveDraftId: string | undefined): string {
  return `suggestion-draft-${effectiveDraftId ?? "new"}`;
}

function readDraftMirror(key: string): StoredDraftMirror | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDraftMirror> | null;
    if (
      !parsed ||
      typeof parsed.savedAt !== "number" ||
      !parsed.fields ||
      typeof parsed.fields !== "object"
    ) {
      return null;
    }
    return parsed as StoredDraftMirror;
  } catch {
    return null;
  }
}

const CATEGORY_HINTS: Record<string, string> = {
  Safety: "Keselamatan kerja, ergonomi, & eliminasi bahaya",
  Quality: "Kualitas produk, pengurangan defect, & akurasi",
  Cost: "Efisiensi biaya material, energi, atau operasional",
  Delivery: "Kecepatan proses, lead time, & ketepatan kirim",
  Morale: "Semangat kerja, kenyamanan, & keterlibatan tim",
  Productivity: "Output kerja, otomasi, & reduksi pemborosan",
  Environment: "Kebersihan, 5S, pengurangan limbah, & ramah lingkungan",
};

export default function SuggestionWizard(props: SuggestionWizardProps) {
  const { mode, initialData, departments, draftId, onSubmit, onSaveDraft } = props;

  const [formData, setFormData] = useState<SuggestionFormData>(() =>
    createFormData(initialData)
  );
  const [touched, setTouched] = useState<
    Partial<Record<keyof SuggestionFormData, boolean>>
  >({});
  const [quota, setQuota] = useState<QuotaInfo | null>(null);

  const [savedDraftId, setSavedDraftId] = useState<string | null>(null);
  const effectiveDraftId = draftId ?? savedDraftId ?? undefined;

  const [savingDraft, setSavingDraft] = useState(false);
  const [draftSaved, setDraftSaved] = useState(false);
  const [draftSaveError, setDraftSaveError] = useState<string | null>(null);
  const draftSavedTimeoutRef = useRef<number | null>(null);

  const [resumePrompt, setResumePrompt] = useState<ResumePromptState | null>(null);
  const resumeDecisionPendingRef = useRef(false);
  const mirrorTimeoutRef = useRef<number | null>(null);

  const [similarCheck, setSimilarCheck] = useState<SimilarCheckState>({
    status: "idle",
    matches: [],
    dismissed: false,
  });
  const similarTimeoutRef = useRef<number | null>(null);
  const prevMatchIdsRef = useRef<string[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [photoStatus, setPhotoStatus] = useState<
    Record<PhotoSlot, { compressing: boolean; error: string | null }>
  >({
    before: { compressing: false, error: null },
    after: { compressing: false, error: null },
    additional: { compressing: false, error: null },
  });
  const [dragOverSlot, setDragOverSlot] = useState<PhotoSlot | null>(null);

  /* --- quota banner -------------------------------------------------------- */
  useEffect(() => {
    let cancelled = false;
    fetch("/api/suggestions/quota")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (typeof data.used === "number" && typeof data.max === "number") {
          setQuota({ used: data.used, max: data.max });
        }
      })
      .catch(() => {
        // Advisory only
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /* --- mount-only localStorage resume-prompt check ------------------------- */
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      const key = draftMirrorKey(effectiveDraftId);
      const mirror = readDraftMirror(key);
      if (!mirror) return;

      const initialUpdatedAtMs = initialData?.updatedAt
        ? new Date(initialData.updatedAt).getTime()
        : 0;
      const comparableInitial = Number.isNaN(initialUpdatedAtMs)
        ? 0
        : initialUpdatedAtMs;

      if (mirror.savedAt > comparableInitial) {
        resumeDecisionPendingRef.current = true;
        setResumePrompt({ key, fields: mirror.fields });
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const acceptResumePrompt = useCallback(() => {
    if (!resumePrompt) return;
    const { fields } = resumePrompt;
    setFormData((prev) => ({
      ...prev,
      title: fields.title ?? "",
      workType: fields.workType ?? prev.workType ?? "",
      category: fields.category ?? "",
      department: fields.department ?? "",
      problem: fields.problem ?? "",
      solution: fields.solution ?? "",
      costEffectiveExplanation: fields.costEffectiveExplanation ?? "",
      costEffectiveNominal: fields.costEffectiveNominal ?? "",
    }));
    resumeDecisionPendingRef.current = false;
    setResumePrompt(null);
  }, [resumePrompt]);

  const declineResumePrompt = useCallback(() => {
    if (!resumePrompt) return;
    try {
      window.localStorage.removeItem(resumePrompt.key);
    } catch {
      // Storage unavailable
    }
    resumeDecisionPendingRef.current = false;
    setResumePrompt(null);
  }, [resumePrompt]);

  /* --- debounced localStorage draft mirror --------------------------------- */
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (mirrorTimeoutRef.current) window.clearTimeout(mirrorTimeoutRef.current);

    mirrorTimeoutRef.current = window.setTimeout(() => {
      if (resumeDecisionPendingRef.current) return;

      const fields: StoredDraftFields = {
        title: formData.title,
        workType: formData.workType,
        category: formData.category,
        department: formData.department,
        problem: formData.problem,
        solution: formData.solution,
        costEffectiveExplanation: formData.costEffectiveExplanation,
        costEffectiveNominal: formData.costEffectiveNominal,
        beforeImageName: formData.beforeImage?.name ?? null,
        afterImageName: formData.afterImage?.name ?? null,
        additionalImageNames: formData.additionalImages.map((file) => file.name),
      };
      const mirror: StoredDraftMirror = { savedAt: Date.now(), fields };
      try {
        window.localStorage.setItem(draftMirrorKey(effectiveDraftId), JSON.stringify(mirror));
      } catch {
        // Storage unavailable
      }
    }, 500);

    return () => {
      if (mirrorTimeoutRef.current) window.clearTimeout(mirrorTimeoutRef.current);
    };
  }, [formData, effectiveDraftId]);

  useEffect(() => {
    return () => {
      if (draftSavedTimeoutRef.current) window.clearTimeout(draftSavedTimeoutRef.current);
    };
  }, []);

  /* --- manual Save Draft --------------------------------------------------- */
  const handleSaveDraft = useCallback(async () => {
    if (savingDraft) return;
    const wasNewDraft = effectiveDraftId === undefined;
    setSavingDraft(true);
    setDraftSaved(false);
    setDraftSaveError(null);
    try {
      const result = await onSaveDraft(formData);
      if (result?._id) {
        setSavedDraftId(result._id);
        if (wasNewDraft) {
          try {
            window.localStorage.removeItem(draftMirrorKey(undefined));
          } catch {
            // Storage unavailable
          }
        }
      }
      setDraftSaved(true);
      if (draftSavedTimeoutRef.current) window.clearTimeout(draftSavedTimeoutRef.current);
      draftSavedTimeoutRef.current = window.setTimeout(() => setDraftSaved(false), 3000);
    } catch (err) {
      setDraftSaveError(
        extractErrorMessage(err, "Gagal menyimpan draft. Silakan coba lagi.")
      );
    } finally {
      setSavingDraft(false);
    }
  }, [savingDraft, onSaveDraft, formData, effectiveDraftId]);

  /* --- debounced duplicate-idea check -------------------------------------- */
  useEffect(() => {
    if (similarTimeoutRef.current) window.clearTimeout(similarTimeoutRef.current);

    const hasDepartment = formData.department.trim().length > 0;
    const hasEnoughText =
      formData.title.trim().length >= 6 || formData.problem.trim().length >= 20;

    if (!hasDepartment || !hasEnoughText) {
      Promise.resolve().then(() => {
        prevMatchIdsRef.current = [];
        setSimilarCheck({ status: "idle", matches: [], dismissed: false });
      });
      return;
    }

    let cancelled = false;
    similarTimeoutRef.current = window.setTimeout(() => {
      fetch("/api/suggestions/similar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: formData.title,
          problem: formData.problem,
          department: formData.department,
          ...(effectiveDraftId ? { excludeId: effectiveDraftId } : {}),
        }),
      })
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error("failed"))))
        .then((data) => {
          if (cancelled) return;
          const matches: SimilarMatch[] = Array.isArray(data?.matches)
            ? data.matches.map((m: Partial<SimilarMatch>) => ({
                _id: String(m._id ?? ""),
                title: String(m.title ?? ""),
                score: Number(m.score ?? 0),
                canOpen: Boolean(m.canOpen),
              }))
            : [];
          const newIds = matches.map((match) => match._id).sort();
          const previousIds = prevMatchIdsRef.current;
          const sameAsPrevious =
            newIds.length === previousIds.length &&
            newIds.every((id, index) => id === previousIds[index]);
          prevMatchIdsRef.current = newIds;
          setSimilarCheck((prev) => ({
            status: "done",
            matches,
            dismissed: sameAsPrevious ? prev.dismissed : false,
          }));
        })
        .catch(() => {
          if (cancelled) return;
          setSimilarCheck({ status: "error", matches: [], dismissed: false });
        });
    }, 600);

    return () => {
      cancelled = true;
      if (similarTimeoutRef.current) window.clearTimeout(similarTimeoutRef.current);
    };
  }, [formData.title, formData.problem, formData.department, effectiveDraftId]);

  /* --- form helpers -------------------------------------------------------- */
  const setField = useCallback(
    <K extends keyof SuggestionFormData>(key: K, value: SuggestionFormData[K]) => {
      setFormData((prev) => ({ ...prev, [key]: value }));
      setSubmitError(null);
    },
    []
  );

  const markTouched = useCallback((key: keyof SuggestionFormData) => {
    setTouched((prev) => ({ ...prev, [key]: true }));
  }, []);

  const appendVoiceResult = useCallback(
    (key: "title" | "problem" | "solution", text: string) => {
      const heard = text.trim();
      if (!heard) return;
      setFormData((prev) => ({
        ...prev,
        [key]: prev[key] ? `${prev[key]} ${heard}` : heard,
      }));
      setSubmitError(null);
    },
    []
  );

  /* --- photo previews & handlers ------------------------------------------- */
  const beforeImagePreview = useMemo(
    () => (formData.beforeImage ? URL.createObjectURL(formData.beforeImage) : null),
    [formData.beforeImage]
  );
  useEffect(() => {
    return () => {
      if (beforeImagePreview) URL.revokeObjectURL(beforeImagePreview);
    };
  }, [beforeImagePreview]);

  const afterImagePreview = useMemo(
    () => (formData.afterImage ? URL.createObjectURL(formData.afterImage) : null),
    [formData.afterImage]
  );
  useEffect(() => {
    return () => {
      if (afterImagePreview) URL.revokeObjectURL(afterImagePreview);
    };
  }, [afterImagePreview]);

  const additionalImagePreviews = useMemo(
    () => formData.additionalImages.map((file) => URL.createObjectURL(file)),
    [formData.additionalImages]
  );
  useEffect(() => {
    return () => {
      additionalImagePreviews.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [additionalImagePreviews]);

  const setPhotoSlotStatus = useCallback(
    (slot: PhotoSlot, status: { compressing: boolean; error: string | null }) => {
      setPhotoStatus((prev) => ({ ...prev, [slot]: status }));
    },
    []
  );

  const handleBeforeAfterFile = useCallback(
    async (slot: "before" | "after", file: File) => {
      setPhotoSlotStatus(slot, { compressing: true, error: null });
      try {
        const compressed = await compressImageFile(file);
        if (compressed.size > MAX_CLIENT_IMAGE_SIZE) {
          setPhotoSlotStatus(slot, {
            compressing: false,
            error: "Masih terlalu besar setelah dikompres.",
          });
          return;
        }
        setPhotoSlotStatus(slot, { compressing: false, error: null });
        setField(slot === "before" ? "beforeImage" : "afterImage", compressed);
      } catch {
        setPhotoSlotStatus(slot, {
          compressing: false,
          error: "File harus berupa gambar.",
        });
      }
    },
    [setField, setPhotoSlotStatus]
  );

  const removeBeforeAfterImage = useCallback(
    (slot: "before" | "after") => {
      setField(slot === "before" ? "beforeImage" : "afterImage", null);
      setPhotoSlotStatus(slot, { compressing: false, error: null });
    },
    [setField, setPhotoSlotStatus]
  );

  const handleAdditionalFile = useCallback(
    async (file: File) => {
      setPhotoSlotStatus("additional", { compressing: true, error: null });
      try {
        const compressed = await compressImageFile(file);
        if (compressed.size > MAX_CLIENT_IMAGE_SIZE) {
          setPhotoSlotStatus("additional", {
            compressing: false,
            error: "Masih terlalu besar setelah dikompres.",
          });
          return;
        }
        setPhotoSlotStatus("additional", { compressing: false, error: null });
        setFormData((prev) => ({
          ...prev,
          additionalImages: [...prev.additionalImages, compressed],
        }));
      } catch {
        setPhotoSlotStatus("additional", {
          compressing: false,
          error: "File harus berupa gambar.",
        });
      }
    },
    [setPhotoSlotStatus]
  );

  const removeAdditionalImage = useCallback((index: number) => {
    setFormData((prev) => ({
      ...prev,
      additionalImages: prev.additionalImages.filter((_, i) => i !== index),
    }));
  }, []);

  /* --- validation & submit ------------------------------------------------- */
  const checklist = useMemo(() => getSuggestionChecklist(formData), [formData]);
  const completedCount = checklist.filter((item) => item.done).length;
  const readyToSubmit = isFormReadyToSubmit(formData);

  const titleError = touched.title ? getFieldValidationError("title", formData) : null;
  const workTypeError = touched.workType
    ? getFieldValidationError("workType", formData)
    : null;
  const departmentError = touched.department
    ? getFieldValidationError("department", formData)
    : null;
  const categoryError = touched.category
    ? getFieldValidationError("category", formData)
    : null;
  const problemError = touched.problem
    ? getFieldValidationError("problem", formData)
    : null;
  const solutionError = touched.solution
    ? getFieldValidationError("solution", formData)
    : null;

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!readyToSubmit) {
      setTouched((prev) => {
        const next = { ...prev };
        for (const field of REQUIRED_SUGGESTION_FIELDS) {
          next[field] = true;
        }
        return next;
      });
      setSubmitError("Lengkapi semua kolom wajib sebelum mengirim usulan.");
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmit(formData);
      try {
        window.localStorage.removeItem(draftMirrorKey(effectiveDraftId));
      } catch {
        // Storage unavailable
      }
    } catch (err) {
      setSubmitError(
        extractErrorMessage(err, "Gagal mengirim usulan. Silakan coba lagi.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  /* --- shared render helpers ---------------------------------------------- */
  const renderQuotaBanner = () => {
    if (!quota) return null;
    const atCap = quota.used >= quota.max;

    if (atCap) {
      return (
        <div className="bg-amber-50 border border-amber-100 rounded-2xl p-4 flex items-start gap-3">
          <div className="mt-0.5 text-amber-600 shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-amber-900 text-sm">
              Kuota bulan ini sudah terpakai habis
            </h3>
            <p className="text-amber-700/90 text-xs mt-1 leading-relaxed">
              Kamu sudah pakai {quota.used}/{quota.max} usulan bulan ini. Kamu masih bisa
              menyusun dan menyimpan usulan ini sebagai draft.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="bg-blue-50/70 border border-blue-100 rounded-2xl p-4 flex items-start gap-3">
        <div className="mt-0.5 text-blue-600 shrink-0">
          <Info className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <h3 className="font-bold text-blue-900 text-sm">Kuota Usulan Bulanan</h3>
          <p className="text-blue-700/80 text-xs mt-1">
            Terpakai <span className="font-bold">{quota.used}/{quota.max}</span> usulan bulan ini.
          </p>
        </div>
      </div>
    );
  };

  const renderBeforeAfterTile = (
    slot: "before" | "after",
    label: string,
    helperText: string,
    file: File | null,
    previewUrl: string | null
  ) => {
    const status = photoStatus[slot];
    const isDragActive = dragOverSlot === slot;
    const boxClassName = `relative border-2 border-dashed rounded-2xl p-5 flex flex-col items-center justify-center text-center transition-all min-h-[160px] ${
      isDragActive
        ? "border-primary bg-primary/5"
        : status.error
        ? "border-red-300 bg-red-50"
        : "border-gray-200 bg-gray-50 hover:border-gray-300"
    }`;

    const dragHandlers = {
      onDragEnter: (e: React.DragEvent) => {
        e.preventDefault();
        setDragOverSlot(slot);
      },
      onDragOver: (e: React.DragEvent) => {
        e.preventDefault();
        setDragOverSlot(slot);
      },
      onDragLeave: (e: React.DragEvent) => {
        e.preventDefault();
        setDragOverSlot((prev) => (prev === slot ? null : prev));
      },
      onDrop: (e: React.DragEvent) => {
        e.preventDefault();
        setDragOverSlot(null);
        const dropped = e.dataTransfer.files?.[0];
        if (dropped) handleBeforeAfterFile(slot, dropped);
      },
    };

    return (
      <div className="space-y-2">
        <label className="text-sm font-bold text-slate-700 block">
          {label}{" "}
          <span className="text-gray-400 font-normal text-xs">(Opsional)</span>
        </label>

        {file && previewUrl ? (
          <label className={`cursor-pointer ${boxClassName}`} {...dragHandlers}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt={`Pratinjau ${label}`}
              className="w-full h-28 object-cover rounded-xl mb-2"
            />
            <p className="text-xs text-gray-500 truncate max-w-full">{file.name}</p>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                removeBeforeAfterImage(slot);
              }}
              aria-label={`Hapus ${label}`}
              className="absolute top-2 right-2 w-7 h-7 bg-white rounded-full shadow-sm border border-gray-100 flex items-center justify-center text-gray-500 hover:text-red-500 hover:border-red-200 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
            <input
              type="file"
              className="hidden"
              accept="image/*"
              capture="environment"
              disabled={status.compressing}
              onChange={(e) => {
                const selected = e.target.files?.[0];
                e.target.value = "";
                if (selected) handleBeforeAfterFile(slot, selected);
              }}
            />
          </label>
        ) : (
          <label className={`cursor-pointer ${boxClassName}`} {...dragHandlers}>
            <div className="w-11 h-11 bg-white rounded-full shadow-sm flex items-center justify-center text-gray-400 mb-3">
              {status.compressing ? (
                <Camera className="w-5 h-5 text-primary animate-pulse motion-reduce:animate-none" />
              ) : (
                <ImageIcon className="w-5 h-5" />
              )}
            </div>
            <p className="text-sm font-bold text-slate-700 mb-1">
              {status.compressing ? "Mengompres..." : "Ambil / Pilih Foto"}
            </p>
            {!status.compressing && <p className="text-xs text-gray-500">{helperText}</p>}
            <input
              type="file"
              className="hidden"
              accept="image/*"
              capture="environment"
              disabled={status.compressing}
              onChange={(e) => {
                const selected = e.target.files?.[0];
                e.target.value = "";
                if (selected) handleBeforeAfterFile(slot, selected);
              }}
            />
          </label>
        )}

        {status.error && (
          <p className="text-xs text-red-500 font-medium">{status.error}</p>
        )}
      </div>
    );
  };

  const problemLength = formData.problem.trim().length;
  const solutionLength = formData.solution.trim().length;
  const additionalStatus = photoStatus.additional;
  const additionalCount = formData.additionalImages.length;
  const canAddMore = additionalCount < MAX_ADDITIONAL_IMAGES;
  const isAdditionalDragActive = dragOverSlot === "additional";
  const hasLegacySelected = isLegacyCategory(formData.category);
  const submitButtonLabel =
    mode === "revise"
      ? submitting
        ? "Mengirim Revisi..."
        : "Kirim Revisi"
      : submitting
      ? "Mengirim Usulan..."
      : "Kirim Usulan";

  return (
    <form onSubmit={handleSubmit} className="pb-24 lg:pb-0">
      {/* Mount-time resume-draft prompt */}
      {resumePrompt && (
        <div className="mb-6 bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
          <div className="mt-0.5 text-amber-600 shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <p className="text-amber-900 text-sm font-semibold">
              Ada draft yang belum disimpan di perangkat ini, mau dipakai?
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={acceptResumePrompt}
                className="px-4 py-2 bg-amber-600 text-white text-sm font-bold rounded-xl hover:bg-amber-700 transition-colors"
              >
                Pakai draft ini
              </button>
              <button
                type="button"
                onClick={declineResumePrompt}
                className="px-4 py-2 bg-white border border-amber-200 text-amber-800 text-sm font-bold rounded-xl hover:bg-amber-100 transition-colors"
              >
                Abaikan
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={declineResumePrompt}
            aria-label="Tutup, abaikan draft lokal"
            className="shrink-0 text-amber-500 hover:text-amber-700 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Mobile quota banner */}
      <div className="lg:hidden mb-6">{renderQuotaBanner()}</div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* MAIN FORM (8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          {/* SECTION 1: Informasi Dasar */}
          <section className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 md:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-xl bg-primary/10 text-primary font-extrabold text-sm flex items-center justify-center">
                  1
                </span>
                <div>
                  <h2 className="text-lg font-bold text-slate-800">Informasi Dasar</h2>
                  <p className="text-xs text-gray-500">
                    Judul singkat, area kerja, departemen tujuan, dan kategori SQCDMPE.
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-red-50 text-red-600 border border-red-100">
                Wajib
              </span>
            </div>

            {/* Judul Ide + VoiceInputButton */}
            <div className="space-y-1.5">
              <label htmlFor="wizard-title" className="text-sm font-bold text-slate-700 block">
                Judul Ide <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="wizard-title"
                  type="text"
                  placeholder="Contoh: Penggantian Lampu Gudang ke LED"
                  className={`${INPUT_CLASS} pr-12 ${
                    titleError ? "border-red-300" : "border-gray-200"
                  }`}
                  value={formData.title}
                  onChange={(e) => setField("title", e.target.value)}
                  onBlur={() => markTouched("title")}
                  aria-invalid={titleError ? true : undefined}
                  aria-describedby={titleError ? "wizard-title-error" : undefined}
                />
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                  <VoiceInputButton onResult={(text) => appendVoiceResult("title", text)} />
                </div>
              </div>
              {titleError && (
                <p id="wizard-title-error" className="text-xs text-red-500 font-medium">
                  {titleError}
                </p>
              )}
            </div>

            {/* Area Kerja (Office / Non-Office) */}
            <div className="space-y-2">
              <label className="text-sm font-bold text-slate-700 block">
                Area Kerja <span className="text-red-500">*</span>
              </label>
              <div
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                role="radiogroup"
                aria-label="Area Kerja"
              >
                {WORK_TYPES.map((wt) => {
                  const selected = formData.workType === wt;
                  const Icon = wt === "Office" ? Briefcase : Factory;
                  const desc =
                    wt === "Office"
                      ? "Area perkantoran, administrasi, & sistem"
                      : "Area produksi, gudang, teknik, & lapangan";
                  return (
                    <button
                      key={wt}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        setField("workType", wt);
                        markTouched("workType");
                      }}
                      className={`p-4 rounded-2xl border-2 text-left transition-all flex items-start gap-3 ${
                        selected
                          ? "border-primary bg-primary/5 ring-2 ring-primary/15"
                          : workTypeError
                          ? "border-red-200 bg-red-50/40 hover:border-red-300"
                          : "border-gray-200 bg-gray-50/70 hover:border-gray-300 hover:bg-gray-50"
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          selected
                            ? "bg-primary text-white"
                            : "bg-white border border-gray-200 text-slate-500"
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-slate-800">{wt}</span>
                          {selected && <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />}
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5 leading-snug">{desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
              {workTypeError && (
                <p className="text-xs text-red-500 font-medium">{workTypeError}</p>
              )}
            </div>

            {/* Departemen Tujuan */}
            <div className="space-y-1.5">
              <label
                htmlFor="wizard-department"
                className="text-sm font-bold text-slate-700 block"
              >
                Departemen Tujuan <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <select
                  id="wizard-department"
                  className={`${INPUT_CLASS} pr-10 ${
                    departmentError ? "border-red-300" : "border-gray-200"
                  }`}
                  value={formData.department}
                  onChange={(e) => setField("department", e.target.value)}
                  onBlur={() => markTouched("department")}
                  aria-invalid={departmentError ? true : undefined}
                  aria-describedby={departmentError ? "wizard-department-error" : undefined}
                >
                  <option value="" disabled>
                    Pilih Departemen...
                  </option>
                  {departments.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              {departmentError && (
                <p
                  id="wizard-department-error"
                  className="text-xs text-red-500 font-medium"
                >
                  {departmentError}
                </p>
              )}
            </div>

            {/* Kategori Improvement (7 SQCDMPE cards/pills) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-bold text-slate-700 block">
                  Kategori Improvement (SQCDMPE) <span className="text-red-500">*</span>
                </label>
                {formData.category && (
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                      getCategoryMeta(formData.category).badgeClass
                    }`}
                  >
                    {getCategoryMeta(formData.category).shortLabel}
                  </span>
                )}
              </div>

              {hasLegacySelected && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex items-start gap-3">
                  <Info className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                  <p className="text-xs text-amber-900 leading-relaxed">
                    Usulan ini masih memakai kategori lama (
                    <span className="font-bold">{getCategoryMeta(formData.category).label}</span>
                    ). Kamu dapat mempertahankannya atau memilih salah satu dari 7 kategori
                    SQCDMPE di bawah.
                  </p>
                </div>
              )}

              <div
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5"
                role="radiogroup"
                aria-label="Kategori Improvement"
              >
                {SQCDMPE_CATEGORIES.map((cat) => {
                  const meta = getCategoryMeta(cat);
                  const selected = formData.category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        setField("category", cat);
                        markTouched("category");
                      }}
                      className={`p-3.5 rounded-2xl border-2 text-left transition-all flex flex-col justify-between gap-1.5 ${
                        selected
                          ? "border-primary bg-primary/5 ring-2 ring-primary/15"
                          : categoryError
                          ? "border-red-200 bg-red-50/40 hover:border-red-300"
                          : "border-gray-200 bg-gray-50/70 hover:border-gray-300 hover:bg-gray-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                        {selected && <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />}
                      </div>
                      <p className="text-[11px] text-gray-500 leading-snug">
                        {CATEGORY_HINTS[cat]}
                      </p>
                    </button>
                  );
                })}
              </div>
              {categoryError && (
                <p className="text-xs text-red-500 font-medium">{categoryError}</p>
              )}
            </div>
          </section>

          {/* SECTION 2: Kondisi Saat Ini & Solusi */}
          <section className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 md:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-xl bg-primary/10 text-primary font-extrabold text-sm flex items-center justify-center">
                  2
                </span>
                <div>
                  <h2 className="text-lg font-bold text-slate-800">
                    Kondisi Saat Ini & Solusi
                  </h2>
                  <p className="text-xs text-gray-500">
                    Jelaskan masalah dan usulan solusi secara jelas (minimal{" "}
                    {MIN_PROBLEM_SOLUTION_LENGTH} karakter masing-masing).
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-red-50 text-red-600 border border-red-100">
                Wajib
              </span>
            </div>

            {/* Duplicate-idea warning — strictly scoped links */}
            {similarCheck.status === "done" &&
              similarCheck.matches.length > 0 &&
              !similarCheck.dismissed && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
                  <div className="mt-0.5 text-amber-600 shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="font-bold text-amber-900 text-sm">
                      {similarCheck.matches.length} ide serupa terdeteksi di departemen ini
                    </h4>
                    <p className="text-xs text-amber-800/80 mt-0.5">
                      Peringatan ini bersifat informasi saja dan tidak menghalangi pengiriman ide baru.
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {similarCheck.matches.map((match) => (
                        <li key={match._id} className="min-w-0 text-sm">
                          {match.canOpen ? (
                            <Link
                              href={`/dashboard/suggestions/${match._id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-amber-900 underline decoration-amber-400 hover:text-amber-700 break-words"
                            >
                              {match.title}
                            </Link>
                          ) : (
                            <span className="font-medium text-amber-900 break-words">
                              {match.title}{" "}
                              <span className="text-xs text-amber-700 font-normal">
                                (Usulan milik pengaju lain)
                              </span>
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setSimilarCheck((prev) => ({ ...prev, dismissed: true }))
                    }
                    aria-label="Tutup peringatan ide serupa"
                    className="shrink-0 text-amber-500 hover:text-amber-700 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

            {/* Masalah */}
            <div className="space-y-1.5">
              <label htmlFor="wizard-problem" className="text-sm font-bold text-slate-700 block">
                Kondisi Saat Ini (Masalah) <span className="text-red-500">*</span>
              </label>
              <p className="text-xs text-gray-500">
                Apa masalahnya? Kapan terjadi? Siapa atau bagian apa yang terdampak?
              </p>
              <div className="relative">
                <textarea
                  id="wizard-problem"
                  rows={5}
                  placeholder="Ceritakan masalah yang kamu temukan..."
                  className={`${INPUT_CLASS} resize-none pr-12 ${
                    problemError ? "border-red-300" : "border-gray-200"
                  }`}
                  value={formData.problem}
                  onChange={(e) => setField("problem", e.target.value)}
                  onBlur={() => markTouched("problem")}
                  aria-invalid={problemError ? true : undefined}
                  aria-describedby="wizard-problem-counter"
                />
                <div className="absolute top-2.5 right-2.5">
                  <VoiceInputButton onResult={(text) => appendVoiceResult("problem", text)} />
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                {problemError ? (
                  <p className="text-xs text-red-500 font-medium">{problemError}</p>
                ) : (
                  <span />
                )}
                <p
                  id="wizard-problem-counter"
                  className={`text-xs font-semibold ${
                    problemLength >= MIN_PROBLEM_SOLUTION_LENGTH
                      ? "text-emerald-600"
                      : "text-gray-400"
                  }`}
                >
                  {problemLength}/{MIN_PROBLEM_SOLUTION_LENGTH} karakter
                </p>
              </div>
            </div>

            {/* Solusi */}
            <div className="space-y-1.5">
              <label htmlFor="wizard-solution" className="text-sm font-bold text-slate-700 block">
                Usulan Solusi <span className="text-red-500">*</span>
              </label>
              <p className="text-xs text-gray-500">
                Apa yang kamu usulkan untuk memperbaikinya? Apa dampaknya jika dijalankan?
              </p>
              <div className="relative">
                <textarea
                  id="wizard-solution"
                  rows={5}
                  placeholder="Ceritakan solusi yang kamu usulkan..."
                  className={`${INPUT_CLASS} resize-none pr-12 ${
                    solutionError ? "border-red-300" : "border-gray-200"
                  }`}
                  value={formData.solution}
                  onChange={(e) => setField("solution", e.target.value)}
                  onBlur={() => markTouched("solution")}
                  aria-invalid={solutionError ? true : undefined}
                  aria-describedby="wizard-solution-counter"
                />
                <div className="absolute top-2.5 right-2.5">
                  <VoiceInputButton onResult={(text) => appendVoiceResult("solution", text)} />
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                {solutionError ? (
                  <p className="text-xs text-red-500 font-medium">{solutionError}</p>
                ) : (
                  <span />
                )}
                <p
                  id="wizard-solution-counter"
                  className={`text-xs font-semibold ${
                    solutionLength >= MIN_PROBLEM_SOLUTION_LENGTH
                      ? "text-emerald-600"
                      : "text-gray-400"
                  }`}
                >
                  {solutionLength}/{MIN_PROBLEM_SOLUTION_LENGTH} karakter
                </p>
              </div>
            </div>
          </section>

          {/* SECTION 3: Dampak & Efisiensi Biaya (Opsional) */}
          <section className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 md:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 font-extrabold text-sm flex items-center justify-center">
                  <Wallet className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-lg font-bold text-slate-800">
                    Dampak & Efisiensi Biaya
                  </h2>
                  <p className="text-xs text-gray-500">
                    Isi jika usulan Anda memberikan penghematan biaya terukur.
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                Opsional
              </span>
            </div>

            <div className="space-y-5">
              <div className="space-y-1.5">
                <label
                  htmlFor="wizard-cost-explanation"
                  className="text-sm font-bold text-slate-700 block"
                >
                  Alasan Hemat Biaya (Cost Effective){" "}
                  <span className="text-gray-400 font-normal text-xs">(Opsional)</span>
                </label>
                <textarea
                  id="wizard-cost-explanation"
                  rows={3}
                  placeholder="Mengapa usulan ini menghemat biaya?"
                  className={`${INPUT_CLASS} border-gray-200 resize-none`}
                  value={formData.costEffectiveExplanation}
                  onChange={(e) => setField("costEffectiveExplanation", e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="wizard-cost-nominal"
                  className="text-sm font-bold text-slate-700 block"
                >
                  Estimasi Penghematan (Rp){" "}
                  <span className="text-gray-400 font-normal text-xs">(Opsional)</span>
                </label>
                <input
                  id="wizard-cost-nominal"
                  type="number"
                  min="0"
                  placeholder="Contoh: 500000"
                  className={`${INPUT_CLASS} border-gray-200`}
                  value={formData.costEffectiveNominal}
                  onChange={(e) => setField("costEffectiveNominal", e.target.value)}
                />
              </div>
            </div>
          </section>

          {/* SECTION 4: Dokumentasi Foto (Opsional) */}
          <section className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 md:p-8 space-y-6">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 font-extrabold text-sm flex items-center justify-center">
                  <Camera className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-lg font-bold text-slate-800">Dokumentasi Foto</h2>
                  <p className="text-xs text-gray-500">
                    Foto kondisi awal, sesudah perbaikan, dan foto pendukung — tidak wajib.
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                Opsional
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {renderBeforeAfterTile(
                "before",
                "Foto Kondisi Awal (Before)",
                "PNG, JPG, JPEG (Maks. 5MB)",
                formData.beforeImage,
                beforeImagePreview
              )}
              {renderBeforeAfterTile(
                "after",
                "Foto Sesudah Perbaikan (After)",
                "Bisa di-upload menyusul",
                formData.afterImage,
                afterImagePreview
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-bold text-slate-700 block">
                Foto Pendukung{" "}
                <span className="text-gray-400 font-normal text-xs">
                  (Opsional, maks. {MAX_ADDITIONAL_IMAGES})
                </span>
              </label>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {formData.additionalImages.map((file, index) => (
                  <div
                    key={`${file.name}-${index}`}
                    className="relative aspect-square rounded-xl overflow-hidden border border-gray-200 bg-gray-50"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={additionalImagePreviews[index]}
                      alt={`Foto pendukung ${index + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeAdditionalImage(index)}
                      aria-label={`Hapus foto pendukung ${index + 1}`}
                      className="absolute top-1.5 right-1.5 w-6 h-6 bg-white rounded-full shadow-sm border border-gray-100 flex items-center justify-center text-gray-500 hover:text-red-500 hover:border-red-200 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                {canAddMore && (
                  <label
                    className={`cursor-pointer aspect-square border-2 border-dashed rounded-xl flex flex-col items-center justify-center text-center transition-all p-2 ${
                      isAdditionalDragActive
                        ? "border-primary bg-primary/5"
                        : additionalStatus.error
                        ? "border-red-300 bg-red-50"
                        : "border-gray-200 bg-gray-50 hover:border-gray-300"
                    }`}
                    onDragEnter={(e) => {
                      e.preventDefault();
                      setDragOverSlot("additional");
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverSlot("additional");
                    }}
                    onDragLeave={(e) => {
                      e.preventDefault();
                      setDragOverSlot((prev) => (prev === "additional" ? null : prev));
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverSlot(null);
                      const dropped = e.dataTransfer.files?.[0];
                      if (dropped) handleAdditionalFile(dropped);
                    }}
                  >
                    {additionalStatus.compressing ? (
                      <>
                        <Camera className="w-5 h-5 text-primary mb-1 animate-pulse motion-reduce:animate-none" />
                        <span className="text-[11px] font-bold text-slate-700">
                          Mengompres...
                        </span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-5 h-5 text-gray-400 mb-1" />
                        <span className="text-[11px] font-bold text-slate-700">
                          Tambah Foto
                        </span>
                      </>
                    )}
                    <input
                      type="file"
                      className="hidden"
                      accept="image/*"
                      disabled={additionalStatus.compressing}
                      onChange={(e) => {
                        const selected = e.target.files?.[0];
                        e.target.value = "";
                        if (selected) handleAdditionalFile(selected);
                      }}
                    />
                  </label>
                )}
              </div>

              {additionalStatus.error && (
                <p className="text-xs text-red-500 font-medium">{additionalStatus.error}</p>
              )}
            </div>
          </section>
        </div>

        {/* STICKY SIDEBAR (4 cols) */}
        <aside className="lg:col-span-4 lg:sticky lg:top-6 space-y-5">
          <div className="hidden lg:block">{renderQuotaBanner()}</div>

          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-primary" />
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                  Checklist Kelengkapan
                </h3>
              </div>
              <span className="text-xs font-extrabold text-primary bg-primary/10 px-2.5 py-1 rounded-full">
                {completedCount}/{checklist.length}
              </span>
            </div>

            {/* Progress bar */}
            <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-primary transition-all duration-300 rounded-full"
                style={{ width: `${Math.round((completedCount / checklist.length) * 100)}%` }}
              />
            </div>

            <ul className="space-y-2.5">
              {checklist.map((item) => (
                <li key={item.key} className="flex items-center gap-2.5 text-sm">
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                      item.done
                        ? "bg-emerald-100 text-emerald-600"
                        : "bg-gray-100 text-gray-400"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </span>
                  <span
                    className={
                      item.done
                        ? "text-slate-700 font-semibold text-xs"
                        : "text-gray-500 text-xs"
                    }
                  >
                    {item.label}
                  </span>
                </li>
              ))}
            </ul>

            <p className="text-[11px] text-gray-400 leading-relaxed border-t border-gray-100 pt-3">
              Dampak biaya & dokumentasi foto bersifat{" "}
              <strong className="text-slate-600">opsional</strong> dan dapat dilengkapi menyusul.
            </p>

            {/* Desktop Action Buttons */}
            <div className="hidden lg:flex flex-col gap-3 pt-2">
              {submitError && (
                <p className="text-xs text-red-600 font-semibold bg-red-50 border border-red-100 rounded-xl p-3">
                  {submitError}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting || savingDraft}
                className="w-full px-6 py-3.5 bg-primary text-white font-bold rounded-xl shadow-md shadow-primary/20 hover:bg-primary/90 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                {submitButtonLabel}
              </button>

              {mode !== "revise" && (
                <>
                  <button
                    type="button"
                    onClick={handleSaveDraft}
                    disabled={savingDraft || submitting}
                    className="w-full px-6 py-3 bg-blue-50 text-blue-700 border border-blue-100 font-bold rounded-xl hover:bg-blue-100 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <Save className="w-4 h-4" />
                    {savingDraft ? "Menyimpan..." : "Simpan Draft"}
                  </button>
                  {draftSaved && (
                    <span className="text-xs font-bold text-emerald-600 flex items-center justify-center gap-1">
                      <CheckCircle2 className="w-4 h-4" />
                      Draft tersimpan
                    </span>
                  )}
                  {draftSaveError && (
                    <p className="text-xs text-red-600 font-semibold text-center">
                      {draftSaveError}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* MOBILE STICKY BOTTOM ACTION BAR */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-gray-200 px-4 py-3 shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        {(submitError || draftSaveError) && (
          <p className="text-xs text-red-600 font-semibold mb-2 truncate">
            {submitError || draftSaveError}
          </p>
        )}
        <div className="flex items-center gap-2.5">
          {mode !== "revise" && (
            <button
              type="button"
              onClick={handleSaveDraft}
              disabled={savingDraft || submitting}
              className="px-4 py-2.5 bg-blue-50 text-blue-700 border border-blue-100 font-bold text-sm rounded-xl hover:bg-blue-100 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-60 shrink-0"
            >
              <Save className="w-4 h-4" />
              {savingDraft ? "Menyimpan..." : draftSaved ? "Tersimpan" : "Draft"}
            </button>
          )}
          <button
            type="submit"
            disabled={submitting || savingDraft}
            className="flex-1 px-5 py-2.5 bg-primary text-white font-bold text-sm rounded-xl shadow-md shadow-primary/20 hover:bg-primary/90 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            <span>{submitButtonLabel}</span>
            <span className="text-[11px] bg-white/20 px-2 py-0.5 rounded-full">
              {completedCount}/{checklist.length}
            </span>
          </button>
        </div>
      </div>
    </form>
  );
}
