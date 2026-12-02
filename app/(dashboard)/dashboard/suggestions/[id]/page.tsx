"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  CheckCircle,
  Clock,
  MessageSquare,
  Building2,
  Award,
  Send,
  XCircle,
  AlertCircle,
  Download,
  Info,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Pencil,
  X
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getCategoryMeta, isCostCategory } from "@/lib/suggestionConstants";
import { extractId } from "@/lib/authzHelpers";
import {
  ASSESSMENT_CRITERIA_A,
  KOLOM_A_MAX_SCORE,
  getCriterionOption,
  isKolomAComplete,
  validateKolomAAssessment,
} from "@/lib/assessmentRubric";

const EMPTY_ASSESSMENT = {
  original: 0,
  hoshinKanri: 0,
  yokoten: 0,
  sqcdmpe: {
    safety: 0,
    quality: 0,
    cost: 0,
    delivery: 0,
    morale: 0,
    productivity: 0,
    environment: 0,
    peopleDevelopment: 0,
  },
  costImpact: 0,
};

export default function SuggestionDetailPage() {
  const params = useParams();
  const suggestionId = params?.id as string;

  const { data: session } = useSession();
  const [suggestion, setSuggestion] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [commentText, setCommentText] = useState("");
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Reviewer decision state — approve/reject only happens from this page,
  // never from the approvals table, so a reviewer always sees full context
  // (problem, solution, photos, history) before deciding.
  const [assessmentModalOpen, setAssessmentModalOpen] = useState(false);
  const [showGuidance, setShowGuidance] = useState(false);
  const [assessmentData, setAssessmentData] = useState(EMPTY_ASSESSMENT);
  const [approveNote, setApproveNote] = useState("");
  const [decisionModalMode, setDecisionModalMode] = useState<"Revision" | "Rejected" | null>(null);
  const [decisionNote, setDecisionNote] = useState("");
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [reviewAction, setReviewAction] = useState<"approve" | "revision" | "reject" | null>(null);

  const fetchSuggestion = useCallback(async (showLoading = false) => {
    if (showLoading) setIsLoading(true);
    try {
      const res = await fetch(`/api/suggestions/${suggestionId}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to fetch");
      const data = await res.json();
      setSuggestion(data);
    } catch (err) {
      console.error("Failed to fetch suggestion:", err);
    } finally {
      if (showLoading) setIsLoading(false);
    }
  }, [suggestionId]);

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;

    setIsSubmittingComment(true);
    try {
      const res = await fetch(`/api/suggestions/${suggestionId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: commentText }),
      });
      if (res.ok) {
        const newComment = await res.json();
        setSuggestion((prev: any) => ({
          ...prev,
          comments: [...(prev.comments || []), newComment]
        }));
        setCommentText("");
        setTimeout(() => {
          chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
        }, 100);
      }
    } catch (error) {
      console.error("Failed to post comment:", error);
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const handleOpenAssessment = () => {
    setAssessmentData(EMPTY_ASSESSMENT);
    setApproveNote("");
    setShowGuidance(false);
    setAssessmentModalOpen(true);
  };

  const handleOpenDecisionModal = (mode: "Revision" | "Rejected") => {
    setDecisionModalMode(mode);
    setDecisionNote("");
    setDecisionError(null);
  };

  const handleCloseDecisionModal = () => {
    if (reviewAction) return;
    setDecisionModalMode(null);
    setDecisionNote("");
    setDecisionError(null);
  };

  const handleSubmitDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionModalMode) return;

    const trimmedNote = decisionNote.trim();
    if (!trimmedNote) {
      setDecisionError(
        decisionModalMode === "Revision"
          ? "Catatan revisi wajib diisi agar pengaju tahu bagian yang perlu diperbaiki."
          : "Alasan penolakan wajib diisi."
      );
      return;
    }

    setDecisionError(null);
    setReviewAction(decisionModalMode === "Revision" ? "revision" : "reject");
    try {
      const res = await fetch(`/api/suggestions/${suggestionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: decisionModalMode,
          reviewNote: trimmedNote,
        }),
      });
      if (res.ok) {
        setDecisionModalMode(null);
        setDecisionNote("");
        await fetchSuggestion(false);
      } else {
        const data = await res.json();
        setDecisionError(data.error || "Gagal menyimpan keputusan review.");
      }
    } catch (err) {
      console.error(err);
      setDecisionError("Terjadi kesalahan saat mengirim keputusan.");
    } finally {
      setReviewAction(null);
    }
  };

  const handleSubmitAssessment = async (e: React.FormEvent) => {
    e.preventDefault();

    const { original, hoshinKanri, yokoten, sqcdmpe, costImpact } = assessmentData;
    const kolomACheck = validateKolomAAssessment({ original, hoshinKanri, yokoten });
    if (!kolomACheck.ok) {
      alert(kolomACheck.error);
      return;
    }

    const totalKolom1 =
      kolomACheck.values.original +
      kolomACheck.values.hoshinKanri +
      kolomACheck.values.yokoten;
    const totalSQCDMPE = Object.values(sqcdmpe).reduce((a, b) => a + b, 0);

    if (totalKolom1 > KOLOM_A_MAX_SCORE) {
      alert(`Total Kolom Penilaian #1 tidak boleh melebihi ${KOLOM_A_MAX_SCORE} poin.`);
      return;
    }
    if (totalSQCDMPE > 40) {
      alert("Total Dampak Improvement (SQCDMPE+P) tidak boleh melebihi 40 poin.");
      return;
    }

    setReviewAction("approve");
    try {
      const trimmedApproveNote = approveNote.trim();
      const res = await fetch(`/api/suggestions/${suggestionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "Approved",
          assessment: {
            original,
            hoshinKanri,
            yokoten,
            sqcdmpe,
            notes: trimmedApproveNote,
          },
          costImpact,
          reviewNote: trimmedApproveNote,
        }),
      });
      if (res.ok) {
        setAssessmentModalOpen(false);
        await fetchSuggestion(false);
      } else {
        const data = await res.json();
        alert(data.error || "Gagal menyetujui suggestion");
      }
    } catch (err) {
      console.error(err);
      alert("Terjadi kesalahan");
    } finally {
      setReviewAction(null);
    }
  };

  useEffect(() => {
    if (!suggestionId) return;

    fetchSuggestion(true);

    // Polling every 3 seconds for realtime updates
    const intervalId = setInterval(() => {
      fetchSuggestion(false);
    }, 3000);

    return () => clearInterval(intervalId);
  }, [suggestionId, fetchSuggestion]);

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto flex justify-center items-center h-64">
        <p className="text-gray-500 font-medium animate-pulse">Loading detail...</p>
      </div>
    );
  }

  if (!suggestion || suggestion.error) {
    return (
      <div className="max-w-7xl mx-auto flex flex-col justify-center items-center h-64 space-y-4">
        <p className="text-red-500 font-medium">Suggestion not found or an error occurred.</p>
        <Link href="/dashboard/suggestions" className="text-blue-500 underline">Back to Suggestions</Link>
      </div>
    );
  }

  const statusConfig: Record<string, { color: string; bg: string; icon: any; label: string }> = {
    Pending: { color: "text-amber-700", bg: "bg-amber-100", icon: Clock, label: "Menunggu Review" },
    Approved: { color: "text-emerald-700", bg: "bg-emerald-100", icon: CheckCircle, label: "Disetujui" },
    Rejected: { color: "text-red-700", bg: "bg-red-100", icon: XCircle, label: "Ditolak" },
    Revision: { color: "text-blue-700", bg: "bg-blue-100", icon: AlertCircle, label: "Revisi" }
  };

  const currentStatus = statusConfig[suggestion.status] || statusConfig.Pending;
  const StatusIcon = currentStatus.icon;

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('id-ID', {
      day: 'numeric', month: 'short', year: 'numeric'
    });
  };

  const getInitials = (name: string) => {
    if (!name) return "?";
    return name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
  };

  const canManage =
    suggestion.viewerCanManage ??
    Boolean(session?.user?.permissions?.canManageSuggestions);
  const canManageAll =
    session?.user?.permissions?.canManageAllDepartments ??
    Boolean(session?.user?.permissions?.canManageSystem);
  const isSameDept =
    Boolean(session?.user?.department) &&
    extractId(suggestion.department) === session?.user?.department;
  const canReviewThis =
    suggestion.canReview ?? (canManage && (canManageAll || isSameDept));
  const isAuthor =
    Boolean(session?.user?.id) &&
    extractId(suggestion.author) === session?.user?.id;
  const isPendingReview = suggestion.status === "Pending";
  const categoryMeta = getCategoryMeta(suggestion.category);
  const reviewerNoteText = suggestion.reviewNote || suggestion.assessment?.notes || "";
  const isCostSuggestion = isCostCategory(suggestion.category);

  const totalKolom1 = assessmentData.original + assessmentData.hoshinKanri + assessmentData.yokoten;
  const kolomAComplete = isKolomAComplete(assessmentData);
  const totalSQCDMPE = Object.values(assessmentData.sqcdmpe).reduce((a, b) => a + b, 0);
  const totalKeseluruhan = totalKolom1 + totalSQCDMPE;

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">

      {/* Header Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard/suggestions"
            className="w-10 h-10 bg-white border border-gray-200 rounded-xl flex items-center justify-center text-slate-600 hover:bg-gray-50 transition-colors shadow-sm"
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-2xl font-extrabold text-slate-800 tracking-tight font-display">
                {suggestion.title}
              </h1>
              <span className={`px-3 py-1 ${currentStatus.bg} ${currentStatus.color} text-xs font-bold rounded-full flex items-center gap-1`}>
                <StatusIcon className="w-3 h-3" /> {currentStatus.label}
              </span>
            </div>
            <p className="text-gray-500 text-sm font-medium flex items-center gap-4">
              <span>ID: <span className="font-bold text-slate-700">#{suggestion._id.substring(suggestion._id.length - 6).toUpperCase()}</span></span>
              <span className="w-1 h-1 bg-gray-300 rounded-full"></span>
              <span className="flex items-center gap-1"><Award className="w-4 h-4 text-amber-500" /> +{suggestion.pointsAwarded || 0} Poin</span>
            </p>
          </div>
        </div>

        {suggestion.status === "Approved" && (
          <button
            onClick={async () => {
              setIsDownloading(true);
              try {
                const res = await fetch(`/api/suggestions/${suggestionId}/document`);
                if (!res.ok) {
                  const err = await res.json();
                  alert(err.error || "Gagal generate dokumen.");
                  return;
                }
                const blob = await res.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                const disposition = res.headers.get("Content-Disposition");
                const match = disposition?.match(/filename="(.+)"/);
                a.download = match ? match[1] : `suggestion_${suggestionId}.xlsx`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                window.URL.revokeObjectURL(url);
              } catch (err) {
                console.error(err);
                alert("Terjadi kesalahan saat mengunduh dokumen.");
              } finally {
                setIsDownloading(false);
              }
            }}
            disabled={isDownloading}
            className="px-5 py-2.5 bg-primary text-white font-bold rounded-xl hover:bg-blue-700 transition-colors flex items-center gap-2 shadow-sm disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {isDownloading ? "Mengunduh..." : "Download Dokumen"}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* LEFT COLUMN: MAIN CONTENT */}
        <div className="lg:col-span-2 space-y-6">

          {/* Reviewer Note Banner for Revision or Rejected */}
          {(suggestion.status === "Revision" || suggestion.status === "Rejected") && (
            <div
              className={`rounded-3xl p-5 md:p-6 border flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
                suggestion.status === "Revision"
                  ? "bg-blue-50 border-blue-200 text-blue-950"
                  : "bg-red-50 border-red-200 text-red-950"
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`mt-0.5 shrink-0 ${
                    suggestion.status === "Revision" ? "text-blue-600" : "text-red-600"
                  }`}
                >
                  {suggestion.status === "Revision" ? (
                    <AlertCircle className="w-5 h-5" />
                  ) : (
                    <XCircle className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0 space-y-1">
                  <h3 className="text-sm font-bold">
                    {suggestion.status === "Revision"
                      ? "Catatan Reviewer — Perlu Revisi"
                      : "Catatan Reviewer — Usulan Ditolak"}
                  </h3>
                  <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                    {reviewerNoteText || "Tidak ada catatan tambahan dari reviewer."}
                  </p>
                  {(suggestion.reviewedBy?.name || suggestion.reviewedAt) && (
                    <p
                      className={`text-xs font-medium pt-1 ${
                        suggestion.status === "Revision" ? "text-blue-700" : "text-red-700"
                      }`}
                    >
                      {suggestion.reviewedBy?.name ? `Oleh ${suggestion.reviewedBy.name}` : ""}
                      {suggestion.reviewedBy?.name && suggestion.reviewedAt ? " • " : ""}
                      {suggestion.reviewedAt ? formatDate(suggestion.reviewedAt) : ""}
                    </p>
                  )}
                </div>
              </div>
              {suggestion.status === "Revision" && isAuthor && (
                <Link
                  href={`/dashboard/suggestions/${suggestion._id}/edit`}
                  className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 text-white text-sm font-bold rounded-xl hover:bg-blue-700 transition-colors shadow-sm"
                >
                  <Pencil className="w-4 h-4" />
                  Perbaiki Usulan
                </Link>
              )}
            </div>
          )}

          {/* Detail Masalah & Solusi */}
          <div className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-gray-100 space-y-8">

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4 pb-6 border-b border-gray-100">
              <div>
                <p className="text-xs text-gray-400 font-bold uppercase tracking-wider mb-1.5">Kategori</p>
                <span
                  title={categoryMeta.label}
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${categoryMeta.badgeClass}`}
                >
                  {categoryMeta.label}
                </span>
              </div>
              <div>
                <p className="text-xs text-gray-400 font-bold uppercase tracking-wider mb-1.5">Area Kerja</p>
                {suggestion.workType ? (
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                      suggestion.workType === "Office"
                        ? "bg-sky-50 text-sky-700 border-sky-200"
                        : "bg-orange-50 text-orange-700 border-orange-200"
                    }`}
                  >
                    {suggestion.workType}
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-500 border border-gray-200">
                    Belum Diisi
                  </span>
                )}
              </div>
              <div>
                <p className="text-xs text-gray-400 font-bold uppercase tracking-wider mb-1.5">Departemen</p>
                <p className="text-sm font-bold text-slate-800">{suggestion.department?.name || "-"}</p>
              </div>
              <div>
                <p className="text-xs text-gray-400 font-bold uppercase tracking-wider mb-1.5">Tanggal Pengajuan</p>
                <p className="text-sm font-bold text-slate-800">{formatDate(suggestion.createdAt)}</p>
              </div>
              <div>
                <p className="text-xs text-gray-400 font-bold uppercase tracking-wider mb-1.5">Status Validasi</p>
                <p className="text-sm font-bold text-slate-800">{suggestion.status === "Approved" ? "Disetujui" : (suggestion.status === "Pending" ? "Menunggu" : suggestion.status)}</p>
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="text-base font-bold text-slate-800">Kondisi Saat Ini (Masalah)</h3>
              <div className="p-4 bg-red-50/50 rounded-2xl border border-red-100 text-slate-700 text-sm leading-relaxed whitespace-pre-wrap">
                {suggestion.problem}
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="text-base font-bold text-slate-800">Solusi yang Diusulkan</h3>
              <div className="p-4 bg-emerald-50/50 rounded-2xl border border-emerald-100 text-slate-700 text-sm leading-relaxed whitespace-pre-wrap">
                {suggestion.solution}
              </div>
            </div>

            {(suggestion.costEffective?.explanation || suggestion.costEffective?.nominal > 0) && (
              <div className="space-y-4">
                <h3 className="text-base font-bold text-slate-800">Efisiensi Biaya (Cost Effective)</h3>
                <div className="p-4 bg-blue-50/50 rounded-2xl border border-blue-100 text-slate-700 text-sm leading-relaxed whitespace-pre-wrap">
                  {suggestion.costEffective?.nominal > 0 && (
                    <div className="mb-2 font-bold text-blue-800">
                      Estimasi Hemat: Rp {suggestion.costEffective.nominal.toLocaleString('id-ID')}
                    </div>
                  )}
                  {suggestion.costEffective?.explanation && (
                    <p>{suggestion.costEffective.explanation}</p>
                  )}
                </div>
              </div>
            )}

            {/* Riwayat Revisi */}
            {suggestion.revisionHistory && suggestion.revisionHistory.length > 0 && (
              <div className="space-y-4 pt-6 border-t border-gray-100">
                <h3 className="text-base font-bold text-slate-800">Riwayat Revisi</h3>
                <div className="space-y-3">
                  {suggestion.revisionHistory.map((revision: any, idx: number) => (
                    <details key={idx} className="cursor-pointer group">
                      <summary className="font-semibold text-slate-700 py-3 px-4 bg-gray-50 rounded-2xl border border-gray-200 hover:bg-gray-100 transition-colors list-none flex items-center justify-between select-none">
                        <span>Revisi {suggestion.revisionHistory.length - idx}: {formatDate(revision.editedAt)}</span>
                        <span className="transform group-open:rotate-180 transition-transform text-gray-500">▼</span>
                      </summary>
                      <div className="mt-3 space-y-4 bg-gray-50 p-4 rounded-2xl border border-gray-200">
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                          <div>
                            <p className="text-xs text-gray-500 font-bold uppercase tracking-wider mb-2">Kategori (saat edit)</p>
                            <p className="text-sm font-bold text-slate-800">{getCategoryMeta(revision.category).label}</p>
                          </div>
                          <div>
                            <p className="text-xs text-gray-500 font-bold uppercase tracking-wider mb-2">Area Kerja (saat edit)</p>
                            <p className="text-sm font-bold text-slate-800">{revision.workType || "Belum Diisi"}</p>
                          </div>
                          <div>
                            <p className="text-xs text-gray-500 font-bold uppercase tracking-wider mb-2">Departemen (saat edit)</p>
                            <p className="text-sm font-bold text-slate-800">{revision.department?.name || "-"}</p>
                          </div>
                        </div>
                        {revision.title && (
                          <div className="space-y-2">
                            <p className="text-xs text-gray-500 font-bold uppercase tracking-wider">Judul</p>
                            <p className="text-sm text-slate-700 leading-relaxed">{revision.title}</p>
                          </div>
                        )}
                        <div className="space-y-2">
                          <p className="text-xs text-gray-500 font-bold uppercase tracking-wider">Masalah (saat edit)</p>
                          <div className="p-4 bg-red-50/50 rounded-2xl border border-red-100 text-slate-700 text-sm leading-relaxed whitespace-pre-wrap">
                            {revision.problem}
                          </div>
                        </div>
                        <div className="space-y-2">
                          <p className="text-xs text-gray-500 font-bold uppercase tracking-wider">Solusi (saat edit)</p>
                          <div className="p-4 bg-emerald-50/50 rounded-2xl border border-emerald-100 text-slate-700 text-sm leading-relaxed whitespace-pre-wrap">
                            {revision.solution}
                          </div>
                        </div>
                      </div>
                    </details>
                  ))}
                </div>
              </div>
            )}

            {suggestion.status === "Approved" && suggestion.assessment && (
              <div className="space-y-4 pt-6 border-t border-gray-100">
                <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-500" /> Detail Penilaian (Assessment)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100 space-y-3">
                    <h4 className="text-sm font-bold text-slate-700 mb-2 border-b border-gray-200 pb-2">A. Kriteria Penilaian (Maks {KOLOM_A_MAX_SCORE})</h4>
                    {ASSESSMENT_CRITERIA_A.map((criterion) => {
                      const score = Number(suggestion.assessment?.[criterion.key] || 0);
                      const matchedOption = getCriterionOption(criterion.key, score);
                      return (
                        <div key={criterion.key} className="flex justify-between items-start gap-3 text-sm">
                          <div>
                            <span className="text-gray-700 font-medium">{criterion.label}</span>
                            {matchedOption && (
                              <p className="text-xs text-gray-500 mt-0.5">{matchedOption.label}</p>
                            )}
                          </div>
                          <span className="font-bold text-slate-800 shrink-0">
                            {score} <span className="text-gray-400 font-normal">/ {criterion.max}</span>
                          </span>
                        </div>
                      );
                    })}
                    <div className="flex justify-between items-center text-sm pt-2 border-t border-gray-200">
                      <span className="text-gray-700 font-bold">Subtotal</span>
                      <span className="font-bold text-indigo-600">
                        {(suggestion.assessment.original || 0) + (suggestion.assessment.hoshinKanri || 0) + (suggestion.assessment.yokoten || 0)}{" "}
                        <span className="text-gray-400 font-normal">/ {KOLOM_A_MAX_SCORE}</span>
                      </span>
                    </div>
                  </div>

                  <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100 space-y-3">
                    <h4 className="text-sm font-bold text-slate-700 mb-2 border-b border-gray-200 pb-2">B. Dampak SQCDMPE+P (Maks 40)</h4>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-gray-600">Safety (S)</span>
                      <span className="font-bold text-slate-800">{suggestion.assessment.sqcdmpe?.safety || 0} <span className="text-gray-400 font-normal">/ 5</span></span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-gray-600">Quality (Q)</span>
                      <span className="font-bold text-slate-800">{suggestion.assessment.sqcdmpe?.quality || 0} <span className="text-gray-400 font-normal">/ 5</span></span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-gray-600">Cost (C)</span>
                      <span className="font-bold text-slate-800">{suggestion.assessment.sqcdmpe?.cost || 0} <span className="text-gray-400 font-normal">/ 5</span></span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-gray-600">Delivery (D)</span>
                      <span className="font-bold text-slate-800">{suggestion.assessment.sqcdmpe?.delivery || 0} <span className="text-gray-400 font-normal">/ 5</span></span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-gray-600">Morale (M)</span>
                      <span className="font-bold text-slate-800">{suggestion.assessment.sqcdmpe?.morale || 0} <span className="text-gray-400 font-normal">/ 5</span></span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-gray-600">Productivity (P)</span>
                      <span className="font-bold text-slate-800">{suggestion.assessment.sqcdmpe?.productivity || 0} <span className="text-gray-400 font-normal">/ 5</span></span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-gray-600">Environment (E)</span>
                      <span className="font-bold text-slate-800">{suggestion.assessment.sqcdmpe?.environment || 0} <span className="text-gray-400 font-normal">/ 5</span></span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-gray-600">People Dev. (P)</span>
                      <span className="font-bold text-slate-800">{suggestion.assessment.sqcdmpe?.peopleDevelopment || 0} <span className="text-gray-400 font-normal">/ 5</span></span>
                    </div>
                    <div className="flex justify-between items-center text-sm pt-2 border-t border-gray-200">
                      <span className="text-gray-700 font-bold">Subtotal</span>
                      <span className="font-bold text-blue-600">
                        {(suggestion.assessment.sqcdmpe?.safety || 0) + (suggestion.assessment.sqcdmpe?.quality || 0) + (suggestion.assessment.sqcdmpe?.cost || 0) + (suggestion.assessment.sqcdmpe?.delivery || 0) + (suggestion.assessment.sqcdmpe?.morale || 0) + (suggestion.assessment.sqcdmpe?.productivity || 0) + (suggestion.assessment.sqcdmpe?.environment || 0) + (suggestion.assessment.sqcdmpe?.peopleDevelopment || 0)} <span className="text-gray-400 font-normal">/ 40</span>
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex justify-end pt-2">
                   <div className="px-4 py-2 bg-amber-50 border border-amber-100 rounded-xl inline-flex items-center gap-2">
                     <span className="text-sm text-amber-800 font-medium">Total Poin Evaluasi:</span>
                     <span className="text-lg font-bold text-amber-600">{suggestion.pointsAwarded || 0} <span className="text-sm font-normal text-amber-400">/ 100</span></span>
                   </div>
                </div>

                {(reviewerNoteText || suggestion.reviewedBy?.name || suggestion.reviewedAt) && (
                  <div className="bg-emerald-50/60 border border-emerald-200 rounded-2xl p-4 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-bold text-emerald-900 uppercase tracking-wider">
                        Catatan Reviewer
                      </h4>
                      {(suggestion.reviewedBy?.name || suggestion.reviewedAt) && (
                        <span className="text-xs font-medium text-emerald-700">
                          {suggestion.reviewedBy?.name ? `${suggestion.reviewedBy.name}` : ""}
                          {suggestion.reviewedBy?.name && suggestion.reviewedAt ? " • " : ""}
                          {suggestion.reviewedAt ? formatDate(suggestion.reviewedAt) : ""}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-emerald-950 whitespace-pre-wrap break-words leading-relaxed">
                      {reviewerNoteText || "Tidak ada catatan tambahan."}
                    </p>
                  </div>
                )}
              </div>
            )}

          </div>

          {/* Before & After Photos */}
          <div className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-gray-100">
            <h3 className="text-base font-bold text-slate-800 mb-6">Dokumentasi Visual (Before / After)</h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

              {/* Before */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="px-3 py-1 bg-red-100 text-red-700 text-xs font-bold rounded-full">BEFORE</span>
                </div>
                <div className="aspect-video bg-gray-100 rounded-2xl border border-gray-200 overflow-hidden relative group">
                  {suggestion.images?.before ? (
                    <button type="button" onClick={() => setLightboxSrc(suggestion.images.before)} className="w-full h-full block cursor-zoom-in">
                      <img src={suggestion.images.before} alt="Before" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                    </button>
                  ) : (
                    <div className="w-full h-full bg-slate-200 flex flex-col items-center justify-center text-slate-400">
                      <span className="text-4xl">📷</span>
                      <span className="text-xs mt-2 font-medium">Tidak ada foto before</span>
                    </div>
                  )}
                </div>
              </div>

              {/* After */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="px-3 py-1 bg-emerald-100 text-emerald-700 text-xs font-bold rounded-full">AFTER</span>
                </div>
                <div className="aspect-video bg-gray-100 rounded-2xl border border-gray-200 overflow-hidden relative group">
                  {suggestion.images?.after ? (
                    <button type="button" onClick={() => setLightboxSrc(suggestion.images.after)} className="w-full h-full block cursor-zoom-in">
                      <img src={suggestion.images.after} alt="After" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                    </button>
                  ) : (
                    <div className="w-full h-full bg-slate-100 flex flex-col items-center justify-center text-slate-400">
                      <span className="text-4xl">📷</span>
                      <span className="text-xs mt-2 font-medium">Tidak ada foto after</span>
                    </div>
                  )}
                </div>
              </div>

            </div>

            {suggestion.images?.additional?.length > 0 && (
              <div className="mt-6 pt-6 border-t border-gray-100 space-y-3">
                <span className="px-3 py-1 bg-slate-100 text-slate-600 text-xs font-bold rounded-full">FOTO TAMBAHAN</span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  {suggestion.images.additional.map((src: string, idx: number) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setLightboxSrc(src)}
                      className="aspect-video bg-gray-100 rounded-2xl border border-gray-200 overflow-hidden group cursor-zoom-in"
                    >
                      <img src={src} alt={`Foto tambahan ${idx + 1}`} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

        </div>

        {/* RIGHT COLUMN: SIDEBAR */}
        <div className="lg:col-span-1 space-y-6">

          {/* Tinjauan Reviewer — scoped by department unless user has cross-department access */}
          {isPendingReview && canManage && (
            canReviewThis ? (
              <div className="bg-white rounded-3xl p-6 shadow-sm border-2 border-primary/15">
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-1">
                  Tinjauan Reviewer
                </h3>
                <p className="text-xs text-gray-500 mb-5 leading-relaxed">
                  Ide ini menunggu keputusan kamu. Setujui dengan mengisi rubrik penilaian, minta revisi jika perlu perbaikan, atau tolak dengan alasan jelas.
                </p>
                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={handleOpenAssessment}
                    disabled={!!reviewAction}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-primary text-white font-bold rounded-xl hover:bg-primary/90 transition-colors shadow-sm disabled:opacity-50"
                  >
                    <CheckCircle className="w-5 h-5" />
                    Setujui Ide
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenDecisionModal("Revision")}
                    disabled={!!reviewAction}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-blue-50 text-blue-700 font-bold rounded-xl border border-blue-200 hover:bg-blue-100 transition-colors disabled:opacity-50"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Minta Revisi
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenDecisionModal("Rejected")}
                    disabled={!!reviewAction}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-red-50 text-red-700 font-bold rounded-xl border border-red-200 hover:bg-red-100 transition-colors disabled:opacity-50"
                  >
                    <XCircle className="w-5 h-5" />
                    Tolak Ide
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-slate-50 rounded-3xl p-5 border border-slate-200 flex items-start gap-3">
                <Info className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-slate-800">
                    Di Luar Departemen Anda
                  </h3>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Usulan ini ditujukan untuk departemen{" "}
                    <span className="font-semibold">
                      {suggestion.department?.name || "-"}
                    </span>{" "}
                    dan hanya dapat dinilai oleh reviewer departemen tersebut atau reviewer lintas departemen.
                  </p>
                </div>
              </div>
            )
          )}

          {/* Info Pengaju */}
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-4 border-b border-gray-100 pb-3">Informasi Pengaju</h3>
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center font-bold text-lg font-display">
                {getInitials(suggestion.author?.name)}
              </div>
              <div>
                <p className="font-bold text-slate-800">{suggestion.author?.name || "Unknown User"}</p>
                <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5"><Building2 className="w-3 h-3" /> NIK: {suggestion.author?.nik || "-"}</p>
              </div>
            </div>
          </div>

          {/* Linimasa Status */}
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-5 border-b border-gray-100 pb-3">Linimasa</h3>

            <ol className="relative border-l-2 border-gray-100 ml-3 space-y-6">
              <li className="relative pl-6">
                <span className="absolute -left-[9px] top-0.5 w-4 h-4 rounded-full bg-blue-500 border-2 border-white shadow" />
                <p className="font-bold text-slate-800 text-sm">Ide Diajukan</p>
                <p className="text-xs text-gray-500 mt-0.5">{formatDate(suggestion.submittedAt || suggestion.createdAt)}</p>
              </li>

              {suggestion.status === "Pending" && (
                <li className="relative pl-6">
                  <span className="absolute -left-[9px] top-0.5 w-4 h-4 rounded-full bg-amber-400 border-2 border-white shadow" />
                  <p className="font-bold text-slate-800 text-sm">Menunggu Review</p>
                  <p className="text-xs text-gray-500 mt-0.5">Sedang ditinjau oleh approver</p>
                </li>
              )}

              {suggestion.status === "Revision" && (
                <li className="relative pl-6">
                  <span className="absolute -left-[9px] top-0.5 w-4 h-4 rounded-full bg-blue-400 border-2 border-white shadow" />
                  <p className="font-bold text-slate-800 text-sm">Butuh Revisi</p>
                  <p className="text-xs text-gray-500 mt-0.5">{formatDate(suggestion.updatedAt)}</p>
                </li>
              )}

              {suggestion.status === "Approved" && (
                <li className="relative pl-6">
                  <span className="absolute -left-[9px] top-0.5 w-4 h-4 rounded-full bg-emerald-500 border-2 border-white shadow" />
                  <p className="font-bold text-slate-800 text-sm">Disetujui</p>
                  <p className="text-xs text-gray-500 mt-0.5">{formatDate(suggestion.updatedAt)}</p>
                </li>
              )}

              {suggestion.status === "Rejected" && (
                <li className="relative pl-6">
                  <span className="absolute -left-[9px] top-0.5 w-4 h-4 rounded-full bg-red-500 border-2 border-white shadow" />
                  <p className="font-bold text-slate-800 text-sm">Ditolak</p>
                  <p className="text-xs text-gray-500 mt-0.5">{formatDate(suggestion.updatedAt)}</p>
                </li>
              )}
            </ol>
          </div>

          {/* Kolom Diskusi / Komentar */}
          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 flex flex-col h-[500px]">
            <div className="p-4 border-b border-gray-100">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-blue-500" /> Diskusi & Catatan
              </h3>
            </div>

            {/* Chat Area */}
            <div className="flex-1 p-4 overflow-y-auto space-y-4 bg-slate-50/50">
              {!suggestion.comments || suggestion.comments.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center">
                  <MessageSquare className="w-8 h-8 text-gray-300 mb-2" />
                  <p className="text-xs text-gray-400 font-medium">Belum ada diskusi untuk suggestion ini.</p>
                </div>
              ) : (
                suggestion.comments.map((comment: any, idx: number) => {
                  const isSelf = session?.user?.id === comment.author?._id;
                  return (
                    <div key={idx} className={`flex gap-3 ${isSelf ? 'flex-row-reverse' : ''}`}>
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${isSelf ? 'bg-blue-100 text-blue-600' : 'bg-emerald-100 text-emerald-600'}`}>
                        {getInitials(comment.author?.name)}
                      </div>
                      <div className={isSelf ? 'text-right' : ''}>
                        <div className={`p-3 rounded-2xl shadow-sm text-sm ${isSelf ? 'bg-primary text-white rounded-tr-none text-left' : 'bg-white border border-gray-100 text-slate-700 rounded-tl-none'}`}>
                          {comment.text}
                        </div>
                        <p className={`text-[10px] text-gray-400 mt-1 ${isSelf ? 'mr-1' : 'ml-1'}`}>
                          {comment.author?.name} • {new Date(comment.createdAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Input Chat */}
            <form onSubmit={handleSubmitComment} className="p-3 bg-white border-t border-gray-100 flex gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Tulis komentar..."
                disabled={isSubmittingComment}
                className="flex-1 px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-primary transition-colors disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={isSubmittingComment || !commentText.trim()}
                className="w-10 h-10 bg-primary text-white rounded-xl flex items-center justify-center shadow-md hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>

        </div>
      </div>

      {/* RUBRIC ASSESSMENT MODAL */}
      {assessmentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl my-8 overflow-hidden flex flex-col">
            <div className="p-6 border-b border-gray-100">
              <div className="flex justify-between items-center">
                <h3 className="text-lg font-bold font-display text-slate-800">Kolom Penilaian (Rubrik Approval)</h3>
                <button onClick={() => setAssessmentModalOpen(false)} className="text-gray-400 hover:text-red-500 transition-colors">
                  <XCircle className="w-6 h-6" />
                </button>
              </div>
              <p className="text-sm text-gray-500 mt-1">Berikan penilaian untuk menyetujui <span className="font-bold text-primary">{suggestion.title}</span>.</p>
            </div>

            <div className="p-6 overflow-y-auto max-h-[60vh]">

              {/* GUIDANCE TOGGLE */}
              <div className="mb-6 bg-blue-50/50 rounded-xl border border-blue-100 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowGuidance(!showGuidance)}
                  className="w-full flex items-center justify-between p-4 text-left hover:bg-blue-50 transition-colors"
                >
                  <div className="flex items-center gap-2 text-blue-800 font-bold">
                    <Info className="w-5 h-5 text-blue-600" />
                    Panduan & Matrix Penilaian
                  </div>
                  {showGuidance ? <ChevronUp className="w-5 h-5 text-blue-600" /> : <ChevronDown className="w-5 h-5 text-blue-600" />}
                </button>

                {showGuidance && (
                  <div className="p-4 pt-0 text-sm text-slate-700 space-y-4 border-t border-blue-100/50 mt-2">
                    <div>
                      <h5 className="font-bold mb-2">A. Kriteria Penilaian (Maks {KOLOM_A_MAX_SCORE} Poin)</h5>
                      <div className="space-y-2.5">
                        {ASSESSMENT_CRITERIA_A.map((criterion) => (
                          <div key={criterion.key} className="bg-white rounded-lg p-3 border border-blue-100/70">
                            <p className="font-bold text-slate-800 text-xs uppercase tracking-wide mb-1.5">
                              {criterion.number}. {criterion.label} (Maks {criterion.max} Poin)
                            </p>
                            <ul className="space-y-1 text-xs text-gray-600">
                              {criterion.options.map((opt) => (
                                <li key={opt.score} className="flex items-start gap-2">
                                  <span className="font-bold text-blue-700 shrink-0 w-14">
                                    {opt.score} Poin:
                                  </span>
                                  <span>{opt.label}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div>
                      <h5 className="font-bold mb-1">B. Dampak SQCDMPE+P (Skala 1-5)</h5>
                      <p className="text-gray-600 mb-2">Pilih tingkat dampak improvement untuk setiap kategori berdasarkan skala berikut:</p>
                      <div className="grid grid-cols-5 gap-2 text-center text-xs font-medium">
                        <div className="bg-white p-2 rounded border border-gray-200">1: Sangat Rendah</div>
                        <div className="bg-white p-2 rounded border border-gray-200">2: Rendah</div>
                        <div className="bg-white p-2 rounded border border-gray-200">3: Sedang</div>
                        <div className="bg-white p-2 rounded border border-gray-200">4: Tinggi</div>
                        <div className="bg-white p-2 rounded border border-gray-200">5: Sangat Tinggi</div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <form id="assessmentForm" onSubmit={handleSubmitAssessment} className="space-y-8">

                {/* Kolom #1: Kriteria Penilaian (60 poin) */}
                <div>
                  <h4 className="font-bold text-slate-800 mb-4 pb-2 border-b border-gray-100 flex justify-between items-end">
                    <span>A. Kriteria Penilaian</span>
                    <span className="text-xs font-medium text-gray-500 font-sans">Pilih satu opsi per kriteria (Maks {KOLOM_A_MAX_SCORE} Poin)</span>
                  </h4>
                  <div className="space-y-4">
                    {ASSESSMENT_CRITERIA_A.map((criterion) => {
                      const selectedScore = assessmentData[criterion.key];
                      const selectedOption = getCriterionOption(criterion.key, selectedScore);
                      return (
                        <div key={criterion.key} className="p-4 rounded-xl bg-gray-50 border border-gray-100 space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <span className="block text-sm font-bold text-slate-800">
                                {criterion.number}. {criterion.label}
                              </span>
                              <p className="text-xs text-gray-500 mt-0.5">{criterion.description}</p>
                            </div>
                            <span
                              className={`text-xs font-bold px-2.5 py-1 rounded-lg border shrink-0 ${
                                selectedOption
                                  ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                                  : "bg-amber-50 text-amber-700 border-amber-200"
                              }`}
                            >
                              {selectedOption ? `${selectedScore} / ${criterion.max} Poin` : `Belum dipilih (Maks ${criterion.max})`}
                            </span>
                          </div>

                          <div
                            role="radiogroup"
                            aria-label={`${criterion.number}. ${criterion.label}`}
                            className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
                          >
                            {criterion.options.map((opt) => {
                              const isSelected = selectedScore === opt.score;
                              return (
                                <button
                                  key={opt.score}
                                  type="button"
                                  role="radio"
                                  aria-checked={isSelected}
                                  onClick={() =>
                                    setAssessmentData((prev) => ({
                                      ...prev,
                                      [criterion.key]: opt.score,
                                    }))
                                  }
                                  className={`p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-2 ${
                                    isSelected
                                      ? "bg-primary/5 border-primary ring-2 ring-primary/20 shadow-sm"
                                      : "bg-white border-gray-200 hover:border-primary/40 hover:bg-blue-50/30"
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2 w-full">
                                    <span
                                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold ${
                                        isSelected
                                          ? "bg-primary text-white"
                                          : "bg-slate-100 text-slate-700"
                                      }`}
                                    >
                                      {opt.score} Poin
                                    </span>
                                    <span
                                      className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                                        isSelected ? "border-primary bg-primary" : "border-gray-300 bg-white"
                                      }`}
                                    >
                                      {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                                    </span>
                                  </div>
                                  <p
                                    className={`text-xs leading-snug ${
                                      isSelected ? "font-semibold text-slate-900" : "text-gray-600"
                                    }`}
                                  >
                                    {opt.label}
                                  </p>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-4 p-3 rounded-lg bg-indigo-50 border border-indigo-100 flex justify-between items-center">
                    <div>
                      <span className="text-sm font-bold text-indigo-800">Subtotal Kriteria:</span>
                      {!kolomAComplete && (
                        <p className="text-xs text-amber-700 mt-0.5">
                          Pilih semua 3 kriteria di atas sebelum menyetujui ide.
                        </p>
                      )}
                    </div>
                    <span className={`text-lg font-bold font-display ${totalKolom1 > KOLOM_A_MAX_SCORE ? 'text-red-500' : 'text-indigo-600'}`}>
                      {totalKolom1} <span className="text-sm font-sans text-indigo-400">/ {KOLOM_A_MAX_SCORE}</span>
                    </span>
                  </div>
                </div>

                {/* Kolom #2: Dampak Improvement SQCDMPE+P (40 poin) */}
                <div>
                  <h4 className="font-bold text-slate-800 mb-4 pb-2 border-b border-gray-100 flex justify-between items-end">
                    <span>B. Dampak Improvement (SQCDMPE + P)</span>
                    <span className="text-xs font-medium text-gray-500 font-sans">Total Maksimal 40 Poin — Skala 1–5</span>
                  </h4>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {[
                      { key: 'safety', label: 'Safety (S)' },
                      { key: 'quality', label: 'Quality (Q)' },
                      { key: 'cost', label: 'Cost (C)' },
                      { key: 'delivery', label: 'Delivery (D)' },
                      { key: 'morale', label: 'Morale (M)' },
                      { key: 'productivity', label: 'Productivity (P)' },
                      { key: 'environment', label: 'Environment (E)' },
                      { key: 'peopleDevelopment', label: 'People Dev. (P)' }
                    ].map(item => (
                      <div key={item.key} className="flex flex-col p-3 rounded-xl bg-gray-50 border border-gray-100">
                        <label className="text-xs font-bold text-slate-700 mb-2">{item.label}</label>
                        <select
                          required
                          className="w-full text-center px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary font-bold text-slate-800 bg-white"
                          value={(assessmentData.sqcdmpe as any)[item.key]}
                          onChange={(e) => setAssessmentData({
                            ...assessmentData,
                            sqcdmpe: { ...assessmentData.sqcdmpe, [item.key]: parseInt(e.target.value) || 0 }
                          })}
                        >
                          <option value={0}>0</option>
                          <option value={1}>1</option>
                          <option value={2}>2</option>
                          <option value={3}>3</option>
                          <option value={4}>4</option>
                          <option value={5}>5</option>
                        </select>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 p-3 rounded-lg bg-blue-50 border border-blue-100 flex justify-between items-center">
                    <span className="text-sm font-bold text-blue-800">Subtotal SQCDMPE+P:</span>
                    <span className={`text-lg font-bold font-display ${totalSQCDMPE > 40 ? 'text-red-500' : 'text-primary'}`}>
                      {totalSQCDMPE} <span className="text-sm font-sans text-blue-400">/ 40</span>
                    </span>
                  </div>
                </div>

                {/* Cost Impact */}
                {isCostSuggestion && (
                  <div>
                    <h4 className="font-bold text-emerald-800 mb-2">Estimasi Penghematan (Rp)</h4>
                    <input
                      type="number" min="0"
                      className="w-full px-4 py-3 border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 font-bold text-slate-800 bg-emerald-50/30"
                      placeholder="Contoh: 1500000"
                      value={assessmentData.costImpact || ''}
                      onChange={(e) => setAssessmentData({...assessmentData, costImpact: parseInt(e.target.value) || 0})}
                    />
                    <p className="text-xs text-gray-500 mt-2">Karena ini kategori Cost / Cost Down, masukkan nominal penghematan jika ada.</p>
                  </div>
                )}

                {/* Catatan Reviewer (Opsional) */}
                <div>
                  <label htmlFor="approve-review-note" className="block font-bold text-slate-800 mb-2">
                    Catatan Reviewer <span className="text-xs font-normal text-gray-400">(Opsional)</span>
                  </label>
                  <textarea
                    id="approve-review-note"
                    rows={3}
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-sm text-slate-800 bg-gray-50 resize-none"
                    placeholder="Tambahkan apresiasi, catatan implementasi, atau saran lanjutan..."
                    value={approveNote}
                    onChange={(e) => setApproveNote(e.target.value)}
                  />
                </div>
              </form>
            </div>

            <div className="p-6 border-t border-gray-100 bg-gray-50 flex justify-between items-center">
              <div className="text-slate-800 font-bold">
                Total Poin Keseluruhan: <span className="text-2xl text-primary font-display ml-2">
                  {totalKeseluruhan}
                </span>
                <span className="text-sm text-gray-400 font-sans ml-1">/ 100</span>
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setAssessmentModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl font-bold text-gray-600 hover:bg-gray-200 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit" form="assessmentForm"
                  disabled={reviewAction === "approve" || !kolomAComplete || totalSQCDMPE > 40 || totalKolom1 > KOLOM_A_MAX_SCORE}
                  className="px-6 py-2.5 rounded-xl font-bold text-white bg-primary hover:bg-blue-700 transition-all shadow-sm hover:shadow-md disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  <CheckCircle className="w-5 h-5" />
                  {reviewAction === "approve" ? "Memproses..." : "Approve Ide"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* REVISION / REJECT NOTE MODAL */}
      {decisionModalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm"
          onClick={handleCloseDecisionModal}
        >
          <div
            className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 border-b border-gray-100 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold font-display text-slate-800">
                  {decisionModalMode === "Revision" ? "Minta Revisi Usulan" : "Tolak Usulan"}
                </h3>
                <p className="text-sm text-gray-500 mt-1">
                  {decisionModalMode === "Revision"
                    ? "Jelaskan bagian yang perlu diperbaiki oleh pengaju."
                    : "Berikan alasan penolakan yang jelas untuk pengaju."}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseDecisionModal}
                disabled={!!reviewAction}
                aria-label="Tutup modal"
                className="text-gray-400 hover:text-slate-600 transition-colors disabled:opacity-50"
              >
                <XCircle className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleSubmitDecision} className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="decision-review-note"
                  className="block text-sm font-bold text-slate-700"
                >
                  Catatan Reviewer <span className="text-red-500">*</span>
                </label>
                <textarea
                  id="decision-review-note"
                  rows={4}
                  required
                  value={decisionNote}
                  onChange={(e) => {
                    setDecisionNote(e.target.value);
                    if (decisionError) setDecisionError(null);
                  }}
                  placeholder={
                    decisionModalMode === "Revision"
                      ? "Contoh: Mohon lengkapi estimasi biaya dan foto area kerja sebelum perbaikan..."
                      : "Contoh: Ide serupa sudah diterapkan di lini lain dan tidak sesuai standar keselamatan..."
                  }
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none"
                />
                {decisionError && (
                  <p className="text-xs text-red-600 font-semibold">{decisionError}</p>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleCloseDecisionModal}
                  disabled={!!reviewAction}
                  className="px-5 py-2.5 rounded-xl font-bold text-gray-600 hover:bg-gray-100 transition-colors disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={!!reviewAction}
                  className={`px-6 py-2.5 rounded-xl font-bold text-white transition-all shadow-sm disabled:opacity-50 flex items-center gap-2 ${
                    decisionModalMode === "Revision"
                      ? "bg-blue-600 hover:bg-blue-700"
                      : "bg-red-600 hover:bg-red-700"
                  }`}
                >
                  {decisionModalMode === "Revision" ? (
                    <>
                      <RotateCcw className="w-4 h-4" />
                      {reviewAction === "revision" ? "Mengirim..." : "Kirim Permintaan Revisi"}
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4" />
                      {reviewAction === "reject" ? "Menolak..." : "Tolak Usulan"}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* IMAGE LIGHTBOX */}
      {lightboxSrc && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-6"
          onClick={() => setLightboxSrc(null)}
        >
          <button
            onClick={() => setLightboxSrc(null)}
            className="absolute top-6 right-6 text-white/70 hover:text-white transition-colors"
          >
            <X className="w-8 h-8" />
          </button>
          <img
            src={lightboxSrc}
            alt="Preview"
            className="max-w-full max-h-full rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
