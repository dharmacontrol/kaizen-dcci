import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import mongoose from "mongoose";
import { authOptions } from "@/lib/auth";
import { getAuthorizedActor } from "@/lib/authz";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import Department from "@/models/Department";
import Suggestion from "@/models/Suggestion";
import PointLog from "@/models/PointLog";
import Role from "@/models/Role";
import { buildMonthlyQuotaQuery } from "@/lib/suggestionQuota";
import {
  computeMyRankSummary,
  rankAndComputeDeltas,
  resolveDateBoundsFromPeriods,
  resolvePeriodRanges,
} from "@/lib/leaderboardHelpers";
import {
  aggregatePointLogTotals,
  aggregateUserSuggestionMetrics,
} from "@/lib/leaderboardServer";
import {
  bucketWorkTypesForChart,
  computeAgeDays,
  computeApprovalRate,
  resolveDashboardView,
  type AdminCompanySummary,
  type AdminDepartmentComparisonItem,
  type DashboardAttentionItem,
  type DashboardMyCounts,
  type DashboardRecentSuggestion,
  type DashboardStatsResponse,
  type ReviewerDepartmentSummary,
  type ReviewerPendingQueueItem,
} from "@/lib/dashboardHelpers";

export const dynamic = "force-dynamic";

const QUOTA_MAX = 5;

function serializeDate(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function buildMonthSubmittedMatch(startOfMonth: Date, endOfMonth: Date) {
  return {
    $or: [
      { submittedAt: { $gte: startOfMonth, $lte: endOfMonth } },
      {
        submittedAt: { $exists: false },
        createdAt: { $gte: startOfMonth, $lte: endOfMonth },
      },
      {
        submittedAt: null,
        createdAt: { $gte: startOfMonth, $lte: endOfMonth },
      },
    ],
  };
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const actor = await getAuthorizedActor(session);
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();
    void User.modelName;
    void Department.modelName;
    void Suggestion.modelName;
    void PointLog.modelName;
    void Role.modelName;

    const viewMode = resolveDashboardView(actor.permissions);

    const currentUser = (await User.findById(actor.userId)
      .populate("department", "name")
      .select("personalPoints department")
      .lean()) as unknown as {
      _id: mongoose.Types.ObjectId;
      personalPoints?: number;
      department?: { _id?: mongoose.Types.ObjectId; name?: string } | null;
    } | null;

    if (!currentUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const departmentName = currentUser.department?.name ?? null;
    const now = new Date();
    const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    // Match POST /api/suggestions local-month bounds for monthly submission quota
    const quotaStartOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const quotaEndOfMonth = new Date(
      now.getFullYear(),
      now.getMonth() + 1,
      0,
      23,
      59,
      59,
      999
    );

    const userObjectId = new mongoose.Types.ObjectId(actor.userId);
    const monthRange = resolvePeriodRanges("month", undefined, now);
    const monthStart = monthRange.startDate ?? quotaStartOfMonth;
    const monthEnd = monthRange.endDate ?? quotaEndOfMonth;
    const attentionSelect =
      "title status category workType reviewNote reviewedAt updatedAt createdAt";

    const [
      quotaUsed,
      myStatusRows,
      attentionRevisionDocs,
      attentionDraftDocs,
      recentDocs,
      allUsersForRank,
    ] = await Promise.all([
      Suggestion.countDocuments(
        buildMonthlyQuotaQuery(actor.userId, quotaStartOfMonth, quotaEndOfMonth)
      ),
      Suggestion.aggregate<{
        _id: string;
        count: number;
        costImpact: number;
      }>([
        { $match: { author: userObjectId } },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            costImpact: { $sum: { $ifNull: ["$costImpact", 0] } },
          },
        },
      ]),
      Suggestion.find({
        author: userObjectId,
        status: "Revision",
      })
        .select(attentionSelect)
        .sort({ updatedAt: -1 })
        .limit(10)
        .lean(),
      Suggestion.find({
        author: userObjectId,
        status: "Draft",
      })
        .select(attentionSelect)
        .sort({ updatedAt: -1 })
        .limit(10)
        .lean(),
      Suggestion.find({ author: userObjectId })
        .select(
          "title problem status category workType reviewNote costImpact pointsAwarded createdAt submittedAt"
        )
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
      User.find().select("name").lean() as unknown as Promise<
        { _id: mongoose.Types.ObjectId; name?: string }[]
      >,
    ]);

    const attentionDocs = [...attentionRevisionDocs, ...attentionDraftDocs].slice(
      0,
      10
    );

    const myCounts: DashboardMyCounts = {
      draft: 0,
      pending: 0,
      revision: 0,
      approved: 0,
      rejected: 0,
      total: 0,
      totalSubmitted: 0,
      approvedCostImpact: 0,
    };

    for (const row of myStatusRows) {
      if (row._id === "Draft") myCounts.draft = row.count;
      else if (row._id === "Pending") myCounts.pending = row.count;
      else if (row._id === "Revision") myCounts.revision = row.count;
      else if (row._id === "Approved") {
        myCounts.approved = row.count;
        myCounts.approvedCostImpact = row.costImpact || 0;
      } else if (row._id === "Rejected") myCounts.rejected = row.count;
      myCounts.total += row.count;
    }
    myCounts.totalSubmitted = Math.max(0, myCounts.total - myCounts.draft);

    const myAttentionItems: DashboardAttentionItem[] = attentionDocs
      .map((doc) => ({
        _id: String(doc._id),
        title: doc.title,
        status: doc.status as "Draft" | "Revision",
        category: doc.category,
        workType: doc.workType,
        reviewNote: doc.reviewNote,
        reviewedAt: serializeDate(doc.reviewedAt),
        updatedAt: serializeDate(doc.updatedAt) || now.toISOString(),
        createdAt: serializeDate(doc.createdAt) || now.toISOString(),
      }))
      .sort((a, b) => {
        if (a.status !== b.status) {
          return a.status === "Revision" ? -1 : 1;
        }
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });

    const myRecentSuggestions: DashboardRecentSuggestion[] = recentDocs.map(
      (doc) => ({
        _id: String(doc._id),
        title: doc.title,
        problem: doc.problem,
        status: doc.status,
        category: doc.category,
        workType: doc.workType,
        reviewNote: doc.reviewNote,
        costImpact: doc.costImpact || 0,
        pointsAwarded: doc.pointsAwarded || 0,
        createdAt: serializeDate(doc.createdAt) || now.toISOString(),
        submittedAt: serializeDate(doc.submittedAt),
      })
    );

    const allRankUserIds = allUsersForRank.map(
      (u) => new mongoose.Types.ObjectId(String(u._id))
    );
    let myRank = null;
    if (allRankUserIds.length > 0) {
      const prevBounds = resolveDateBoundsFromPeriods(monthRange.prevPeriods);
      const [currentPts, currentMetrics, prevPts, prevMetrics] =
        await Promise.all([
          aggregatePointLogTotals({
            groupBy: "user",
            periods: monthRange.periods,
            workType: "all",
            category: "all",
            scopedIds: allRankUserIds,
          }),
          aggregateUserSuggestionMetrics({
            startDate: monthRange.startDate,
            endDate: monthRange.endDate,
            workType: "all",
            category: "all",
            userIds: allRankUserIds,
          }),
          aggregatePointLogTotals({
            groupBy: "user",
            periods: monthRange.prevPeriods,
            workType: "all",
            category: "all",
            scopedIds: allRankUserIds,
          }),
          aggregateUserSuggestionMetrics({
            startDate: prevBounds.startDate,
            endDate: prevBounds.endDate,
            workType: "all",
            category: "all",
            userIds: allRankUserIds,
          }),
        ]);

      const prevActive = allUsersForRank
        .map((u) => {
          const id = String(u._id);
          const metrics = prevMetrics.get(id);
          return {
            id,
            name: u.name || "",
            points: prevPts.get(id) ?? 0,
            approvedCount: metrics?.approvedCount ?? 0,
            totalSubmissions: metrics?.totalSubmissions ?? 0,
          };
        })
        .filter((item) => item.points > 0 || item.totalSubmissions > 0);

      const prevRanked = rankAndComputeDeltas(prevActive, null);
      const previousRanks = new Map(prevRanked.map((r) => [r.id, r.rank]));

      const currentEntries = allUsersForRank.map((u) => {
        const id = String(u._id);
        const metrics = currentMetrics.get(id);
        return {
          id,
          name: u.name || "",
          points: currentPts.get(id) ?? 0,
          approvedCount: metrics?.approvedCount ?? 0,
        };
      });

      const currentRanked = rankAndComputeDeltas(currentEntries, previousRanks);
      myRank = computeMyRankSummary(currentRanked, actor.userId);
    }

    const response: DashboardStatsResponse = {
      viewMode,
      departmentName,
      personalPoints: currentUser.personalPoints || 0,
      quota: {
        used: quotaUsed,
        max: QUOTA_MAX,
        period,
      },
      myRank,
      totalRankedUsers: allUsersForRank.length,
      myCounts,
      myAttentionItems,
      myRecentSuggestions,
    };

    if (viewMode === "reviewer") {
      if (mongoose.Types.ObjectId.isValid(actor.departmentId)) {
        const deptObjectId = new mongoose.Types.ObjectId(actor.departmentId);
        const [
          deptStatusRows,
          deptWorkTypeRows,
          totalThisMonth,
          approvedThisMonth,
          pendingQueueDocs,
        ] = await Promise.all([
          Suggestion.aggregate<{
            _id: string;
            count: number;
            costImpact: number;
          }>([
            {
              $match: {
                department: deptObjectId,
                status: { $ne: "Draft" },
              },
            },
            {
              $group: {
                _id: "$status",
                count: { $sum: 1 },
                costImpact: { $sum: { $ifNull: ["$costImpact", 0] } },
              },
            },
          ]),
          Suggestion.aggregate<{ _id: string | null; count: number }>([
            {
              $match: {
                department: deptObjectId,
                status: { $ne: "Draft" },
              },
            },
            { $group: { _id: "$workType", count: { $sum: 1 } } },
          ]),
          Suggestion.countDocuments({
            department: deptObjectId,
            status: { $ne: "Draft" },
            ...buildMonthSubmittedMatch(monthStart, monthEnd),
          }),
          Suggestion.countDocuments({
            department: deptObjectId,
            status: "Approved",
            $or: [
              { reviewedAt: { $gte: monthStart, $lte: monthEnd } },
              {
                reviewedAt: { $exists: false },
                updatedAt: { $gte: monthStart, $lte: monthEnd },
              },
              {
                reviewedAt: null,
                updatedAt: { $gte: monthStart, $lte: monthEnd },
              },
            ],
          }),
          Suggestion.find({
            department: deptObjectId,
            status: "Pending",
          })
            .populate("author", "name nik")
            .select("title author category workType createdAt submittedAt")
            .sort({ submittedAt: 1, createdAt: 1 })
            .limit(5)
            .lean(),
        ]);

        const deptSummary: ReviewerDepartmentSummary = {
          pending: 0,
          approved: 0,
          rejected: 0,
          revision: 0,
          total: 0,
          approvedThisMonth,
          totalThisMonth,
          approvalRate: 0,
          totalCostImpact: 0,
          workTypeBreakdown: bucketWorkTypesForChart(deptWorkTypeRows),
        };

        for (const row of deptStatusRows) {
          if (row._id === "Pending") deptSummary.pending = row.count;
          else if (row._id === "Approved") {
            deptSummary.approved = row.count;
            deptSummary.totalCostImpact = row.costImpact || 0;
          } else if (row._id === "Rejected") deptSummary.rejected = row.count;
          else if (row._id === "Revision") deptSummary.revision = row.count;
          deptSummary.total += row.count;
        }
        deptSummary.approvalRate = computeApprovalRate(
          deptSummary.approved,
          deptSummary.total
        );

        const pendingQueue: ReviewerPendingQueueItem[] = pendingQueueDocs.map(
          (item) => {
            const author = item.author as unknown as {
              name?: string;
              nik?: string;
            } | null;
            const referenceDate = item.submittedAt || item.createdAt;
            return {
              _id: String(item._id),
              title: item.title,
              authorName: author?.name || "Tidak Diketahui",
              authorNik: author?.nik,
              category: item.category,
              workType: item.workType,
              createdAt: serializeDate(item.createdAt) || now.toISOString(),
              submittedAt: serializeDate(item.submittedAt),
              ageDays: computeAgeDays(referenceDate, now),
            };
          }
        );

        response.departmentSummary = deptSummary;
        response.pendingQueue = pendingQueue;
      } else {
        response.departmentSummary = {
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
        response.pendingQueue = [];
      }
    }

    if (viewMode === "admin") {
      const [
        companyStatusRows,
        thisMonthTotal,
        distinctAuthors,
        totalUsers,
        companyWorkTypeRows,
        departments,
        deptSuggestionRows,
        deptMemberRows,
      ] = await Promise.all([
        Suggestion.aggregate<{
          _id: string;
          count: number;
          costImpact: number;
        }>([
          { $match: { status: { $ne: "Draft" } } },
          {
            $group: {
              _id: "$status",
              count: { $sum: 1 },
              costImpact: { $sum: { $ifNull: ["$costImpact", 0] } },
            },
          },
        ]),
        Suggestion.countDocuments({
          status: { $ne: "Draft" },
          ...buildMonthSubmittedMatch(monthStart, monthEnd),
        }),
        Suggestion.distinct("author", { status: { $ne: "Draft" } }),
        User.countDocuments(),
        Suggestion.aggregate<{ _id: string | null; count: number }>([
          { $match: { status: { $ne: "Draft" } } },
          { $group: { _id: "$workType", count: { $sum: 1 } } },
        ]),
        Department.find().select("name").lean() as unknown as Promise<
          { _id: mongoose.Types.ObjectId; name: string }[]
        >,
        Suggestion.aggregate<{
          _id: mongoose.Types.ObjectId | null;
          total: number;
          pending: number;
          approved: number;
          revision: number;
          rejected: number;
          costImpact: number;
        }>([
          {
            $match: {
              status: { $ne: "Draft" },
              department: { $exists: true, $ne: null },
            },
          },
          {
            $group: {
              _id: "$department",
              total: { $sum: 1 },
              pending: {
                $sum: { $cond: [{ $eq: ["$status", "Pending"] }, 1, 0] },
              },
              approved: {
                $sum: { $cond: [{ $eq: ["$status", "Approved"] }, 1, 0] },
              },
              revision: {
                $sum: { $cond: [{ $eq: ["$status", "Revision"] }, 1, 0] },
              },
              rejected: {
                $sum: { $cond: [{ $eq: ["$status", "Rejected"] }, 1, 0] },
              },
              costImpact: {
                $sum: {
                  $cond: [
                    { $eq: ["$status", "Approved"] },
                    { $ifNull: ["$costImpact", 0] },
                    0,
                  ],
                },
              },
            },
          },
        ]),
        User.aggregate<{ _id: mongoose.Types.ObjectId | null; count: number }>([
          { $group: { _id: "$department", count: { $sum: 1 } } },
        ]),
      ]);

      const companySummary: AdminCompanySummary = {
        totalSuggestions: 0,
        thisMonthTotal,
        pending: 0,
        approved: 0,
        rejected: 0,
        revision: 0,
        approvalRate: 0,
        totalCostImpact: 0,
        activeParticipants: distinctAuthors.length,
        totalUsers,
        participationRate: computeApprovalRate(distinctAuthors.length, totalUsers),
      };

      for (const row of companyStatusRows) {
        if (row._id === "Pending") companySummary.pending = row.count;
        else if (row._id === "Approved") {
          companySummary.approved = row.count;
          companySummary.totalCostImpact = row.costImpact || 0;
        } else if (row._id === "Rejected") companySummary.rejected = row.count;
        else if (row._id === "Revision") companySummary.revision = row.count;
        companySummary.totalSuggestions += row.count;
      }
      companySummary.approvalRate = computeApprovalRate(
        companySummary.approved,
        companySummary.totalSuggestions
      );

      const deptSuggestionMap = new Map(
        deptSuggestionRows
          .filter((r) => r._id)
          .map((r) => [String(r._id), r])
      );
      const deptMemberMap = new Map(
        deptMemberRows
          .filter((r) => r._id)
          .map((r) => [String(r._id), r.count])
      );

      const departmentComparison: AdminDepartmentComparisonItem[] = departments
        .map((dept) => {
          const id = String(dept._id);
          const metrics = deptSuggestionMap.get(id);
          return {
            _id: id,
            name: dept.name,
            total: metrics?.total ?? 0,
            pending: metrics?.pending ?? 0,
            approved: metrics?.approved ?? 0,
            revision: metrics?.revision ?? 0,
            rejected: metrics?.rejected ?? 0,
            costImpact: metrics?.costImpact ?? 0,
            totalMembers: deptMemberMap.get(id) ?? 0,
          };
        })
        .sort((a, b) => {
          if (b.total !== a.total) return b.total - a.total;
          if (b.pending !== a.pending) return b.pending - a.pending;
          return a.name.localeCompare(b.name);
        });

      response.companySummary = companySummary;
      response.departmentComparison = departmentComparison;
      response.workTypeBreakdown = bucketWorkTypesForChart(companyWorkTypeRows);
    }

    return NextResponse.json(response);
  } catch (error) {
    console.error("GET dashboard stats error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
