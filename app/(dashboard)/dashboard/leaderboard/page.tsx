"use client";

import React, { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useSession } from "next-auth/react";
import {
  Award,
  Building2,
  ChevronLeft,
  ChevronRight,
  Crown,
  Filter,
  Medal,
  RotateCcw,
  Search,
  Star,
  Trophy,
  Users,
} from "lucide-react";
import {
  SQCDMPE_CATEGORIES,
  WORK_TYPES,
  getCategoryMeta,
} from "@/lib/suggestionConstants";
import type { LeaderboardPeriodType } from "@/lib/leaderboardHelpers";

const PAGE_SIZE = 15;

interface DepartmentOption {
  _id: string;
  name: string;
}

interface UserLeaderboardEntry {
  _id: string;
  name: string;
  nik: string;
  profilePicture?: string | null;
  department: { _id: string; name: string } | null;
  points: number;
  approvedCount: number;
  totalSubmissions: number;
  avgScore: number;
  totalCostImpact: number;
  rank: number;
  rankDelta: number | null;
}

interface MyRankSummary {
  rank: number;
  points: number;
  rankDelta: number | null;
  pointsToNext: number | null;
}

interface DepartmentLeaderboardEntry {
  _id: string;
  name: string;
  totalPoints: number;
  approvedCount: number;
  totalSubmissions: number;
  totalCostImpact: number;
  activeContributors: number;
  totalMembers: number;
  participationRate: number;
  topCategory: string | null;
  rank: number;
  rankDelta: number | null;
}

function formatIDR(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

function getInitials(name: string): string {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function AvatarCircle({
  name,
  profilePicture,
  sizeClass = "w-10 h-10 text-sm",
  bgClass = "bg-slate-800 text-white",
}: {
  name: string;
  profilePicture?: string | null;
  sizeClass?: string;
  bgClass?: string;
}) {
  return (
    <div
      className={`${sizeClass} ${bgClass} rounded-full flex items-center justify-center font-bold overflow-hidden shrink-0`}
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

function RankDeltaBadge({
  rankDelta,
  points,
  isAllTime,
}: {
  rankDelta: number | null;
  points: number;
  isAllTime: boolean;
}) {
  if (isAllTime) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500">
        —
      </span>
    );
  }

  if (rankDelta === null) {
    if (points > 0) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
          Baru
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500">
        —
      </span>
    );
  }

  if (rankDelta > 0) {
    return (
      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
        ▲ {rankDelta}
      </span>
    );
  }

  if (rankDelta < 0) {
    return (
      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
        ▼ {Math.abs(rankDelta)}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500">
      —
    </span>
  );
}

export default function LeaderboardPage() {
  const { data: session } = useSession();

  const currentYear = new Date().getFullYear();
  const currentMonth = String(new Date().getMonth() + 1).padStart(2, "0");
  const currentQuarter = Math.floor(new Date().getMonth() / 3) + 1;

  const [activeTab, setActiveTab] = useState<"users" | "departments">("users");
  const [periodType, setPeriodType] = useState<LeaderboardPeriodType>("month");
  const [monthValue, setMonthValue] = useState(`${currentYear}-${currentMonth}`);
  const [quarterYear, setQuarterYear] = useState(String(currentYear));
  const [quarterNum, setQuarterNum] = useState(String(currentQuarter));
  const [yearValue, setYearValue] = useState(String(currentYear));

  const [workTypeFilter, setWorkTypeFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [departmentsList, setDepartmentsList] = useState<DepartmentOption[]>(
    []
  );
  const [periodLabel, setPeriodLabel] = useState("");
  const [userEntries, setUserEntries] = useState<UserLeaderboardEntry[]>([]);
  const [myRank, setMyRank] = useState<MyRankSummary | null>(null);
  const [deptEntries, setDeptEntries] = useState<DepartmentLeaderboardEntry[]>(
    []
  );
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);

  const yearOptions = useMemo(() => {
    const years: string[] = [];
    for (let y = currentYear + 1; y >= currentYear - 4; y--) {
      years.push(String(y));
    }
    return years;
  }, [currentYear]);

  const activePeriodValue = useMemo(() => {
    if (periodType === "month") return monthValue;
    if (periodType === "quarter") return `${quarterYear}-Q${quarterNum}`;
    if (periodType === "year") return yearValue;
    return "";
  }, [periodType, monthValue, quarterYear, quarterNum, yearValue]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/departments")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (!cancelled && Array.isArray(data)) {
          setDepartmentsList(data);
        }
      })
      .catch((err) => console.error("Failed to fetch departments:", err));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    const commonParams = new URLSearchParams({
      periodType,
      workType: workTypeFilter,
      category: categoryFilter,
    });
    if (activePeriodValue) {
      commonParams.set("periodValue", activePeriodValue);
    }

    const userParams = new URLSearchParams(commonParams);
    userParams.set("department", departmentFilter);
    if (debouncedSearch) {
      userParams.set("search", debouncedSearch);
    }

    Promise.all([
      fetch(`/api/leaderboard/users?${userParams.toString()}`).then((res) =>
        res.ok ? res.json() : null
      ),
      fetch(`/api/leaderboard?${commonParams.toString()}`).then((res) =>
        res.ok ? res.json() : null
      ),
    ])
      .then(([usersData, deptData]) => {
        if (cancelled) return;
        if (usersData && Array.isArray(usersData.entries)) {
          setUserEntries(usersData.entries);
          setMyRank(usersData.myRank ?? null);
          setPeriodLabel(usersData.periodLabel || "");
        } else {
          setUserEntries([]);
          setMyRank(null);
        }

        if (deptData && Array.isArray(deptData.entries)) {
          setDeptEntries(deptData.entries);
          if (!usersData?.periodLabel && deptData.periodLabel) {
            setPeriodLabel(deptData.periodLabel);
          }
        } else {
          setDeptEntries([]);
        }
      })
      .catch((err) => {
        console.error("Failed to load leaderboard:", err);
        if (!cancelled) {
          setUserEntries([]);
          setMyRank(null);
          setDeptEntries([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    periodType,
    activePeriodValue,
    workTypeFilter,
    categoryFilter,
    departmentFilter,
    debouncedSearch,
  ]);

  const filteredDepartments = useMemo(() => {
    const q = debouncedSearch.toLowerCase();
    if (!q) return deptEntries;
    return deptEntries.filter((d) => d.name.toLowerCase().includes(q));
  }, [deptEntries, debouncedSearch]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    activeTab,
    periodType,
    activePeriodValue,
    workTypeFilter,
    categoryFilter,
    departmentFilter,
    debouncedSearch,
  ]);

  const activeEntriesCount =
    activeTab === "users" ? userEntries.length : filteredDepartments.length;
  const totalPages = Math.max(1, Math.ceil(activeEntriesCount / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedUsers = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return userEntries.slice(start, start + PAGE_SIZE);
  }, [userEntries, safePage]);

  const paginatedDepartments = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredDepartments.slice(start, start + PAGE_SIZE);
  }, [filteredDepartments, safePage]);

  const podiumItems = useMemo(() => {
    if (debouncedSearch) return [];
    if (activeTab === "users") {
      return userEntries.slice(0, 3).map((u) => ({
        id: u._id,
        name: u.name,
        subtitle: u.department?.name || "Tanpa Departemen",
        points: u.points,
        approvedCount: u.approvedCount,
        rank: u.rank,
        rankDelta: u.rankDelta,
        profilePicture: u.profilePicture,
      }));
    }
    return deptEntries.slice(0, 3).map((d) => ({
      id: d._id,
      name: d.name,
      subtitle: `${d.participationRate}% partisipasi (${d.activeContributors}/${d.totalMembers})`,
      points: d.totalPoints,
      approvedCount: d.approvedCount,
      rank: d.rank,
      rankDelta: d.rankDelta,
      profilePicture: null,
    }));
  }, [activeTab, userEntries, deptEntries, debouncedSearch]);

  const hasCustomFilters =
    periodType !== "month" ||
    monthValue !== `${currentYear}-${currentMonth}` ||
    workTypeFilter !== "all" ||
    categoryFilter !== "all" ||
    departmentFilter !== "all" ||
    searchInput.trim() !== "";

  const resetAllFilters = () => {
    setPeriodType("month");
    setMonthValue(`${currentYear}-${currentMonth}`);
    setQuarterYear(String(currentYear));
    setQuarterNum(String(currentQuarter));
    setYearValue(String(currentYear));
    setWorkTypeFilter("all");
    setCategoryFilter("all");
    setDepartmentFilter("all");
    setSearchInput("");
    setDebouncedSearch("");
    setCurrentPage(1);
  };

  const currentUserId = (session?.user as { id?: string } | undefined)?.id;
  const isAllTime = periodType === "all";

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      {/* HEADER SECTION */}
      <div className="relative overflow-hidden bg-gradient-to-br from-slate-900 to-slate-800 rounded-3xl shadow-lg p-7 md:p-10 border border-slate-700">
        <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
          <div className="absolute -top-32 -right-32 w-96 h-96 bg-amber-500/20 rounded-full blur-3xl"></div>
          <div className="absolute -bottom-32 -left-32 w-96 h-96 bg-blue-500/20 rounded-full blur-3xl"></div>
        </div>

        <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex-1 text-center md:text-left">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-800/90 text-amber-400 font-bold text-xs mb-4 border border-slate-700 shadow-sm">
              <Trophy className="w-4 h-4" />
              Reward System • {periodLabel || "Periode Aktif"}
            </div>
            <h1 className="text-3xl md:text-4xl font-extrabold text-white font-display tracking-tight mb-3">
              Klasemen Inovator & Departemen
            </h1>
            <p className="text-slate-300 text-sm md:text-base max-w-xl mx-auto md:mx-0">
              Pantau perolehan poin, tren peringkat, dan kontribusi ide
              perbaikan lintas periode, area kerja, dan kategori SQCDMPE.
            </p>
          </div>
          <div className="flex-shrink-0 w-44 md:w-60 hidden sm:block">
            <Image
              src="/assets/undraw/undraw_product-hunt_ip7p.svg"
              alt="Klasemen Illustration"
              width={260}
              height={180}
              className="w-full h-auto drop-shadow-2xl"
              priority
            />
          </div>
        </div>
      </div>

      {/* TAB SWITCHER & MULTI-DIMENSIONAL FILTER BAR */}
      <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Tabs */}
          <div className="inline-flex bg-gray-100 p-1 rounded-xl self-start">
            <button
              type="button"
              onClick={() => setActiveTab("users")}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${
                activeTab === "users"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-gray-500 hover:text-slate-800"
              }`}
            >
              <Users className="w-4 h-4" /> Top Innovators
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("departments")}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all ${
                activeTab === "departments"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-gray-500 hover:text-slate-800"
              }`}
            >
              <Building2 className="w-4 h-4" /> Top Departments
            </button>
          </div>

          {/* Period Type Segmented Control + Dynamic Picker */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex bg-slate-100 p-1 rounded-xl">
              {(
                [
                  { id: "month", label: "Bulanan" },
                  { id: "quarter", label: "Kuartalan" },
                  { id: "year", label: "Tahunan" },
                  { id: "all", label: "All-Time" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeriodType(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    periodType === opt.id
                      ? "bg-primary text-white shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {periodType === "month" && (
              <input
                type="month"
                aria-label="Pilih Bulan"
                value={monthValue}
                onChange={(e) => setMonthValue(e.target.value)}
                className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-primary"
              />
            )}

            {periodType === "quarter" && (
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Pilih Kuartal"
                  value={quarterNum}
                  onChange={(e) => setQuarterNum(e.target.value)}
                  className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-primary"
                >
                  <option value="1">Q1 (Jan-Mar)</option>
                  <option value="2">Q2 (Apr-Jun)</option>
                  <option value="3">Q3 (Jul-Sep)</option>
                  <option value="4">Q4 (Okt-Des)</option>
                </select>
                <select
                  aria-label="Pilih Tahun Kuartal"
                  value={quarterYear}
                  onChange={(e) => setQuarterYear(e.target.value)}
                  className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-primary"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {periodType === "year" && (
              <select
                aria-label="Pilih Tahun"
                value={yearValue}
                onChange={(e) => setYearValue(e.target.value)}
                className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:border-primary"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Dimension Filters + Search */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 border-t border-gray-100">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={
                activeTab === "users"
                  ? "Cari nama inovator atau NIK..."
                  : "Cari nama departemen..."
              }
              className="w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:border-primary"
            />
          </div>

          <select
            aria-label="Filter Area Kerja"
            value={workTypeFilter}
            onChange={(e) => setWorkTypeFilter(e.target.value)}
            className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-slate-700 font-medium focus:outline-none focus:border-primary"
          >
            <option value="all">Semua Area</option>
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
            className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-slate-700 font-medium focus:outline-none focus:border-primary"
          >
            <option value="all">Semua Kategori</option>
            {SQCDMPE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
            <option value="legacy">Kategori Lama</option>
          </select>

          {activeTab === "users" ? (
            <select
              aria-label="Filter Departemen"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-slate-700 font-medium focus:outline-none focus:border-primary"
            >
              <option value="all">Semua Departemen</option>
              {departmentsList.map((dept) => (
                <option key={dept._id} value={dept._id}>
                  {dept.name}
                </option>
              ))}
            </select>
          ) : (
            <div className="flex items-center gap-2 px-3 py-2.5 bg-gray-50/60 border border-dashed border-gray-200 rounded-xl text-xs text-gray-500">
              <Filter className="w-3.5 h-3.5 shrink-0" />
              Menampilkan semua departemen
            </div>
          )}
        </div>

        {hasCustomFilters && (
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span>
              Periode aktif:{" "}
              <strong className="text-slate-700">
                {periodLabel || activePeriodValue || "All-Time"}
              </strong>
            </span>
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Filter
            </button>
          </div>
        )}
      </div>

      {/* MY RANK BANNER CARD (Innovators Tab) */}
      {activeTab === "users" && myRank && (
        <div className="bg-gradient-to-r from-indigo-950 via-slate-900 to-indigo-900 text-white rounded-2xl p-5 md:p-6 shadow-md border border-indigo-800/60">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
                <Crown className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-indigo-200">
                  Peringkat Saya ({periodLabel})
                </p>
                <div className="flex flex-wrap items-center gap-3 mt-1">
                  <span className="text-2xl md:text-3xl font-black font-display text-white">
                    #{myRank.rank}
                  </span>
                  <RankDeltaBadge
                    rankDelta={myRank.rankDelta}
                    points={myRank.points}
                    isAllTime={isAllTime}
                  />
                  {departmentFilter !== "all" && (
                    <span className="text-xs text-indigo-200">
                      (dalam departemen terpilih)
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 md:gap-8">
              <div>
                <p className="text-xs text-indigo-200 font-medium">
                  Total Poin Saya
                </p>
                <p className="text-xl font-black text-amber-300">
                  {myRank.points.toLocaleString("id-ID")} pts
                </p>
              </div>
              <div className="h-8 w-px bg-indigo-700/70 hidden sm:block"></div>
              <div>
                <p className="text-xs text-indigo-200 font-medium">
                  Target Peringkat Atas
                </p>
                <p className="text-sm font-bold text-white mt-0.5">
                  {myRank.pointsToNext === null
                    ? "Posisi Puncak (#1)!"
                    : `${myRank.pointsToNext.toLocaleString("id-ID")} poin lagi ke #${myRank.rank - 1}`}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MAIN CONTENT */}
      {loading ? (
        <div className="bg-white rounded-3xl p-16 text-center text-gray-500 font-semibold border border-gray-100 shadow-sm">
          Memuat data klasemen...
        </div>
      ) : activeEntriesCount === 0 ? (
        <div className="bg-white rounded-3xl p-16 text-center text-gray-500 border border-gray-100 shadow-sm space-y-2">
          <Trophy className="w-10 h-10 text-gray-300 mx-auto" />
          <p className="font-bold text-slate-700">
            Tidak ada data klasemen yang sesuai filter.
          </p>
          <p className="text-xs text-gray-400">
            Coba ubah kata kunci pencarian atau reset filter periode/kategori.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {/* TOP 3 PODIUM */}
          {podiumItems.length > 0 && (
            <div className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-gray-100 pt-12">
              <div className="flex flex-col md:flex-row items-end justify-center gap-4 md:gap-8 max-w-3xl mx-auto">
                {/* Rank 2 */}
                {podiumItems[1] && (
                  <div className="flex flex-col items-center w-full md:w-1/3 order-2 md:order-1 relative group">
                    <div className="relative z-10">
                      <AvatarCircle
                        name={podiumItems[1].name}
                        profilePicture={podiumItems[1].profilePicture}
                        sizeClass="w-16 h-16 md:w-20 md:h-20 text-xl"
                        bgClass="bg-slate-200 text-slate-700 border-4 border-slate-100 shadow-lg"
                      />
                      <div className="absolute -bottom-2 -right-2 w-7 h-7 bg-slate-300 rounded-full flex items-center justify-center border-2 border-white text-slate-700 text-xs font-black shadow-sm">
                        2
                      </div>
                    </div>
                    <div className="w-full min-h-[120px] bg-gradient-to-t from-slate-100 to-slate-50 border border-slate-200 rounded-2xl mt-4 px-3 py-4 flex flex-col items-center justify-center text-center">
                      <p className="font-bold text-slate-800 text-sm truncate w-full">
                        {podiumItems[1].name}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate w-full mt-0.5">
                        {podiumItems[1].subtitle}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <span className="text-sm font-black text-slate-700">
                          {podiumItems[1].points.toLocaleString("id-ID")} pts
                        </span>
                        <RankDeltaBadge
                          rankDelta={podiumItems[1].rankDelta}
                          points={podiumItems[1].points}
                          isAllTime={isAllTime}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Rank 1 */}
                {podiumItems[0] && (
                  <div className="flex flex-col items-center w-full md:w-1/3 order-1 md:order-2 relative group">
                    <div className="relative z-10 md:-translate-y-2">
                      <AvatarCircle
                        name={podiumItems[0].name}
                        profilePicture={podiumItems[0].profilePicture}
                        sizeClass="w-20 h-20 md:w-24 md:h-24 text-2xl"
                        bgClass="bg-gradient-to-br from-amber-300 to-amber-500 text-white border-4 border-white shadow-xl shadow-amber-500/25"
                      />
                      <div className="absolute -top-3 -right-2">
                        <Trophy className="w-7 h-7 text-amber-400 drop-shadow fill-amber-300" />
                      </div>
                      <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-8 h-8 bg-amber-400 rounded-full flex items-center justify-center border-2 border-white text-amber-950 text-xs font-black shadow-sm">
                        1
                      </div>
                    </div>
                    <div className="w-full min-h-[144px] bg-gradient-to-t from-amber-100 to-amber-50 border border-amber-200 rounded-2xl mt-4 md:mt-2 px-3 py-5 flex flex-col items-center justify-center text-center">
                      <p className="font-extrabold text-amber-950 text-base truncate w-full">
                        {podiumItems[0].name}
                      </p>
                      <p className="text-xs text-amber-800/80 truncate w-full mt-0.5">
                        {podiumItems[0].subtitle}
                      </p>
                      <div className="flex items-center gap-2 mt-2.5">
                        <span className="text-base font-black text-amber-700 flex items-center gap-1">
                          <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                          {podiumItems[0].points.toLocaleString("id-ID")} pts
                        </span>
                        <RankDeltaBadge
                          rankDelta={podiumItems[0].rankDelta}
                          points={podiumItems[0].points}
                          isAllTime={isAllTime}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Rank 3 */}
                {podiumItems[2] && (
                  <div className="flex flex-col items-center w-full md:w-1/3 order-3 relative group">
                    <div className="relative z-10">
                      <AvatarCircle
                        name={podiumItems[2].name}
                        profilePicture={podiumItems[2].profilePicture}
                        sizeClass="w-16 h-16 md:w-20 md:h-20 text-xl"
                        bgClass="bg-orange-100 text-orange-700 border-4 border-white shadow-lg"
                      />
                      <div className="absolute -bottom-2 -left-2 w-7 h-7 bg-orange-200 rounded-full flex items-center justify-center border-2 border-white text-orange-900 text-xs font-black shadow-sm">
                        3
                      </div>
                    </div>
                    <div className="w-full min-h-[112px] bg-gradient-to-t from-orange-50 to-white border border-orange-200/80 rounded-2xl mt-4 px-3 py-4 flex flex-col items-center justify-center text-center">
                      <p className="font-bold text-slate-800 text-sm truncate w-full">
                        {podiumItems[2].name}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate w-full mt-0.5">
                        {podiumItems[2].subtitle}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <span className="text-sm font-black text-orange-700">
                          {podiumItems[2].points.toLocaleString("id-ID")} pts
                        </span>
                        <RankDeltaBadge
                          rankDelta={podiumItems[2].rankDelta}
                          points={podiumItems[2].points}
                          isAllTime={isAllTime}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* FULL PAGINATED RANKING TABLE */}
          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-6 py-5 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-800 font-display flex items-center gap-2">
                <Medal className="w-5 h-5 text-primary" />
                {activeTab === "users"
                  ? "Peringkat Lengkap Inovator"
                  : "Peringkat Lengkap Departemen"}
              </h3>
              <span className="text-xs text-gray-500 font-medium">
                Total {activeEntriesCount} entri • {periodLabel}
              </span>
            </div>

            <div className="overflow-x-auto">
              {activeTab === "users" ? (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-gray-50/70 border-b border-gray-100 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                      <th className="px-5 py-3.5">Rank</th>
                      <th className="px-5 py-3.5">Inovator</th>
                      <th className="px-5 py-3.5 text-center">
                        SS Approved / Total
                      </th>
                      <th className="px-5 py-3.5 text-center">Avg Skor</th>
                      <th className="px-5 py-3.5 text-right">Cost Saving</th>
                      <th className="px-5 py-3.5 text-right">Total Poin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {paginatedUsers.map((entry) => {
                      const isSelf = currentUserId === entry._id;
                      return (
                        <tr
                          key={entry._id}
                          className={`transition-colors ${
                            isSelf
                              ? "bg-indigo-50/60 hover:bg-indigo-50"
                              : "hover:bg-gray-50/60"
                          }`}
                        >
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span
                                className={`inline-flex items-center justify-center w-8 h-8 rounded-xl text-xs font-black ${
                                  entry.rank === 1
                                    ? "bg-amber-100 text-amber-800"
                                    : entry.rank === 2
                                      ? "bg-slate-200 text-slate-700"
                                      : entry.rank === 3
                                        ? "bg-orange-100 text-orange-800"
                                        : "bg-gray-100 text-gray-600"
                                }`}
                              >
                                #{entry.rank}
                              </span>
                              <RankDeltaBadge
                                rankDelta={entry.rankDelta}
                                points={entry.points}
                                isAllTime={isAllTime}
                              />
                            </div>
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              <AvatarCircle
                                name={entry.name}
                                profilePicture={entry.profilePicture}
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <p className="font-bold text-sm text-slate-800 truncate">
                                    {entry.name}
                                  </p>
                                  {isSelf && (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                                      Anda
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-gray-500 truncate">
                                  {entry.nik || "-"} •{" "}
                                  {entry.department?.name || "Tanpa Departemen"}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-3.5 text-center whitespace-nowrap">
                            <span className="text-sm font-bold text-slate-800">
                              {entry.approvedCount}
                            </span>
                            <span className="text-xs text-gray-400">
                              {" "}
                              / {entry.totalSubmissions}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-center whitespace-nowrap">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-700">
                              {entry.avgScore.toFixed(1)}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap text-sm font-semibold text-emerald-700">
                            {formatIDR(entry.totalCostImpact)}
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 bg-blue-50 px-3 py-1 rounded-full border border-blue-100 text-sm font-black text-blue-700">
                              <Award className="w-3.5 h-3.5 text-blue-600" />
                              {entry.points.toLocaleString("id-ID")}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-gray-50/70 border-b border-gray-100 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                      <th className="px-5 py-3.5">Rank</th>
                      <th className="px-5 py-3.5">Departemen</th>
                      <th className="px-5 py-3.5">Partisipasi</th>
                      <th className="px-5 py-3.5 text-center">
                        SS Approved / Total
                      </th>
                      <th className="px-5 py-3.5">Top Kategori</th>
                      <th className="px-5 py-3.5 text-right">Cost Saving</th>
                      <th className="px-5 py-3.5 text-right">Total Poin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {paginatedDepartments.map((dept) => {
                      const topCatMeta = dept.topCategory
                        ? getCategoryMeta(dept.topCategory)
                        : null;
                      return (
                        <tr
                          key={dept._id}
                          className="hover:bg-gray-50/60 transition-colors"
                        >
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span
                                className={`inline-flex items-center justify-center w-8 h-8 rounded-xl text-xs font-black ${
                                  dept.rank === 1
                                    ? "bg-amber-100 text-amber-800"
                                    : dept.rank === 2
                                      ? "bg-slate-200 text-slate-700"
                                      : dept.rank === 3
                                        ? "bg-orange-100 text-orange-800"
                                        : "bg-gray-100 text-gray-600"
                                }`}
                              >
                                #{dept.rank}
                              </span>
                              <RankDeltaBadge
                                rankDelta={dept.rankDelta}
                                points={dept.totalPoints}
                                isAllTime={isAllTime}
                              />
                            </div>
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              <AvatarCircle
                                name={dept.name}
                                bgClass="bg-indigo-900 text-white"
                              />
                              <span className="font-bold text-sm text-slate-800">
                                {dept.name}
                              </span>
                            </div>
                          </td>
                          <td className="px-5 py-3.5 min-w-[170px]">
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="font-bold text-slate-700">
                                {dept.participationRate}%
                              </span>
                              <span className="text-gray-500">
                                {dept.activeContributors}/{dept.totalMembers}{" "}
                                aktif
                              </span>
                            </div>
                            <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-emerald-500 rounded-full transition-all"
                                style={{ width: `${dept.participationRate}%` }}
                              />
                            </div>
                          </td>
                          <td className="px-5 py-3.5 text-center whitespace-nowrap">
                            <span className="text-sm font-bold text-slate-800">
                              {dept.approvedCount}
                            </span>
                            <span className="text-xs text-gray-400">
                              {" "}
                              / {dept.totalSubmissions}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            {topCatMeta ? (
                              <span
                                title={topCatMeta.label}
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${topCatMeta.badgeClass}`}
                              >
                                {topCatMeta.shortLabel}
                              </span>
                            ) : (
                              <span className="text-xs text-gray-400">—</span>
                            )}
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap text-sm font-semibold text-emerald-700">
                            {formatIDR(dept.totalCostImpact)}
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 bg-blue-50 px-3 py-1 rounded-full border border-blue-100 text-sm font-black text-blue-700">
                              <Award className="w-3.5 h-3.5 text-blue-600" />
                              {dept.totalPoints.toLocaleString("id-ID")}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* PAGINATION FOOTER */}
            {totalPages > 1 && (
              <div className="px-6 py-4 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3 bg-gray-50/40">
                <p className="text-xs text-gray-500">
                  Menampilkan{" "}
                  <strong className="text-slate-700">
                    {(safePage - 1) * PAGE_SIZE + 1}
                  </strong>
                  –
                  <strong className="text-slate-700">
                    {Math.min(safePage * PAGE_SIZE, activeEntriesCount)}
                  </strong>{" "}
                  dari{" "}
                  <strong className="text-slate-700">
                    {activeEntriesCount}
                  </strong>{" "}
                  entri
                </p>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-slate-700 disabled:opacity-40 hover:bg-gray-50"
                  >
                    <ChevronLeft className="w-4 h-4" /> Prev
                  </button>
                  <span className="px-3 py-1.5 text-xs font-bold text-slate-700">
                    Hal {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-slate-700 disabled:opacity-40 hover:bg-gray-50"
                  >
                    Next <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
