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
import {
  rankAndComputeDeltas,
  resolvePeriodRanges,
} from "@/lib/leaderboardHelpers";
import {
  aggregateDepartmentSuggestionMetrics,
  aggregatePointLogTotals,
  aggregateUserSuggestionMetrics,
} from "@/lib/leaderboardServer";
import {
  bucketCategoriesForChart,
  bucketWorkTypesForChart,
  buildLastSixMonthBuckets,
  computeApprovalRate,
  resolveDashboardView,
  type DashboardAnalyticsResponse,
} from "@/lib/dashboardHelpers";

export const dynamic = "force-dynamic";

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
    const now = new Date();
    const monthBuckets = buildLastSixMonthBuckets(now);
    const sixMonthsStart = monthBuckets[0].startDate;

    const baseScopeMatch: Record<string, unknown> = {
      status: { $ne: "Draft" },
    };

    let deptObjectId: mongoose.Types.ObjectId | null = null;

    if (viewMode === "proposer") {
      baseScopeMatch.author = new mongoose.Types.ObjectId(actor.userId);
    } else if (viewMode === "reviewer") {
      if (mongoose.Types.ObjectId.isValid(actor.departmentId)) {
        deptObjectId = new mongoose.Types.ObjectId(actor.departmentId);
        baseScopeMatch.department = deptObjectId;
      } else {
        baseScopeMatch.author = new mongoose.Types.ObjectId(actor.userId);
      }
    }

    const [statusRows, categoryRows, workTypeRows, trendRows] = await Promise.all([
      Suggestion.aggregate<{
        _id: string;
        count: number;
        totalImpact: number;
      }>([
        { $match: baseScopeMatch },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            totalImpact: {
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
      Suggestion.aggregate<{ _id: string | null; count: number }>([
        { $match: baseScopeMatch },
        { $group: { _id: "$category", count: { $sum: 1 } } },
      ]),
      Suggestion.aggregate<{ _id: string | null; count: number }>([
        { $match: baseScopeMatch },
        { $group: { _id: "$workType", count: { $sum: 1 } } },
      ]),
      Suggestion.aggregate<{
        _id: { year: number; month: number };
        total: number;
        approved: number;
      }>([
        { $match: baseScopeMatch },
        {
          $addFields: {
            effectiveDate: { $ifNull: ["$submittedAt", "$createdAt"] },
          },
        },
        { $match: { effectiveDate: { $gte: sixMonthsStart } } },
        {
          $group: {
            _id: {
              month: { $month: "$effectiveDate" },
              year: { $year: "$effectiveDate" },
            },
            total: { $sum: 1 },
            approved: {
              $sum: { $cond: [{ $eq: ["$status", "Approved"] }, 1, 0] },
            },
          },
        },
      ]),
    ]);

    let approved = 0;
    let pending = 0;
    let revision = 0;
    let rejected = 0;
    let totalSuggestions = 0;
    let totalImpact = 0;

    for (const row of statusRows) {
      totalSuggestions += row.count;
      if (row._id === "Approved") {
        approved = row.count;
        totalImpact = row.totalImpact || 0;
      } else if (row._id === "Pending") {
        pending = row.count;
      } else if (row._id === "Revision") {
        revision = row.count;
      } else if (row._id === "Rejected") {
        rejected = row.count;
      }
    }

    const trendMap = new Map<string, { total: number; approved: number }>();
    for (const row of trendRows) {
      trendMap.set(`${row._id.year}-${row._id.month}`, {
        total: row.total,
        approved: row.approved,
      });
    }

    const trend = monthBuckets.map((bucket) => {
      const hit = trendMap.get(`${bucket.year}-${bucket.month}`);
      return {
        name: bucket.name,
        Usulan: hit?.total ?? 0,
        Disetujui: hit?.approved ?? 0,
      };
    });

    const response: DashboardAnalyticsResponse = {
      viewMode,
      overview: {
        totalSuggestions,
        totalImpact,
      },
      status: [
        { name: "Approved", value: approved, fill: "#10b981" },
        { name: "Pending", value: pending, fill: "#f59e0b" },
        { name: "Revision", value: revision, fill: "#3b82f6" },
        { name: "Rejected", value: rejected, fill: "#ef4444" },
      ],
      categories: bucketCategoriesForChart(categoryRows),
      workTypes: bucketWorkTypesForChart(workTypeRows),
      trend,
    };

    const currentMonthRange = resolvePeriodRanges("month", undefined, now);

    if (viewMode === "reviewer") {
      if (deptObjectId) {
        const deptUsers = (await User.find({ department: deptObjectId })
          .select("name nik profilePicture")
          .lean()) as unknown as {
          _id: mongoose.Types.ObjectId;
          name?: string;
          nik?: string;
          profilePicture?: string | null;
        }[];

        const deptUserIds = deptUsers.map(
          (u) => new mongoose.Types.ObjectId(String(u._id))
        );

        if (deptUserIds.length > 0) {
          const [ptsMap, metricsMap] = await Promise.all([
            aggregatePointLogTotals({
              groupBy: "user",
              periods: currentMonthRange.periods,
              workType: "all",
              category: "all",
              scopedIds: deptUserIds,
            }),
            aggregateUserSuggestionMetrics({
              startDate: currentMonthRange.startDate,
              endDate: currentMonthRange.endDate,
              workType: "all",
              category: "all",
              userIds: deptUserIds,
            }),
          ]);

          const entries = deptUsers.map((u) => {
            const id = String(u._id);
            const metrics = metricsMap.get(id);
            return {
              id,
              _id: id,
              name: u.name || "",
              nik: u.nik || "",
              profilePicture: u.profilePicture ?? null,
              points: ptsMap.get(id) ?? 0,
              approvedCount: metrics?.approvedCount ?? 0,
              totalSubmissions: metrics?.totalSubmissions ?? 0,
            };
          });

          const ranked = rankAndComputeDeltas(entries, null);
          response.departmentTopContributors = ranked.slice(0, 5).map((r) => ({
            _id: r._id,
            name: r.name,
            nik: r.nik,
            profilePicture: r.profilePicture,
            points: r.points,
            approvedCount: r.approvedCount,
            totalSubmissions: r.totalSubmissions,
            rank: r.rank,
          }));
        } else {
          response.departmentTopContributors = [];
        }
      } else {
        response.departmentTopContributors = [];
      }
    }

    if (viewMode === "admin") {
      const [departments, allUsers, deptMemberRows] = await Promise.all([
        Department.find().select("name").lean() as unknown as Promise<
          { _id: mongoose.Types.ObjectId; name: string }[]
        >,
        User.find()
          .populate("department", "name")
          .select("name nik profilePicture department")
          .lean() as unknown as Promise<
          {
            _id: mongoose.Types.ObjectId;
            name?: string;
            nik?: string;
            profilePicture?: string | null;
            department?: { name?: string } | null;
          }[]
        >,
        User.aggregate<{ _id: mongoose.Types.ObjectId | null; count: number }>([
          { $group: { _id: "$department", count: { $sum: 1 } } },
        ]),
      ]);

      const allUserIds = allUsers.map(
        (u) => new mongoose.Types.ObjectId(String(u._id))
      );

      const [deptPtsMap, deptMetricsMap, userPtsMap, userMetricsMap] =
        await Promise.all([
          aggregatePointLogTotals({
            groupBy: "department",
            periods: currentMonthRange.periods,
            workType: "all",
            category: "all",
          }),
          aggregateDepartmentSuggestionMetrics({
            startDate: currentMonthRange.startDate,
            endDate: currentMonthRange.endDate,
            workType: "all",
            category: "all",
          }),
          aggregatePointLogTotals({
            groupBy: "user",
            periods: currentMonthRange.periods,
            workType: "all",
            category: "all",
            scopedIds: allUserIds,
          }),
          aggregateUserSuggestionMetrics({
            startDate: currentMonthRange.startDate,
            endDate: currentMonthRange.endDate,
            workType: "all",
            category: "all",
            userIds: allUserIds,
          }),
        ]);

      const deptMemberMap = new Map(
        deptMemberRows
          .filter((r) => r._id)
          .map((r) => [String(r._id), r.count])
      );

      const deptEntries = departments.map((dept) => {
        const id = String(dept._id);
        const metrics = deptMetricsMap.get(id);
        const totalMembers = deptMemberMap.get(id) ?? 0;
        const activeContributors = metrics?.activeContributors ?? 0;
        return {
          id,
          _id: id,
          name: dept.name,
          points: deptPtsMap.get(id) ?? 0,
          approvedCount: metrics?.approvedCount ?? 0,
          totalSubmissions: metrics?.totalSubmissions ?? 0,
          totalCostImpact: metrics?.totalCostImpact ?? 0,
          participationRate: computeApprovalRate(
            activeContributors,
            totalMembers
          ),
        };
      });

      const rankedDepts = rankAndComputeDeltas(deptEntries, null);
      response.topDepartments = rankedDepts.slice(0, 5).map((d) => ({
        _id: d._id,
        name: d.name,
        totalPoints: d.points,
        approvedCount: d.approvedCount,
        totalSubmissions: d.totalSubmissions,
        totalCostImpact: d.totalCostImpact,
        participationRate: d.participationRate,
        rank: d.rank,
      }));

      const userEntries = allUsers.map((u) => {
        const id = String(u._id);
        const metrics = userMetricsMap.get(id);
        return {
          id,
          _id: id,
          name: u.name || "",
          nik: u.nik || "",
          profilePicture: u.profilePicture ?? null,
          departmentName: u.department?.name || "-",
          points: userPtsMap.get(id) ?? 0,
          approvedCount: metrics?.approvedCount ?? 0,
        };
      });

      const rankedUsers = rankAndComputeDeltas(userEntries, null);
      response.topUsers = rankedUsers.slice(0, 5).map((u) => ({
        _id: u._id,
        name: u.name,
        nik: u.nik,
        profilePicture: u.profilePicture,
        departmentName: u.departmentName,
        points: u.points,
        approvedCount: u.approvedCount,
        rank: u.rank,
      }));
    }

    return NextResponse.json(response);
  } catch (error) {
    console.error("GET analytics error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
