"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle, ChevronRight, Search, X } from "lucide-react";
import {
  SQCDMPE_CATEGORIES,
  WORK_TYPES,
  getCategoryMeta,
  isLegacyCategory,
} from "@/lib/suggestionConstants";

type ApprovalListItem = {
  _id: string;
  title?: string;
  problem?: string;
  category?: string;
  workType?: string;
  status: string;
  createdAt: string;
  author?: { name?: string; nik?: string } | null;
  department?: { _id?: string; name?: string } | null;
  costEffective?: { nominal?: number };
};

export default function ApprovalsPage() {
  const router = useRouter();
  const [approvals, setApprovals] = useState<ApprovalListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [workTypeFilter, setWorkTypeFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/suggestions")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (cancelled) return;
        if (Array.isArray(data)) {
          setApprovals(
            data.filter((s: ApprovalListItem) => s.status === "Pending")
          );
        }
      })
      .catch((err) => {
        console.error(err);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredApprovals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^#/, "");

    return approvals.filter((item) => {
      if (workTypeFilter !== "All") {
        if ((item.workType || "") !== workTypeFilter) return false;
      }

      if (categoryFilter !== "All") {
        if (categoryFilter === "LEGACY") {
          if (!isLegacyCategory(item.category)) return false;
        } else if (item.category !== categoryFilter) {
          return false;
        }
      }

      if (q) {
        const idFull = String(item._id ?? "").toLowerCase();
        const idShort = idFull.slice(-8);
        const title = String(item.title ?? "").toLowerCase();
        const authorName = String(item.author?.name ?? "").toLowerCase();
        const authorNik = String(item.author?.nik ?? "").toLowerCase();

        const matched =
          idFull.includes(q) ||
          idShort.includes(q) ||
          title.includes(q) ||
          authorName.includes(q) ||
          authorNik.includes(q);
        if (!matched) return false;
      }

      return true;
    });
  }, [approvals, searchQuery, workTypeFilter, categoryFilter]);

  const hasActiveFilter =
    searchQuery.trim() !== "" ||
    workTypeFilter !== "All" ||
    categoryFilter !== "All";

  const resetFilters = () => {
    setSearchQuery("");
    setWorkTypeFilter("All");
    setCategoryFilter("All");
  };

  return (
    <div className="space-y-6">
      {/* HEADER & ACTIONS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold font-display text-slate-800">
            Pending Approvals
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            Klik usulan untuk membuka detail lengkap — setujui, minta revisi, atau tolak dari halaman detail.
          </p>
        </div>
      </div>

      {/* FILTER & SEARCH BAR */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="w-5 h-5 text-gray-400" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari ID, Judul ide, Nama pengaju, atau NIK..."
              className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
            />
          </div>
          <div className="flex flex-wrap sm:flex-nowrap gap-3">
            <select
              aria-label="Filter Area Kerja"
              value={workTypeFilter}
              onChange={(e) => setWorkTypeFilter(e.target.value)}
              className="bg-gray-50 border border-gray-200 text-sm rounded-xl px-4 py-2.5 text-slate-700 focus:outline-none focus:border-primary w-full sm:w-auto"
            >
              <option value="All">Semua Area</option>
              {WORK_TYPES.map((wt) => (
                <option key={wt} value={wt}>
                  {wt}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter Kategori"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-gray-50 border border-gray-200 text-sm rounded-xl px-4 py-2.5 text-slate-700 focus:outline-none focus:border-primary w-full sm:w-auto"
            >
              <option value="All">Semua Kategori</option>
              {SQCDMPE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
              <option value="LEGACY">Kategori Lama</option>
            </select>
          </div>
        </div>

        {hasActiveFilter && (
          <div className="flex items-center justify-between text-xs text-gray-500 pt-1">
            <span>
              Menampilkan <strong className="text-slate-700">{filteredApprovals.length}</strong> dari{" "}
              {approvals.length} persetujuan menunggu
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              <X className="w-3.5 h-3.5" />
              Reset Filter
            </button>
          </div>
        )}
      </div>

      {/* DATA TABLE */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50/50 border-b border-gray-100">
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">
                  Suggestion Details
                </th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">
                  Category & Area
                </th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider hidden md:table-cell">
                  Idea Snippet
                </th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider text-right">
                  Detail
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {isLoading ? (
                <tr>
                  <td colSpan={4} className="px-6 py-10 text-center text-sm text-gray-400">
                    Loading approvals...
                  </td>
                </tr>
              ) : filteredApprovals.length > 0 ? (
                filteredApprovals.map((item) => {
                  const categoryMeta = getCategoryMeta(item.category);
                  const workType = item.workType;

                  return (
                    <tr
                      key={item._id}
                      onClick={() => router.push(`/dashboard/suggestions/${item._id}`)}
                      className="hover:bg-gray-50/50 transition-colors cursor-pointer"
                    >
                      <td className="px-6 py-4">
                        <div className="text-sm font-bold text-slate-800">
                          {String(item._id).slice(-8).toUpperCase()}
                        </div>
                        <div className="text-sm font-medium text-primary mt-1">
                          {item.author?.name || "Unknown"}
                        </div>
                        <div className="text-xs text-gray-500 mt-0.5">
                          NIK: {item.author?.nik || "-"} •{" "}
                          {item.department?.name || "-"} •{" "}
                          {new Date(item.createdAt).toLocaleDateString("id-ID", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-col items-start gap-1.5">
                          <span
                            title={categoryMeta.label}
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${categoryMeta.badgeClass}`}
                          >
                            {categoryMeta.shortLabel}
                          </span>
                          {workType ? (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                                workType === "Office"
                                  ? "bg-sky-50 text-sky-700 border-sky-200"
                                  : "bg-orange-50 text-orange-700 border-orange-200"
                              }`}
                            >
                              {workType}
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-gray-100 text-gray-500 border border-gray-200">
                              Belum Diisi
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 hidden md:table-cell max-w-xs">
                        <p className="text-sm text-gray-800 font-bold truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-gray-500 truncate mt-1">
                          {item.problem}
                        </p>
                        {typeof item.costEffective?.nominal === "number" &&
                          item.costEffective.nominal > 0 && (
                          <div className="mt-2 inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-green-50 text-green-700 border border-green-100">
                            Hemat: Rp {item.costEffective.nominal.toLocaleString("id-ID")}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end">
                          <span className="flex items-center gap-1 text-xs font-bold text-gray-400">
                            Lihat detail
                            <ChevronRight className="w-4 h-4" />
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : approvals.length > 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-10 text-center text-sm text-gray-400">
                    Tidak ada usulan yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                <tr>
                  <td colSpan={4}>
                    <div className="p-12 flex flex-col items-center justify-center text-center">
                      <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mb-4">
                        <CheckCircle className="w-8 h-8 text-green-500" />
                      </div>
                      <h3 className="text-lg font-bold text-slate-800 font-display">
                        All Caught Up!
                      </h3>
                      <p className="text-sm text-gray-500 mt-2 max-w-sm">
                        You have no pending suggestions waiting for your approval at this time.
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
