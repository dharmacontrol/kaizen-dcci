"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle,
  ClipboardCheck,
  Clock,
  DollarSign,
  Plus,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DashboardRoleProps } from "@/lib/dashboardHelpers";
import { getCategoryMeta } from "@/lib/suggestionConstants";
import {
  AnnouncementsBanner,
  RecentNewsGrid,
  SqcdmpeBreakdownChart,
  UserAvatar,
  WorkTypeBreakdownCard,
  formatCurrency,
  getWorkTypeBadgeClass,
} from "./DashboardShared";

function getAgeBadgeClass(ageDays: number): string {
  if (ageDays >= 7) {
    return "bg-red-50 text-red-700 border border-red-200";
  }
  if (ageDays >= 3) {
    return "bg-amber-50 text-amber-700 border border-amber-200";
  }
  return "bg-slate-100 text-slate-700 border border-slate-200";
}

export default function ReviewerDashboard({
  userName,
  stats,
  analytics,
  announcements,
  recentNews,
  isNewsLoading,
}: DashboardRoleProps) {
  const dept = stats.departmentSummary ?? {
    pending: 0,
    approved: 0,
    rejected: 0,
    revision: 0,
    total: 0,
    approvedThisMonth: 0,
    totalThisMonth: 0,
    approvalRate: 0,
    totalCostImpact: 0,
    workTypeBreakdown: [],
  };
  const pendingQueue = stats.pendingQueue ?? [];
  const topContributors = analytics?.departmentTopContributors ?? [];

  return (
    <div className="space-y-6">
      <AnnouncementsBanner announcements={announcements} />

      {/* DEPARTMENT REVIEWER HEADER */}
      <div className="rounded-3xl bg-gradient-to-r from-slate-900 via-primary to-indigo-900 text-white p-6 sm:p-8 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-white/15 text-white">
              Reviewer Departemen
            </span>
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-emerald-400/20 text-emerald-200">
              {stats.departmentName || "Departemen Saya"}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-wide">
            Selamat Datang, {userName}
          </h1>
          <p className="text-sm text-indigo-100 max-w-2xl">
            Fokus pada evaluasi ide di departemen{" "}
            <span className="font-semibold text-white">
              {stats.departmentName || "Anda"}
            </span>
            . Selesaikan antrian pending terlama untuk menjaga kecepatan
            implementasi improvement.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            href="/dashboard/approvals"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-slate-900 text-sm font-bold hover:bg-indigo-50 transition-colors"
          >
            <ClipboardCheck className="w-4 h-4 text-primary" />
            Antrian Review ({dept.pending})
          </Link>
          <Link
            href="/dashboard/suggestions/create"
            className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white/15 text-white border border-white/20 text-sm font-semibold hover:bg-white/25 transition-colors"
          >
            <Plus className="w-4 h-4" /> Buat SS
          </Link>
        </div>
      </div>

      {/* 4 DEPARTMENT KPIS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 bg-amber-50 rounded-full flex items-center justify-center text-amber-600 mb-3">
              <Clock className="w-5 h-5" />
            </div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-1">
              Antrian Pending Dept
            </h3>
            <p className="text-3xl font-bold text-slate-900 font-display">
              {dept.pending}
            </p>
          </div>
          <p className="text-xs text-gray-500 mt-2">
            {dept.revision} dalam revisi pengaju
          </p>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 bg-emerald-50 rounded-full flex items-center justify-center text-emerald-600 mb-3">
              <CheckCircle className="w-5 h-5" />
            </div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-1">
              Disetujui Bulan Ini
            </h3>
            <p className="text-3xl font-bold text-slate-900 font-display">
              {dept.approvedThisMonth}
            </p>
          </div>
          <p className="text-xs text-gray-500 mt-2">
            Dari {dept.totalThisMonth} usulan masuk bulan ini
          </p>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 bg-blue-50 rounded-full flex items-center justify-center text-blue-600 mb-3">
              <TrendingUp className="w-5 h-5" />
            </div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-1">
              Approval Rate Dept
            </h3>
            <p className="text-3xl font-bold text-slate-900 font-display">
              {dept.approvalRate}%
            </p>
          </div>
          <p className="text-xs text-gray-500 mt-2">
            {dept.approved} disetujui dari {dept.total} non-draft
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
              Cost Saving Dept
            </h3>
            <p className="text-xl md:text-2xl font-bold text-white font-display truncate">
              {formatCurrency(dept.totalCostImpact)}
            </p>
          </div>
        </div>
      </div>

      {/* ACTION CENTER: ANTRIAN REVIEW TERLAMA */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="font-bold text-slate-800 font-display flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" /> Action
              Center: Antrian Review Terlama
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              5 usulan berstatus Pending terlama di departemen{" "}
              {stats.departmentName || "Anda"}.
            </p>
          </div>
          <Link
            href="/dashboard/approvals"
            className="text-xs font-bold text-primary hover:underline inline-flex items-center gap-1"
          >
            Kelola Semua Antrian <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {pendingQueue.length === 0 ? (
          <div className="rounded-xl bg-emerald-50/60 border border-emerald-100 p-6 text-center">
            <p className="text-sm font-bold text-emerald-800">
              Antrian review departemen Anda bersih!
            </p>
            <p className="text-xs text-emerald-600 mt-1">
              Tidak ada suggestion berstatus Pending yang menunggu penilaian.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {pendingQueue.map((item) => {
              const catMeta = item.category
                ? getCategoryMeta(item.category)
                : null;
              return (
                <div
                  key={item._id}
                  className="p-4 rounded-xl border border-gray-200 hover:border-primary/30 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${getAgeBadgeClass(item.ageDays)}`}
                      >
                        {item.ageDays === 0
                          ? "Masuk Hari Ini"
                          : `${item.ageDays} hari menunggu`}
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
                    <p className="text-xs text-gray-500">
                      Pengaju:{" "}
                      <span className="font-semibold text-slate-700">
                        {item.authorName}
                      </span>
                      {item.authorNik ? ` (${item.authorNik})` : ""} •{" "}
                      {new Date(
                        item.submittedAt || item.createdAt
                      ).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <Link
                      href={`/dashboard/suggestions/${item._id}`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary/90 transition-colors"
                    >
                      Review <ArrowRight className="w-3.5 h-3.5" />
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

      {/* DEPARTMENT ANALYTICS: TREND & SQCDMPE */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col">
          <h3 className="font-bold text-slate-800 font-display flex items-center gap-2 mb-1">
            <TrendingUp className="w-5 h-5 text-blue-500" /> Tren Departemen (6
            Bulan Terakhir)
          </h3>
          <p className="text-xs text-gray-500 mb-5">
            Perbandingan usulan masuk dan disetujui di{" "}
            {stats.departmentName || "departemen Anda"}
          </p>
          <div className="flex-1 min-h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={analytics?.trend ?? []}
                margin={{ top: 5, right: 16, bottom: 5, left: -18 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#f1f5f9"
                />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                />
                <RechartsTooltip
                  contentStyle={{
                    borderRadius: "12px",
                    border: "none",
                    boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Line
                  type="monotone"
                  dataKey="Usulan"
                  stroke="#3b82f6"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="Disetujui"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <SqcdmpeBreakdownChart
          categories={analytics?.categories ?? []}
          title="Kategori SQCDMPE Departemen"
          subtitle={`Distribusi ide ${stats.departmentName || "departemen"} termasuk kategori lama`}
        />
      </div>

      {/* WORKTYPE BREAKDOWN & TOP CONTRIBUTORS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <WorkTypeBreakdownCard
          workTypes={dept.workTypeBreakdown ?? analytics?.workTypes ?? []}
          title="Office vs Non-Office Departemen"
        />

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-slate-800 font-display flex items-center gap-2">
              <Users className="w-5 h-5 text-indigo-500" /> Top Contributors
              Departemen (Bulan Ini)
            </h3>
            <Link
              href="/dashboard/leaderboard"
              className="text-xs font-bold text-primary hover:underline"
            >
              Leaderboard →
            </Link>
          </div>
          {topContributors.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-8 text-xs text-gray-400">
              Belum ada kontributor terdaftar di departemen ini.
            </div>
          ) : (
            <div className="space-y-2.5">
              {topContributors.map((user) => (
                <div
                  key={user._id}
                  className="flex items-center justify-between p-3 rounded-xl bg-slate-50/70 border border-slate-100"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 text-center text-xs font-bold text-slate-500">
                      #{user.rank}
                    </span>
                    <UserAvatar
                      name={user.name}
                      profilePicture={user.profilePicture}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-800 truncate">
                        {user.name}
                      </p>
                      <p className="text-[11px] text-gray-500">
                        {user.approvedCount} approved • {user.totalSubmissions}{" "}
                        dikirim
                      </p>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-primary shrink-0">
                    {user.points} pts
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* PERSONAL SUMMARY CARD AT BOTTOM */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 text-yellow-400 flex items-center justify-center text-xl shrink-0">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-slate-900">
              Ringkasan Pribadi Saya
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Poin:{" "}
              <span className="font-bold text-slate-800">
                {stats.personalPoints} pts
              </span>{" "}
              • Peringkat Bulan Ini:{" "}
              <span className="font-bold text-slate-800">
                {stats.myRank ? `#${stats.myRank.rank}` : "-"}
              </span>{" "}
              • Kuota Bulan Ini:{" "}
              <span className="font-bold text-slate-800">
                {stats.quota.used}/{stats.quota.max}
              </span>
              {stats.myAttentionItems.length > 0 && (
                <>
                  {" "}
                  •{" "}
                  <span className="font-bold text-amber-600">
                    {stats.myAttentionItems.length} Draft/Revisi
                  </span>
                </>
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dashboard/suggestions"
            className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 transition-colors"
          >
            Ide Saya ({stats.myCounts.total})
          </Link>
          <Link
            href="/dashboard/leaderboard"
            className="px-4 py-2 rounded-xl bg-primary/10 text-primary text-xs font-bold hover:bg-primary/20 transition-colors"
          >
            Lihat Klasemen
          </Link>
        </div>
      </div>
    </div>
  );
}
