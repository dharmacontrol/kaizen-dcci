"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Building2,
  FileText,
  Layers,
  Megaphone,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  ChartBucketItem,
  DashboardAnnouncement,
  DashboardNewsItem,
} from "@/lib/dashboardHelpers";
import { getCategoryMeta } from "@/lib/suggestionConstants";

export function formatCurrency(val: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(val || 0);
}

export function getStatusMeta(status: string): {
  label: string;
  badgeClass: string;
} {
  switch (status) {
    case "Approved":
      return {
        label: "Approved",
        badgeClass: "bg-emerald-50 text-emerald-700 border border-emerald-200",
      };
    case "Rejected":
      return {
        label: "Rejected",
        badgeClass: "bg-red-50 text-red-700 border border-red-200",
      };
    case "Revision":
      return {
        label: "Revision",
        badgeClass: "bg-amber-50 text-amber-700 border border-amber-200",
      };
    case "Draft":
      return {
        label: "Draft",
        badgeClass: "bg-slate-100 text-slate-700 border border-slate-200",
      };
    default:
      return {
        label: status || "Pending",
        badgeClass: "bg-blue-50 text-blue-700 border border-blue-200",
      };
  }
}

export function getWorkTypeBadgeClass(workType?: string | null): string {
  if (workType === "Office") {
    return "bg-sky-50 text-sky-700 border border-sky-200";
  }
  if (workType === "Non-Office") {
    return "bg-orange-50 text-orange-700 border border-orange-200";
  }
  return "bg-slate-100 text-slate-600 border border-slate-200";
}

export function getInitials(name: string): string {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function UserAvatar({
  name,
  profilePicture,
  sizeClass = "w-9 h-9 text-xs",
}: {
  name: string;
  profilePicture?: string | null;
  sizeClass?: string;
}) {
  return (
    <div
      className={`${sizeClass} rounded-full bg-slate-800 text-white flex items-center justify-center font-bold overflow-hidden shrink-0`}
    >
      {profilePicture ? (
        <img
          src={profilePicture}
          alt={name}
          className="object-cover w-full h-full"
        />
      ) : (
        getInitials(name)
      )}
    </div>
  );
}

export function AnnouncementsBanner({
  announcements,
}: {
  announcements: DashboardAnnouncement[];
}) {
  if (!announcements || announcements.length === 0) return null;

  return (
    <div className="space-y-3">
      {announcements.map((ann) => (
        <div
          key={ann._id}
          className={`p-4 rounded-xl flex items-start gap-3 border shadow-sm ${
            ann.type === "INFO"
              ? "bg-blue-50 border-blue-100 text-blue-800"
              : ann.type === "SUCCESS"
                ? "bg-emerald-50 border-emerald-100 text-emerald-800"
                : ann.type === "WARNING"
                  ? "bg-orange-50 border-orange-100 text-orange-800"
                  : "bg-red-50 border-red-100 text-red-800"
          }`}
        >
          <Megaphone
            className={`w-5 h-5 shrink-0 mt-0.5 ${
              ann.type === "INFO"
                ? "text-blue-600"
                : ann.type === "SUCCESS"
                  ? "text-emerald-600"
                  : ann.type === "WARNING"
                    ? "text-orange-600"
                    : "text-red-600"
            }`}
          />
          <div>
            <h4 className="font-bold text-sm">{ann.title}</h4>
            <p className="text-xs mt-1 opacity-90">{ann.message}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function RecentNewsGrid({
  recentNews,
  isNewsLoading,
}: {
  recentNews: DashboardNewsItem[];
  isNewsLoading?: boolean;
}) {
  if (isNewsLoading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        {[1, 2].map((i) => (
          <div
            key={i}
            className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex items-center gap-4 animate-pulse"
          >
            <div className="w-24 h-24 rounded-xl bg-gray-200 shrink-0" />
            <div className="flex-1 space-y-3">
              <div className="w-16 h-3 bg-gray-200 rounded-full" />
              <div className="w-full h-4 bg-gray-200 rounded-full" />
              <div className="w-3/4 h-4 bg-gray-200 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (!recentNews || recentNews.length === 0) return null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
      {recentNews.map((item) => (
        <div
          key={item._id}
          className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex items-center gap-4 hover:shadow-md transition-shadow"
        >
          {item.coverImage ? (
            <div className="relative w-24 h-24 rounded-xl overflow-hidden shrink-0 bg-gray-100">
              <Image
                src={item.coverImage}
                alt={item.title}
                fill
                className="object-cover"
              />
            </div>
          ) : (
            <div className="w-24 h-24 rounded-xl bg-blue-50 text-blue-300 flex items-center justify-center shrink-0">
              <FileText className="w-8 h-8" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-bold text-primary uppercase tracking-wider mb-1">
              {new Date(item.publishedAt || item.createdAt).toLocaleDateString(
                "id-ID",
                {
                  day: "numeric",
                  month: "short",
                }
              )}
            </p>
            <h3 className="text-sm font-bold text-slate-800 line-clamp-2 leading-tight mb-2">
              <Link
                href={`/dashboard/news/${item._id}`}
                className="hover:text-primary transition-colors"
              >
                {item.title}
              </Link>
            </h3>
            <p className="text-xs text-gray-500 line-clamp-1">
              {(item.content || "")
                .replace(/<[^>]*>?/gm, "")
                .replace(/&nbsp;/g, " ")}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

const CATEGORY_CHART_COLORS: Record<string, string> = {
  Safety: "#ef4444",
  Quality: "#3b82f6",
  Cost: "#10b981",
  Delivery: "#f59e0b",
  Morale: "#a855f7",
  Productivity: "#6366f1",
  Environment: "#14b8a6",
  "Kategori Lama": "#64748b",
};

export function SqcdmpeBreakdownChart({
  categories,
  title = "Distribusi Kategori SQCDMPE",
  subtitle = "Seluruh usulan non-draft termasuk kategori lama",
}: {
  categories: ChartBucketItem[];
  title?: string;
  subtitle?: string;
}) {
  const total = categories.reduce((acc, item) => acc + item.count, 0);

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="font-bold text-slate-800 font-display flex items-center gap-2">
            <Layers className="w-5 h-5 text-indigo-500" /> {title}
          </h3>
          <p className="text-xs text-gray-500 mt-1">{subtitle}</p>
        </div>
        <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full">
          {total} ide
        </span>
      </div>

      {categories.length === 0 ? (
        <div className="flex-1 min-h-[220px] flex items-center justify-center text-xs text-gray-400">
          Belum ada data kategori untuk ditampilkan.
        </div>
      ) : (
        <>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categories}
                margin={{ top: 8, right: 12, bottom: 8, left: -18 }}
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
                  interval={0}
                  angle={categories.length > 5 ? -20 : 0}
                  textAnchor={categories.length > 5 ? "end" : "middle"}
                  height={categories.length > 5 ? 46 : 28}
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
                <Bar dataKey="count" name="Usulan" radius={[6, 6, 0, 0]}>
                  {categories.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={CATEGORY_CHART_COLORS[entry.name] || "#64748b"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-gray-100">
            {categories.map((cat) => {
              const meta = getCategoryMeta(cat.name);
              return (
                <span
                  key={cat.name}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${meta.badgeClass}`}
                >
                  <span>{cat.name}</span>
                  <span className="font-bold">({cat.count})</span>
                </span>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

const WORKTYPE_STYLE: Record<string, { bar: string; badge: string }> = {
  Office: {
    bar: "bg-sky-500",
    badge: "bg-sky-50 text-sky-700 border-sky-200",
  },
  "Non-Office": {
    bar: "bg-orange-500",
    badge: "bg-orange-50 text-orange-700 border-orange-200",
  },
  "Belum Diisi": {
    bar: "bg-slate-400",
    badge: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

export function WorkTypeBreakdownCard({
  workTypes,
  title = "Area Kerja (Office vs Non-Office)",
}: {
  workTypes: ChartBucketItem[];
  title?: string;
}) {
  const total = workTypes.reduce((acc, item) => acc + item.count, 0);

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col">
      <div className="flex items-center justify-between gap-2 mb-4">
        <h3 className="font-bold text-slate-800 font-display flex items-center gap-2">
          <Building2 className="w-5 h-5 text-sky-500" /> {title}
        </h3>
        <span className="text-xs font-bold text-slate-500">{total} ide</span>
      </div>

      {workTypes.length === 0 ? (
        <div className="flex-1 flex items-center justify-center py-8 text-xs text-gray-400">
          Belum ada data area kerja.
        </div>
      ) : (
        <div className="space-y-4">
          {workTypes.map((item) => {
            const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
            const style = WORKTYPE_STYLE[item.name] || WORKTYPE_STYLE["Belum Diisi"];
            return (
              <div key={item.name} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full font-semibold border ${style.badge}`}
                  >
                    {item.name}
                  </span>
                  <span className="font-bold text-slate-700">
                    {item.count} ide ({pct}%)
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${style.bar}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
