"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Download, Eye, MessageSquarePlus, Pencil, Search, X } from "lucide-react";
import Link from "next/link";
import {
  SQCDMPE_CATEGORIES,
  WORK_TYPES,
  getCategoryMeta,
  isLegacyCategory,
} from "@/lib/suggestionConstants";

const STATUS_OPTIONS = [
  { value: "All", label: "Semua Status" },
  { value: "Draft", label: "Draft" },
  { value: "Pending", label: "Pending" },
  { value: "Revision", label: "Revision" },
  { value: "Approved", label: "Approved" },
  { value: "Rejected", label: "Rejected" },
];

const PAGE_SIZE = 15;

type DepartmentOption = { _id: string; name: string };

type SuggestionListItem = {
  _id: string;
  title?: string;
  category?: string;
  workType?: string;
  status: string;
  pointsAwarded?: number;
  createdAt: string;
  author?: { name?: string; nik?: string } | null;
  department?: { _id?: string; name?: string } | string | null;
};

export default function AllSuggestionsPage() {
  const [suggestions, setSuggestions] = useState<SuggestionListItem[]>([]);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("All");
  const [workTypeFilter, setWorkTypeFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/api/suggestions").then((res) => (res.ok ? res.json() : [])),
      fetch("/api/departments").then((res) => (res.ok ? res.json() : [])),
    ])
      .then(([suggestionsData, departmentsData]) => {
        if (cancelled) return;
        setSuggestions(Array.isArray(suggestionsData) ? suggestionsData : []);
        setDepartments(Array.isArray(departmentsData) ? departmentsData : []);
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

  const filteredSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^#/, "");

    return suggestions.filter((suggestion) => {
      if (statusFilter !== "All" && suggestion.status !== statusFilter) {
        return false;
      }

      if (departmentFilter !== "All") {
        const deptId =
          typeof suggestion.department === "object"
            ? suggestion.department?._id ?? ""
            : suggestion.department ?? "";
        if (deptId !== departmentFilter) return false;
      }

      if (workTypeFilter !== "All") {
        if ((suggestion.workType || "") !== workTypeFilter) return false;
      }

      if (categoryFilter !== "All") {
        if (categoryFilter === "LEGACY") {
          if (!isLegacyCategory(suggestion.category)) return false;
        } else if (suggestion.category !== categoryFilter) {
          return false;
        }
      }

      if (q) {
        const idFull = String(suggestion._id ?? "").toLowerCase();
        const idShort = idFull.slice(-6);
        const title = String(suggestion.title ?? "").toLowerCase();
        const authorName = String(suggestion.author?.name ?? "").toLowerCase();
        const authorNik = String(suggestion.author?.nik ?? "").toLowerCase();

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
  }, [
    suggestions,
    searchQuery,
    departmentFilter,
    workTypeFilter,
    categoryFilter,
    statusFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredSuggestions.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedSuggestions = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredSuggestions.slice(start, start + PAGE_SIZE);
  }, [filteredSuggestions, safePage]);

  const hasActiveFilter =
    searchQuery.trim() !== "" ||
    departmentFilter !== "All" ||
    workTypeFilter !== "All" ||
    categoryFilter !== "All" ||
    statusFilter !== "All";

  const resetFilters = () => {
    setSearchQuery("");
    setDepartmentFilter("All");
    setWorkTypeFilter("All");
    setCategoryFilter("All");
    setStatusFilter("All");
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      {/* HEADER & ACTIONS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold font-display text-slate-800">
            All Suggestions
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            Daftar usulan perbaikan sesuai hak akses departemen dan akun Anda.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.open("/api/suggestions/export", "_blank")}
            className="flex items-center gap-2 bg-white border border-gray-200 text-sm font-medium rounded-xl px-4 py-2 text-slate-700 hover:bg-gray-50 transition-colors shadow-sm"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <Link
            href="/dashboard/suggestions/create"
            className="flex items-center gap-2 bg-primary text-white text-sm font-medium rounded-xl px-4 py-2 hover:bg-primary/90 transition-colors shadow-sm"
          >
            <MessageSquarePlus className="w-4 h-4" />
            Buat Suggestion
          </Link>
        </div>
      </div>

      {/* FILTER & SEARCH BAR */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="w-5 h-5 text-gray-400" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Cari ID, Judul ide, Nama pengaju, atau NIK..."
              className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <select
              aria-label="Filter Departemen"
              value={departmentFilter}
              onChange={(e) => {
                setDepartmentFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-gray-50 border border-gray-200 text-sm rounded-xl px-3 py-2.5 text-slate-700 focus:outline-none focus:border-primary"
            >
              <option value="All">Semua Departemen</option>
              {departments.map((dept) => (
                <option key={dept._id} value={dept._id}>
                  {dept.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter Area Kerja"
              value={workTypeFilter}
              onChange={(e) => {
                setWorkTypeFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-gray-50 border border-gray-200 text-sm rounded-xl px-3 py-2.5 text-slate-700 focus:outline-none focus:border-primary"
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
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-gray-50 border border-gray-200 text-sm rounded-xl px-3 py-2.5 text-slate-700 focus:outline-none focus:border-primary"
            >
              <option value="All">Semua Kategori</option>
              {SQCDMPE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
              <option value="LEGACY">Kategori Lama</option>
            </select>

            <select
              aria-label="Filter Status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-gray-50 border border-gray-200 text-sm rounded-xl px-3 py-2.5 text-slate-700 focus:outline-none focus:border-primary"
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hasActiveFilter && (
          <div className="flex items-center justify-between text-xs text-gray-500 pt-1">
            <span>
              Menampilkan <strong className="text-slate-700">{filteredSuggestions.length}</strong> dari{" "}
              {suggestions.length} usulan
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
                  ID & Judul
                </th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">
                  Proposer
                </th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">
                  Departemen & Area
                </th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">
                  Category
                </th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-sm text-gray-400">
                    Loading suggestions...
                  </td>
                </tr>
              ) : paginatedSuggestions.length > 0 ? (
                paginatedSuggestions.map((suggestion) => {
                  let statusBg = "bg-amber-50 text-amber-700 border-amber-200";
                  let statusDot = "bg-amber-500";
                  if (suggestion.status === "Approved") {
                    statusBg = "bg-green-50 text-green-700 border-green-200";
                    statusDot = "bg-green-500";
                  } else if (suggestion.status === "Rejected") {
                    statusBg = "bg-red-50 text-red-700 border-red-200";
                    statusDot = "bg-red-500";
                  } else if (suggestion.status === "Draft") {
                    statusBg = "bg-slate-100 text-slate-600 border-slate-200";
                    statusDot = "bg-slate-400";
                  } else if (suggestion.status === "Revision") {
                    statusBg = "bg-blue-50 text-blue-700 border-blue-200";
                    statusDot = "bg-blue-500";
                  }

                  const categoryMeta = getCategoryMeta(suggestion.category);
                  const workType = suggestion.workType;

                  return (
                    <tr
                      key={suggestion._id}
                      className="hover:bg-gray-50/50 transition-colors"
                    >
                      <td className="px-6 py-4 max-w-xs">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-500">
                            #{String(suggestion._id).slice(-6).toUpperCase()}
                          </span>
                          <span className="text-xs text-gray-400">
                            • {new Date(suggestion.createdAt).toLocaleDateString("id-ID")}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-slate-800 truncate mt-0.5">
                          {suggestion.title || "-"}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm font-medium text-slate-800">
                          {suggestion.author?.name || "-"}
                        </div>
                        <div className="text-xs text-gray-500">
                          NIK: {suggestion.author?.nik || "-"}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-gray-700 font-medium">
                          {typeof suggestion.department === "object"
                            ? suggestion.department?.name || "-"
                            : "-"}
                        </div>
                        <div className="mt-1">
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
                      <td className="px-6 py-4">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            title={categoryMeta.label}
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${categoryMeta.badgeClass}`}
                          >
                            {categoryMeta.shortLabel}
                          </span>
                          <span className="text-[11px] text-gray-500 font-medium">
                            +{suggestion.pointsAwarded || 0} pts
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${statusBg}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${statusDot}`}></span>
                          {suggestion.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {suggestion.status === "Draft" ? (
                          <Link
                            href={`/dashboard/suggestions/create?draftId=${suggestion._id}`}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-primary transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                            Lanjutkan
                          </Link>
                        ) : (
                          <Link
                            href={`/dashboard/suggestions/${suggestion._id}`}
                            className="p-2 text-gray-400 hover:text-primary transition-colors inline-block"
                            aria-label={`Lihat detail ${suggestion.title || suggestion._id}`}
                          >
                            <Eye className="w-4 h-4" />
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-sm text-gray-400">
                    Tidak ada suggestion yang sesuai dengan filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
        <div className="px-6 py-4 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="text-sm text-gray-500">
            Menampilkan {paginatedSuggestions.length} dari {filteredSuggestions.length} hasil
          </span>
          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage === 1}
                className="px-3 py-1 border border-gray-200 rounded-lg text-sm text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                Previous
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                <button
                  key={page}
                  type="button"
                  onClick={() => setCurrentPage(page)}
                  className={`px-3 py-1 border border-gray-200 rounded-lg text-sm transition-colors ${
                    page === safePage
                      ? "text-white bg-primary border-primary"
                      : "text-gray-600 hover:bg-gray-50"
                  }`}
                >
                  {page}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage === totalPages}
                className="px-3 py-1 border border-gray-200 rounded-lg text-sm text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
