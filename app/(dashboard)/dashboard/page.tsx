"use client";

import React, { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import type {
  DashboardAnalyticsResponse,
  DashboardAnnouncement,
  DashboardNewsItem,
  DashboardStatsResponse,
} from "@/lib/dashboardHelpers";
import ProposerDashboard from "@/components/dashboard/ProposerDashboard";
import ReviewerDashboard from "@/components/dashboard/ReviewerDashboard";
import AdminDashboard from "@/components/dashboard/AdminDashboard";

function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-48 sm:h-56 rounded-3xl bg-slate-200/80" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-36 rounded-2xl bg-slate-200/70" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="h-72 rounded-2xl bg-slate-200/70" />
        <div className="h-72 rounded-2xl bg-slate-200/70" />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { data: session, status } = useSession();
  const [stats, setStats] = useState<DashboardStatsResponse | null>(null);
  const [analytics, setAnalytics] = useState<DashboardAnalyticsResponse | null>(
    null
  );
  const [activeAnnouncements, setActiveAnnouncements] = useState<
    DashboardAnnouncement[]
  >([]);
  const [recentNews, setRecentNews] = useState<DashboardNewsItem[]>([]);
  const [isStatsLoading, setIsStatsLoading] = useState(true);
  const [isNewsLoading, setIsNewsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "loading") return;
    if (status === "unauthenticated") {
      setIsStatsLoading(false);
      return;
    }

    let active = true;

    Promise.all([
      fetch("/api/dashboard/stats", { cache: "no-store" })
        .then(async (res) => {
          if (!res.ok) return null;
          return res.json() as Promise<DashboardStatsResponse>;
        })
        .catch(() => null),
      fetch("/api/analytics", { cache: "no-store" })
        .then(async (res) =>
          res.ok ? ((await res.json()) as DashboardAnalyticsResponse) : null
        )
        .catch(() => null),
    ])
      .then(([statsData, analyticsData]) => {
        if (!active) return;
        if (!statsData) {
          setLoadError("Gagal memuat data dashboard. Silakan muat ulang halaman.");
          setIsStatsLoading(false);
          return;
        }
        setStats(statsData);
        setAnalytics(analyticsData);
        setIsStatsLoading(false);
      })
      .catch((err) => {
        console.error("Dashboard load error:", err);
        if (!active) return;
        setLoadError("Gagal memuat data dashboard. Silakan muat ulang halaman.");
        setIsStatsLoading(false);
      });

    fetch("/api/announcements", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (!active) return;
        if (Array.isArray(data)) {
          setActiveAnnouncements(data.filter((a) => a.isActive));
        }
      })
      .catch((err) => console.error(err));

    fetch("/api/news", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (!active) return;
        if (Array.isArray(data)) {
          setRecentNews(data.slice(0, 2));
        }
        setIsNewsLoading(false);
      })
      .catch((err) => {
        console.error(err);
        if (active) setIsNewsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [status]);

  if (status === "loading" || isStatsLoading) {
    return <DashboardSkeleton />;
  }

  if (loadError || !stats) {
    return (
      <div className="bg-white rounded-2xl p-8 shadow-sm border border-red-100 text-center space-y-2">
        <h2 className="text-base font-bold text-slate-900">
          Dashboard Tidak Dapat Dimuat
        </h2>
        <p className="text-sm text-gray-500">
          {loadError || "Data dashboard tidak tersedia."}
        </p>
      </div>
    );
  }

  const userName = session?.user?.name || "Pengguna";

  if (stats.viewMode === "admin") {
    return (
      <AdminDashboard
        userName={userName}
        stats={stats}
        analytics={analytics}
        announcements={activeAnnouncements}
        recentNews={recentNews}
        isNewsLoading={isNewsLoading}
      />
    );
  }

  if (stats.viewMode === "reviewer") {
    return (
      <ReviewerDashboard
        userName={userName}
        stats={stats}
        analytics={analytics}
        announcements={activeAnnouncements}
        recentNews={recentNews}
        isNewsLoading={isNewsLoading}
      />
    );
  }

  return (
    <ProposerDashboard
      userName={userName}
      stats={stats}
      analytics={analytics}
      announcements={activeAnnouncements}
      recentNews={recentNews}
      isNewsLoading={isNewsLoading}
    />
  );
}
