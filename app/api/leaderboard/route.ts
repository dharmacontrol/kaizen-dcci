import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import mongoose from "mongoose";
import { authOptions } from "@/lib/auth";
import { getAuthorizedActor } from "@/lib/authz";
import connectToDatabase from "@/lib/mongodb";
import Department from "@/models/Department";
import User from "@/models/User";
import {
  parseLeaderboardPeriodType,
  rankAndComputeDeltas,
  resolveDateBoundsFromPeriods,
  resolvePeriodRanges,
} from "@/lib/leaderboardHelpers";
import {
  aggregateDepartmentSuggestionMetrics,
  aggregatePointLogTotals,
  normalizeCategoryFilter,
  normalizeWorkTypeFilter,
} from "@/lib/leaderboardServer";

interface DepartmentDoc {
  _id: mongoose.Types.ObjectId;
  name: string;
}

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const actor = await getAuthorizedActor(session);
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();

    const { searchParams } = new URL(req.url);
    const periodType = parseLeaderboardPeriodType(searchParams.get("periodType"));
    const periodValue =
      searchParams.get("periodValue") || searchParams.get("period") || undefined;
    const workType = normalizeWorkTypeFilter(searchParams.get("workType"));
    const category = normalizeCategoryFilter(searchParams.get("category"));

    const range = resolvePeriodRanges(periodType, periodValue);

    const [departments, memberCountRows, currentPointsMap, currentMetricsMap] =
      await Promise.all([
        Department.find().select("name").lean() as unknown as Promise<
          DepartmentDoc[]
        >,
        User.aggregate<{ _id: mongoose.Types.ObjectId | null; count: number }>([
          { $group: { _id: "$department", count: { $sum: 1 } } },
        ]),
        aggregatePointLogTotals({
          groupBy: "department",
          periods: range.periods,
          workType,
          category,
        }),
        aggregateDepartmentSuggestionMetrics({
          startDate: range.startDate,
          endDate: range.endDate,
          workType,
          category,
        }),
      ]);

    const memberCountMap = new Map<string, number>();
    for (const row of memberCountRows) {
      if (row._id) {
        memberCountMap.set(String(row._id), row.count);
      }
    }

    let previousRanks: Map<string, number> | null = null;
    if (range.prevPeriods !== null) {
      const prevBounds = resolveDateBoundsFromPeriods(range.prevPeriods);
      const [prevPointsMap, prevMetricsMap] = await Promise.all([
        aggregatePointLogTotals({
          groupBy: "department",
          periods: range.prevPeriods,
          workType,
          category,
        }),
        aggregateDepartmentSuggestionMetrics({
          startDate: prevBounds.startDate,
          endDate: prevBounds.endDate,
          workType,
          category,
        }),
      ]);

      const prevActive = departments
        .map((dept) => {
          const id = String(dept._id);
          const pts = prevPointsMap.get(id) ?? 0;
          const metrics = prevMetricsMap.get(id);
          return {
            id,
            name: dept.name,
            points: pts,
            approvedCount: metrics?.approvedCount ?? 0,
            totalSubmissions: metrics?.totalSubmissions ?? 0,
          };
        })
        .filter((item) => item.points > 0 || item.totalSubmissions > 0);

      const prevRanked = rankAndComputeDeltas(prevActive, null);
      previousRanks = new Map(prevRanked.map((item) => [item.id, item.rank]));
    }

    const combined = departments.map((dept) => {
      const id = String(dept._id);
      const totalPoints = currentPointsMap.get(id) ?? 0;
      const metrics = currentMetricsMap.get(id);
      const totalMembers = memberCountMap.get(id) ?? 0;
      const activeContributors = metrics?.activeContributors ?? 0;
      const participationRate =
        totalMembers > 0
          ? Math.min(100, Math.round((activeContributors / totalMembers) * 100))
          : 0;

      return {
        id,
        _id: id,
        name: dept.name,
        points: totalPoints,
        approvedCount: metrics?.approvedCount ?? 0,
        totalSubmissions: metrics?.totalSubmissions ?? 0,
        totalCostImpact: metrics?.totalCostImpact ?? 0,
        activeContributors,
        totalMembers,
        participationRate,
        topCategory: metrics?.topCategory ?? null,
      };
    });

    const ranked = rankAndComputeDeltas(combined, previousRanks);

    const entries = ranked.map(
      ({
        _id,
        name,
        points,
        approvedCount,
        totalSubmissions,
        totalCostImpact,
        activeContributors,
        totalMembers,
        participationRate,
        topCategory,
        rank,
        rankDelta,
      }) => ({
        _id,
        name,
        totalPoints: points,
        approvedCount,
        totalSubmissions,
        totalCostImpact,
        activeContributors,
        totalMembers,
        participationRate,
        topCategory,
        rank,
        rankDelta,
      })
    );

    return NextResponse.json({
      periodLabel: range.label,
      entries,
    });
  } catch (error) {
    console.error("GET leaderboard error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
