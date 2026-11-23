"use client";

import React from "react";
import Link from "next/link";
import {
  Activity,
  Award,
  Building2,
  CheckCircle,
  Clock,
  DollarSign,
  FileText,
  TrendingUp,
  Trophy,
} from "lucide-react";
import {
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DashboardRoleProps } from "@/lib/dashboardHelpers";
import {
  AnnouncementsBanner,
  RecentNewsGrid,
  SqcdmpeBreakdownChart,
  UserAvatar,
  WorkTypeBreakdownCard,
  formatCurrency,
} from "./DashboardShared";

export default function AdminDashboard({
  userName,
  stats,
  analytics,
  announcements,
  recentNews,
  isNewsLoading,
}: DashboardRoleProps) {
  const company = stats.companySummary ?? {
    totalSuggestions: 0,
    thisMonthTotal: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    revision: 0,
    approvalRate: 0,
    totalCostImpact: 0,
    activeParticipants: 0,
    totalUsers: 0,
    participationRate: 0,
  };
  const departmentComparison = stats.departmentComparison ?? [];
  const topDepartments = analytics?.topDepartments ?? [];
  const topUsers = analytics?.topUsers ?? [];

  return (
    <div className="space-y-6">
      <AnnouncementsBanner announcements={announcements} />

      {/* EXECUTIVE COMMAND CENTER HERO */}
      <div className="rounded-3xl bg-gradient-to-r from-slate-900 via-primary to-slate-900 text-white p-6 sm:p-8 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-yellow-400/20 text-yellow-300">
              Executive Command Center
            </span>
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-white/10 text-indigo-100">
              Poin Saya: {stats.personalPoints} pts
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-wide">
            Selamat Datang, {userName}
          </h1>
          <p className="text-sm text-indigo-100 max-w-2xl">
            Pantau performa Suggestion System lintas departemen, backlog review,
            tingkat partisipasi karyawan, dan total dampak efisiensi biaya secara
            real-time.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            href="/dashboard/approvals"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-slate-900 text-sm font-bold hover:bg-indigo-50 transition-colors"
          >
            <Clock className="w-4 h-4 text-amber-500" />
            Antrian Global ({company.pending})
          </Link>
          <Link
            href="/dashboard/leaderboard"
            className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-white/15 text-white border border-white/20 text-sm font-semibold hover:bg-white/25 transition-colors"
          >
            <Trophy className="w-4 h-4 text-yellow-300" />
            Klasemen
          </Link>
        </div>
      </div>

      {/* 5 GLOBAL EXECUTIVE KPIS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 sm:gap-5">
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 bg-blue-50 rounded-full flex items-center justify-center text-blue-600 mb-3">
              <FileText className="w-5 h-5" />
            </div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-1">
              Total Usulan
            </h3>
            <p className="text-3xl font-bold text-slate-900 font-display">
              {company.totalSuggestions}
            </p>
          </div>
          <p className="text-xs text-blue-600 font-semibold mt-2">
            +{company.thisMonthTotal} bulan ini
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 bg-amber-50 rounded-full flex items-center justify-center text-amber-600 mb-3">
              <Clock className="w-5 h-5" />
            </div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-1">
              Menunggu Review
            </h3>
            <p className="text-3xl font-bold text-slate-900 font-display">
              {company.pending}
            </p>
          </div>
          <p className="text-xs text-gray-500 mt-2">
            {company.revision} perlu revisi
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 bg-indigo-50 rounded-full flex items-center justify-center text-indigo-600 mb-3">
              <CheckCircle className="w-5 h-5" />
            </div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-1">
              Approval Rate
            </h3>
            <p className="text-3xl font-bold text-slate-900 font-display">
              {company.approvalRate}%
            </p>
          </div>
          <p className="text-xs text-gray-500 mt-2">
            {company.approved} disetujui • {company.rejected} ditolak
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex flex-col justify-between">
          <div>
            <div className="w-10 h-10 bg-purple-50 rounded-full flex items-center justify-center text-purple-600 mb-3">
              <Activity className="w-5 h-5" />
            </div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-1">
              Partisipasi Aktif
            </h3>
            <p className="text-3xl font-bold text-slate-900 font-display">
              {company.participationRate}%
            </p>
          </div>
          <p className="text-xs text-gray-500 mt-2">
            {company.activeParticipants} / {company.totalUsers} karyawan
          </p>
        </div>

        <div className="bg-emerald-600 rounded-2xl p-5 shadow-sm relative overflow-hidden flex flex-col justify-center">
          <div className="absolute -bottom-4 -right-4 p-4 opacity-10">
            <DollarSign className="w-28 h-28 text-white" />
          </div>
          <div className="relative z-10">
            <div className="w-10 h-10 bg-white/20 rounded-full flex items-center justify-center mb-3 text-white">
              <DollarSign className="w-5 h-5" />
            </div>
            <h3 className="text-white/90 text-xs font-bold uppercase tracking-wider mb-1">
              Total Cost Saving
            </h3>
            <p className="text-lg xl:text-xl font-bold text-white font-display truncate">
              {formatCurrency(company.totalCostImpact)}
            </p>
          </div>
        </div>
      </div>

      <RecentNewsGrid
        recentNews={recentNews}
        isNewsLoading={isNewsLoading}
      />

      {/* 6-MONTH SUBMITTED VS APPROVED TREND & STATUS DONUT */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 lg:col-span-2 flex flex-col">
          <h3 className="font-bold text-slate-800 font-display flex items-center gap-2 mb-1">
            <TrendingUp className="w-5 h-5 text-blue-500" /> Tren Usulan:
            Submitted vs Approved (6 Bulan)
          </h3>
          <p className="text-xs text-gray-500 mb-5">
            Perbandingan total usulan non-draft yang masuk dan yang disetujui
            per bulan
          </p>
          <div className="flex-1 min-h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={analytics?.trend ?? []}
                margin={{ top: 5, right: 20, bottom: 5, left: -18 }}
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
                  tick={{ fontSize: 12, fill: "#64748b" }}
                  dy={8}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: "#64748b" }}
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
                  name="Submitted"
                  stroke="#3b82f6"
                  strokeWidth={3}
                  dot={{ r: 4, fill: "#3b82f6", strokeWidth: 2, stroke: "#fff" }}
                  activeDot={{ r: 6 }}
                />
                <Line
                  type="monotone"
                  dataKey="Disetujui"
                  name="Approved"
                  stroke="#10b981"
                  strokeWidth={3}
                  dot={{ r: 4, fill: "#10b981", strokeWidth: 2, stroke: "#fff" }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col">
          <h3 className="font-bold text-slate-800 font-display flex items-center gap-2 mb-1">
            <CheckCircle className="w-5 h-5 text-emerald-500" /> Status Usulan
          </h3>
          <p className="text-xs text-gray-500 mb-4">
            Total non-draft: {analytics?.overview.totalSuggestions ?? company.totalSuggestions} ide
          </p>

          <div className="flex-1 flex flex-col justify-center items-center">
            <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics?.status ?? []}
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={78}
                    paddingAngle={4}
                    dataKey="value"
                    stroke="none"
                  >
                    {(analytics?.status ?? []).map((entry, idx) => (
                      <Cell key={`cell-${idx}`} fill={entry.fill} />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    contentStyle={{
                      borderRadius: "12px",
                      border: "none",
                      boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="w-full grid grid-cols-2 gap-3 mt-4">
              {(analytics?.status ?? []).map((s, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <div
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: s.fill }}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-slate-600 truncate">
                      {s.name}
                    </p>
                    <p className="text-sm font-bold text-slate-900">{s.value}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* OFFICE VS NON-OFFICE & SQCDMPE DISTRIBUTION */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <WorkTypeBreakdownCard
          workTypes={stats.workTypeBreakdown ?? analytics?.workTypes ?? []}
          title="Office vs Non-Office"
        />
        <div className="lg:col-span-2">
          <SqcdmpeBreakdownChart
            categories={analytics?.categories ?? []}
            title="Distribusi SQCDMPE Perusahaan"
            subtitle="Seluruh ide non-draft perusahaan (kategori historis digabung ke Kategori Lama)"
          />
        </div>
      </div>

      {/* DEPARTMENT COMPARISON & BACKLOG TABLE */}
      <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
          <div>
            <h3 className="font-bold text-slate-800 font-display flex items-center gap-2">
              <Building2 className="w-5 h-5 text-primary" /> Perbandingan &
              Backlog Departemen
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Ringkasan total usulan, antrian pending, approval, dan cost saving
              tiap departemen
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-200 text-[11px] font-bold uppercase tracking-wider text-gray-500">
                <th className="py-3 pr-4">Departemen</th>
                <th className="py-3 px-3 text-right">Anggota</th>
                <th className="py-3 px-3 text-right">Total SS</th>
                <th className="py-3 px-3 text-right">Pending</th>
                <th className="py-3 px-3 text-right">Approved</th>
                <th className="py-3 px-3 text-right">Rev / Rej</th>
                <th className="py-3 pl-3 text-right">Cost Saving</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {departmentComparison.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-8 text-center text-xs text-gray-400"
                  >
                    Belum ada data departemen.
                  </td>
                </tr>
              ) : (
                departmentComparison.map((dept) => (
                  <tr
                    key={dept._id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-3.5 pr-4 font-bold text-slate-800">
                      {dept.name}
                    </td>
                    <td className="py-3.5 px-3 text-right text-gray-600">
                      {dept.totalMembers}
                    </td>
                    <td className="py-3.5 px-3 text-right font-bold text-slate-900">
                      {dept.total}
                    </td>
                    <td className="py-3.5 px-3 text-right">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          dept.pending > 0
                            ? "bg-amber-50 text-amber-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {dept.pending}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-right font-semibold text-emerald-600">
                      {dept.approved}
                    </td>
                    <td className="py-3.5 px-3 text-right text-xs text-gray-500">
                      {dept.revision} / {dept.rejected}
                    </td>
                    <td className="py-3.5 pl-3 text-right font-bold text-slate-800 whitespace-nowrap">
                      {formatCurrency(dept.costImpact)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* TOP DEPARTMENTS & TOP INNOVATORS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-slate-800 font-display flex items-center gap-2">
              <Trophy className="w-5 h-5 text-yellow-500" /> Top Departments
              (Bulan Ini)
            </h3>
            <Link
              href="/dashboard/leaderboard"
              className="text-xs font-bold text-primary hover:underline"
            >
              Semua →
            </Link>
          </div>
          {topDepartments.length === 0 ? (
            <div className="py-8 text-center text-xs text-gray-400">
              Belum ada data klasemen departemen.
            </div>
          ) : (
            <div className="space-y-2.5">
              {topDepartments.map((dept) => (
                <div
                  key={dept._id}
                  className="flex items-center justify-between p-3 rounded-xl bg-slate-50/70 border border-slate-100"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 text-center text-xs font-bold text-slate-500">
                      #{dept.rank}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-800 truncate">
                        {dept.name}
                      </p>
                      <p className="text-[11px] text-gray-500">
                        {dept.approvedCount} approved • Partisipasi{" "}
                        {dept.participationRate}%
                      </p>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-primary shrink-0">
                    {dept.totalPoints} pts
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-slate-800 font-display flex items-center gap-2">
              <Award className="w-5 h-5 text-indigo-500" /> Top Innovators
              (Bulan Ini)
            </h3>
            <Link
              href="/dashboard/leaderboard"
              className="text-xs font-bold text-primary hover:underline"
            >
              Semua →
            </Link>
          </div>
          {topUsers.length === 0 ? (
            <div className="py-8 text-center text-xs text-gray-400">
              Belum ada data klasemen innovator.
            </div>
          ) : (
            <div className="space-y-2.5">
              {topUsers.map((user) => (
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
                      <p className="text-[11px] text-gray-500 truncate">
                        {user.departmentName || "-"} • {user.approvedCount}{" "}
                        approved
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
    </div>
  );
}
