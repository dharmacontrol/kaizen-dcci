"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Award,
  CheckCircle,
  DollarSign,
  Edit3,
  FileText,
  Flame,
  Plus,
  TrendingUp,
} from "lucide-react";
import type { DashboardRoleProps } from "@/lib/dashboardHelpers";
import { getCategoryMeta } from "@/lib/suggestionConstants";
import {
  AnnouncementsBanner,
  RecentNewsGrid,
  SqcdmpeBreakdownChart,
  WorkTypeBreakdownCard,
  formatCurrency,
  getStatusMeta,
  getWorkTypeBadgeClass,
} from "./DashboardShared";

export default function ProposerDashboard({
  userName,
  stats,
  analytics,
  announcements,
  recentNews,
  isNewsLoading,
}: DashboardRoleProps) {
  const quotaPct =
    stats.quota.max > 0
      ? Math.min(100, Math.round((stats.quota.used / stats.quota.max) * 100))
      : 0;
  const quotaRemaining = Math.max(0, stats.quota.max - stats.quota.used);
  const totalAttentionCount = stats.myCounts.revision + stats.myCounts.draft;

  return (
    <div className="space-y-6">
      <AnnouncementsBanner announcements={announcements} />

      {/* HERO BANNER + PRIMARY CTA */}
      <div className="relative w-full rounded-3xl overflow-hidden bg-gradient-to-r from-blue-50 via-indigo-50 to-white shadow-sm border border-indigo-100 flex flex-col md:flex-row items-center justify-between p-6 sm:p-10">
        <div className="z-10 flex-1 text-slate-800 mb-6 md:mb-0 md:pr-10">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary">
              Ruang Inovasi Saya
            </span>
            {stats.departmentName && (
              <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-white text-slate-600 border border-slate-200">
                Dept: {stats.departmentName}
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-display font-bold uppercase tracking-wide leading-tight text-slate-900">
            Selamat Datang, {userName}
          </h1>
          <p className="text-sm sm:text-base text-gray-600 leading-relaxed max-w-xl mt-2 mb-5">
            Bagikan ide perbaikan kerja Anda dengan kerangka SQCDMPE, pantau
            progres penilaian reviewer, dan raih poin terbaik bulan ini.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/dashboard/suggestions/create"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-primary text-white text-sm font-bold shadow-sm hover:bg-primary/90 transition-colors"
            >
              <Plus className="w-4 h-4" />+ Buat Suggestion Baru
            </Link>
            <Link
              href="/dashboard/suggestions"
              className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white text-slate-700 border border-slate-200 text-sm font-semibold hover:bg-slate-50 transition-colors"
            >
              Lihat Ide Saya <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
        <div className="relative w-full md:w-1/3 h-44 sm:h-52 flex-shrink-0 z-10">
          <Image
            src="/assets/undraw/undraw_coffee-with-friends_ocg2.svg"
            alt="Welcome Illustration"
            fill
            className="object-contain md:object-right-bottom"
            priority
          />
        </div>
      </div>

      {/* MONTHLY QUOTA PROGRESS */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-gray-100">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <Flame className="w-4 h-4 text-orange-500" /> Kuota Pengajuan Bulan
              Ini ({stats.quota.period})
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              {quotaRemaining > 0
                ? `Anda masih memiliki ${quotaRemaining} kuota pengajuan ide non-draft bulan ini.`
                : "Kuota pengajuan bulan ini sudah penuh. Anda tetap dapat menyimpan ide sebagai Draft."}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <span className="text-xl font-bold font-display text-slate-900">
              {stats.quota.used}
            </span>
            <span className="text-sm text-gray-400 font-semibold">
              {" "}
              / {stats.quota.max} usulan
            </span>
          </div>
        </div>
        <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              quotaRemaining === 0 ? "bg-amber-500" : "bg-primary"
            }`}
            style={{ width: `${quotaPct}%` }}
          />
        </div>
      </div>

      {/* 4 PERSONAL KPIS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <div className="bg-slate-900 rounded-2xl p-6 shadow-sm relative overflow-hidden flex flex-col justify-center">
          <div className="absolute top-0 right-0 p-4 opacity-10">
            <TrendingUp className="w-24 h-24 text-white" />
          </div>
          <div className="relative z-10">
            <div className="w-10 h-10 bg-yellow-400/20 rounded-full flex items-center justify-center mb-3">
              <span className="text-2xl">🏅</span>
            </div>
            <h3 className="text-slate-300 text-xs font-bold uppercase tracking-wider mb-1">
              Total Poin Saya
            </h3>
            <p className="text-3xl font-bold text-yellow-400 font-display">
              {stats.personalPoints}{" "}
              <span className="text-sm text-yellow-400/70 font-sans">pts</span>
            </p>
          </div>
        </div>

        <Link
          href="/dashboard/leaderboard"
          className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 hover:border-indigo-200 transition-colors flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="w-10 h-10 bg-indigo-50 rounded-full flex items-center justify-center text-indigo-600">
                <Award className="w-5 h-5" />
              </div>
              {stats.myRank?.rankDelta !== null &&
                stats.myRank?.rankDelta !== undefined && (
                  <span
                    className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                      stats.myRank.rankDelta > 0
                        ? "bg-emerald-50 text-emerald-700"
                        : stats.myRank.rankDelta < 0
                          ? "bg-red-50 text-red-700"
                          : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {stats.myRank.rankDelta > 0
                      ? `▲ +${stats.myRank.rankDelta}`
                      : stats.myRank.rankDelta < 0
                        ? `▼ ${stats.myRank.rankDelta}`
                        : "• Tetap"}
                  </span>
                )}
            </div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-1">
              Peringkat Bulan Ini
            </h3>
            <p className="text-3xl font-bold text-slate-900 font-display">
              {stats.myRank ? `#${stats.myRank.rank}` : "-"}
              <span className="text-xs font-sans font-medium text-gray-400 ml-1">
                / {stats.totalRankedUsers}
              </span>
            </p>
          </div>
          <p className="text-xs text-indigo-600 font-medium mt-2">
            {stats.myRank?.pointsToNext !== null &&
            stats.myRank?.pointsToNext !== undefined
              ? stats.myRank.pointsToNext === 0
                ? "Menyamai rank atas"
                : `${stats.myRank.pointsToNext} pts lagi ke rank atas`
              : "Lihat klasemen lengkap →"}
          </p>
        </Link>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 bg-emerald-50 rounded-full flex items-center justify-center text-emerald-600 mb-3">
              <CheckCircle className="w-5 h-5" />
            </div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-1">
              Ide Disetujui
            </h3>
            <p className="text-3xl font-bold text-slate-900 font-display">
              {stats.myCounts.approved}
            </p>
          </div>
          <p className="text-xs text-gray-500 mt-2">
            {stats.myCounts.pending} menunggu review •{" "}
            {stats.myCounts.totalSubmitted} dikirim
          </p>
        </div>

        <div className="bg-emerald-600 rounded-2xl p-6 shadow-sm relative overflow-hidden flex flex-col justify-center">
          <div className="absolute -bottom-4 -right-4 p-4 opacity-10">
            <DollarSign className="w-28 h-28 text-white" />
          </div>
          <div className="relative z-10">
            <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center mb-3 text-white">
              <DollarSign className="w-5 h-5" />
            </div>
            <h3 className="text-white/90 text-xs font-bold uppercase tracking-wider mb-1">
              Cost Saving Saya
            </h3>
            <p className="text-xl md:text-2xl font-bold text-white font-display truncate">
              {formatCurrency(stats.myCounts.approvedCostImpact)}
            </p>
          </div>
        </div>
      </div>

      {/* PERLU TINDAKAN KAMU (DRAFT & REVISION) */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="font-bold text-slate-800 font-display flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-amber-500" /> Perlu Tindakan
              Kamu
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Ide berstatus Revision (perlu perbaikan sesuai catatan reviewer)
              dan Draft yang belum dikirim.
            </p>
          </div>
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200 self-start">
            {totalAttentionCount > stats.myAttentionItems.length
              ? `Menampilkan ${stats.myAttentionItems.length} dari ${totalAttentionCount} item`
              : `${totalAttentionCount} item`}
          </span>
        </div>

        {stats.myAttentionItems.length === 0 ? (
          <div className="rounded-xl bg-slate-50 border border-slate-100 p-6 text-center">
            <p className="text-sm font-medium text-slate-600">
              Tidak ada Draft atau permintaan Revisi yang tertunda.
            </p>
            <p className="text-xs text-gray-400 mt-1">
              Semua ide perbaikan Anda sudah dalam proses atau selesai ditinjau.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {stats.myAttentionItems.map((item) => {
              const statusMeta = getStatusMeta(item.status);
              const catMeta = item.category
                ? getCategoryMeta(item.category)
                : null;
              return (
                <div
                  key={item._id}
                  className="p-4 rounded-xl border border-gray-200 hover:border-primary/30 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white"
                >
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${statusMeta.badgeClass}`}
                      >
                        {item.status === "Revision" ? "Perlu Revisi" : "Draft"}
                      </span>
                      {catMeta && (
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${catMeta.badgeClass}`}
                        >
                          {catMeta.shortLabel}
                        </span>
                      )}
                      {item.workType && (
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${getWorkTypeBadgeClass(item.workType)}`}
                        >
                          {item.workType}
                        </span>
                      )}
                    </div>
                    <h4 className="font-bold text-sm text-slate-900 line-clamp-1">
                      {item.title}
                    </h4>
                    {item.status === "Revision" && item.reviewNote && (
                      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                        <span className="font-bold">Catatan Reviewer: </span>
                        {item.reviewNote}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={
                        item.status === "Draft"
                          ? `/dashboard/suggestions/create?draftId=${item._id}`
                          : `/dashboard/suggestions/${item._id}/edit`
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary/90 transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      {item.status === "Revision"
                        ? "Perbaiki & Kirim Ulang"
                        : "Lanjutkan Draft"}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <RecentNewsGrid
        recentNews={recentNews}
        isNewsLoading={isNewsLoading}
      />

      {/* PERSONAL SQCDMPE SUMMARY & RECENT SUGGESTIONS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-6">
          <SqcdmpeBreakdownChart
            categories={analytics?.categories ?? []}
            title="Ringkasan Kategori SQCDMPE Saya"
            subtitle="Distribusi kategori dari seluruh ide non-draft Anda"
          />
          <WorkTypeBreakdownCard
            workTypes={analytics?.workTypes ?? []}
            title="Area Kerja Ide Saya"
          />
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col">
          <div className="flex items-center justify-between mb-5">
            <h3 className="font-bold text-slate-800 font-display flex items-center gap-2">
              <FileText className="w-5 h-5 text-orange-500" /> Ide Terakhir Saya
            </h3>
            <Link
              href="/dashboard/suggestions"
              className="text-xs font-bold text-primary hover:underline"
            >
              Semua Ide →
            </Link>
          </div>

          <div className="space-y-3 flex-1">
            {stats.myRecentSuggestions.length > 0 ? (
              stats.myRecentSuggestions.map((item) => {
                const statusMeta = getStatusMeta(item.status);
                const catMeta = item.category
                  ? getCategoryMeta(item.category)
                  : null;
                return (
                  <Link
                    key={item._id}
                    href={
                      item.status === "Draft"
                        ? `/dashboard/suggestions/create?draftId=${item._id}`
                        : `/dashboard/suggestions/${item._id}`
                    }
                    className="block p-4 rounded-xl border border-gray-100 hover:border-blue-200 hover:shadow-sm transition-all"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold font-mono text-gray-400">
                          {item._id.slice(-8).toUpperCase()}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                        {item.workType && (
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${getWorkTypeBadgeClass(item.workType)}`}
                          >
                            {item.workType}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-gray-400">
                        {new Date(item.createdAt).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                    <p className="font-bold text-slate-800 text-sm line-clamp-1">
                      {item.title}
                    </p>
                    <div className="flex items-center justify-between gap-2 mt-2">
                      {catMeta ? (
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${catMeta.badgeClass}`}
                        >
                          {catMeta.shortLabel}
                        </span>
                      ) : (
                        <span />
                      )}
                      {item.pointsAwarded > 0 && (
                        <span className="text-xs font-bold text-emerald-600">
                          +{item.pointsAwarded} pts
                        </span>
                      )}
                    </div>
                  </Link>
                );
              })
            ) : (
              <div className="text-center py-10">
                <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-3">
                  <FileText className="w-5 h-5 text-gray-400" />
                </div>
                <p className="text-sm font-medium text-gray-500">
                  Anda belum mengirimkan ide apapun.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
