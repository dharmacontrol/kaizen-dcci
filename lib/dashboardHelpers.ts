import type { EffectivePermissions } from "./authzHelpers.ts";
import { SQCDMPE_CATEGORIES, WORK_TYPES } from "./suggestionConstants.ts";

export type DashboardViewMode = "proposer" | "reviewer" | "admin";

export interface ChartBucketRow {
  _id?: string | null;
  count: number;
}

export interface ChartBucketItem {
  name: string;
  count: number;
}

export interface DashboardQuota {
  used: number;
  max: number;
  period: string;
}

export interface DashboardMyRank {
  rank: number;
  points: number;
  rankDelta: number | null;
  pointsToNext: number | null;
}

export interface DashboardMyCounts {
  draft: number;
  pending: number;
  revision: number;
  approved: number;
  rejected: number;
  total: number;
  totalSubmitted: number;
  approvedCostImpact: number;
}

export interface DashboardAttentionItem {
  _id: string;
  title: string;
  status: "Draft" | "Revision";
  category?: string;
  workType?: string;
  reviewNote?: string;
  reviewedAt?: string | null;
  updatedAt: string;
  createdAt: string;
}

export interface DashboardRecentSuggestion {
  _id: string;
  title: string;
  problem?: string;
  status: string;
  category?: string;
  workType?: string;
  reviewNote?: string;
  costImpact: number;
  pointsAwarded: number;
  createdAt: string;
  submittedAt?: string | null;
}

export interface ReviewerDepartmentSummary {
  pending: number;
  approved: number;
  rejected: number;
  revision: number;
  total: number;
  approvedThisMonth: number;
  totalThisMonth: number;
  approvalRate: number;
  totalCostImpact: number;
  workTypeBreakdown: ChartBucketItem[];
}

export interface ReviewerPendingQueueItem {
  _id: string;
  title: string;
  authorName: string;
  authorNik?: string;
  category?: string;
  workType?: string;
  createdAt: string;
  submittedAt?: string | null;
  ageDays: number;
}

export interface AdminCompanySummary {
  totalSuggestions: number;
  thisMonthTotal: number;
  pending: number;
  approved: number;
  rejected: number;
  revision: number;
  approvalRate: number;
  totalCostImpact: number;
  activeParticipants: number;
  totalUsers: number;
  participationRate: number;
}

export interface AdminDepartmentComparisonItem {
  _id: string;
  name: string;
  total: number;
  pending: number;
  approved: number;
  revision: number;
  rejected: number;
  costImpact: number;
  totalMembers: number;
}

export interface DashboardStatsResponse {
  viewMode: DashboardViewMode;
  departmentName: string | null;
  personalPoints: number;
  quota: DashboardQuota;
  myRank: DashboardMyRank | null;
  totalRankedUsers: number;
  myCounts: DashboardMyCounts;
  myAttentionItems: DashboardAttentionItem[];
  myRecentSuggestions: DashboardRecentSuggestion[];
  departmentSummary?: ReviewerDepartmentSummary;
  pendingQueue?: ReviewerPendingQueueItem[];
  companySummary?: AdminCompanySummary;
  departmentComparison?: AdminDepartmentComparisonItem[];
  workTypeBreakdown?: ChartBucketItem[];
}

export interface DashboardTrendItem {
  name: string;
  Usulan: number;
  Disetujui: number;
}

export interface DashboardAnalyticsResponse {
  viewMode: DashboardViewMode;
  overview: {
    totalSuggestions: number;
    totalImpact: number;
  };
  status: {
    name: string;
    value: number;
    fill: string;
  }[];
  categories: ChartBucketItem[];
  workTypes: ChartBucketItem[];
  trend: DashboardTrendItem[];
  departmentTopContributors?: {
    _id: string;
    name: string;
    nik?: string;
    profilePicture?: string | null;
    points: number;
    approvedCount: number;
    totalSubmissions: number;
    rank: number;
  }[];
  topDepartments?: {
    _id: string;
    name: string;
    totalPoints: number;
    approvedCount: number;
    totalSubmissions: number;
    totalCostImpact: number;
    participationRate: number;
    rank: number;
  }[];
  topUsers?: {
    _id: string;
    name: string;
    nik?: string;
    profilePicture?: string | null;
    departmentName?: string;
    points: number;
    approvedCount: number;
    rank: number;
  }[];
}

export interface DashboardAnnouncement {
  _id: string;
  title: string;
  message: string;
  type: string;
  isActive?: boolean;
}

export interface DashboardNewsItem {
  _id: string;
  title: string;
  content: string;
  coverImage?: string;
  publishedAt?: string;
  createdAt: string;
}

export interface DashboardRoleProps {
  userName: string;
  stats: DashboardStatsResponse;
  analytics: DashboardAnalyticsResponse | null;
  announcements: DashboardAnnouncement[];
  recentNews: DashboardNewsItem[];
  isNewsLoading?: boolean;
}

export function resolveDashboardView(
  permissions: Pick<
    EffectivePermissions,
    "canManageSuggestions" | "canManageAllDepartments" | "canManageSystem"
  >
): DashboardViewMode {
  if (permissions.canManageAllDepartments || permissions.canManageSystem) {
    return "admin";
  }
  if (permissions.canManageSuggestions) {
    return "reviewer";
  }
  return "proposer";
}

export function normalizeCategoryBucket(category?: string | null): string {
  if (
    category &&
    (SQCDMPE_CATEGORIES as readonly string[]).includes(category)
  ) {
    return category;
  }
  return "Kategori Lama";
}

export function normalizeWorkTypeBucket(workType?: string | null): string {
  if (workType && (WORK_TYPES as readonly string[]).includes(workType)) {
    return workType;
  }
  return "Belum Diisi";
}

function aggregateBuckets(
  rows: ChartBucketRow[],
  normalizer: (raw?: string | null) => string
): ChartBucketItem[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const bucket = normalizer(row._id);
    counts.set(bucket, (counts.get(bucket) ?? 0) + (Number(row.count) || 0));
  }
  return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
}

export function bucketCategoriesForChart(
  rows: ChartBucketRow[]
): ChartBucketItem[] {
  return aggregateBuckets(rows, normalizeCategoryBucket);
}

export function bucketWorkTypesForChart(
  rows: ChartBucketRow[]
): ChartBucketItem[] {
  return aggregateBuckets(rows, normalizeWorkTypeBucket);
}

export function computeApprovalRate(approved: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.min(100, Math.round((approved / total) * 100));
}

export function computeAgeDays(
  dateInput: Date | string,
  now: Date = new Date()
): number {
  const timestamp = new Date(dateInput).getTime();
  if (Number.isNaN(timestamp)) return 0;
  return Math.max(
    0,
    Math.floor((now.getTime() - timestamp) / (1000 * 60 * 60 * 24))
  );
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function buildLastSixMonthBuckets(
  now: Date = new Date()
): { year: number; month: number; name: string; startDate: Date }[] {
  const buckets: { year: number; month: number; name: string; startDate: Date }[] = [];
  for (let offset = 5; offset >= 0; offset--) {
    const d = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1, 0, 0, 0, 0)
    );
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth() + 1;
    buckets.push({
      year,
      month,
      name: `${MONTH_NAMES[month - 1]} ${year}`,
      startDate: d,
    });
  }
  return buckets;
}
