import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import mongoose from "mongoose";
import { authOptions } from "@/lib/auth";
import { getAuthorizedActor } from "@/lib/authz";
import connectToDatabase from "@/lib/mongodb";
import Department from "@/models/Department";
import User from "@/models/User";
import {
  computeMyRankSummary,
  parseLeaderboardPeriodType,
  rankAndComputeDeltas,
  resolveDateBoundsFromPeriods,
  resolvePeriodRanges,
} from "@/lib/leaderboardHelpers";
import {
  aggregatePointLogTotals,
  aggregateUserSuggestionMetrics,
  normalizeCategoryFilter,
  normalizeWorkTypeFilter,
} from "@/lib/leaderboardServer";

interface PopulatedUserDoc {
  _id: mongoose.Types.ObjectId;
  name?: string;
  nik?: string;
  profilePicture?: string | null;
  department?: { _id?: mongoose.Types.ObjectId; name?: string } | null;
}

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const actor = await getAuthorizedActor(session);
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();
    void Department.modelName;

    const { searchParams } = new URL(req.url);
    const periodType = parseLeaderboardPeriodType(searchParams.get("periodType"));
    const periodValue =
      searchParams.get("periodValue") || searchParams.get("period") || undefined;
    const departmentParam = searchParams.get("department") || "all";
    const workType = normalizeWorkTypeFilter(searchParams.get("workType"));
    const category = normalizeCategoryFilter(searchParams.get("category"));
    const search = (searchParams.get("search") || "").trim().toLowerCase();

    const range = resolvePeriodRanges(periodType, periodValue);

    const userQuery: Record<string, unknown> = {};
    if (departmentParam !== "all") {
      if (!mongoose.Types.ObjectId.isValid(departmentParam)) {
        return NextResponse.json({
          periodLabel: range.label,
          entries: [],
          myRank: null,
        });
      }
      userQuery.department = new mongoose.Types.ObjectId(departmentParam);
    }

    const scopedUsers = (await User.find(userQuery)
      .populate("department", "name")
      .select("name nik profilePicture department")
      .lean()) as unknown as PopulatedUserDoc[];

    const userIds = scopedUsers.map(
      (u) => new mongoose.Types.ObjectId(String(u._id))
    );

    const [currentPointsMap, currentMetricsMap] = await Promise.all([
      aggregatePointLogTotals({
        groupBy: "user",
        periods: range.periods,
        workType,
        category,
        scopedIds: userIds,
      }),
      aggregateUserSuggestionMetrics({
        startDate: range.startDate,
        endDate: range.endDate,
        workType,
        category,
        userIds,
      }),
    ]);

    let previousRanks: Map<string, number> | null = null;
    if (range.prevPeriods !== null) {
      const prevBounds = resolveDateBoundsFromPeriods(range.prevPeriods);
      const [prevPointsMap, prevMetricsMap] = await Promise.all([
        aggregatePointLogTotals({
          groupBy: "user",
          periods: range.prevPeriods,
          workType,
          category,
          scopedIds: userIds,
        }),
        aggregateUserSuggestionMetrics({
          startDate: prevBounds.startDate,
          endDate: prevBounds.endDate,
          workType,
          category,
          userIds,
        }),
      ]);

      const prevActive = scopedUsers
        .map((u) => {
          const id = String(u._id);
          const pts = prevPointsMap.get(id) ?? 0;
          const metrics = prevMetricsMap.get(id);
          return {
            id,
            name: u.name || "",
            points: pts,
            approvedCount: metrics?.approvedCount ?? 0,
            totalSubmissions: metrics?.totalSubmissions ?? 0,
          };
        })
        .filter((item) => item.points > 0 || item.totalSubmissions > 0);

      const prevRanked = rankAndComputeDeltas(prevActive, null);
      previousRanks = new Map(prevRanked.map((item) => [item.id, item.rank]));
    }

    const combined = scopedUsers.map((u) => {
      const id = String(u._id);
      const metrics = currentMetricsMap.get(id);
      const dept =
        u.department && u.department._id
          ? {
              _id: String(u.department._id),
              name: u.department.name || "Unknown",
            }
          : null;

      return {
        id,
        _id: id,
        name: u.name || "",
        nik: u.nik || "",
        profilePicture: u.profilePicture ?? null,
        department: dept,
        points: currentPointsMap.get(id) ?? 0,
        approvedCount: metrics?.approvedCount ?? 0,
        totalSubmissions: metrics?.totalSubmissions ?? 0,
        avgScore: metrics?.avgScore ?? 0,
        totalCostImpact: metrics?.totalCostImpact ?? 0,
      };
    });

    const ranked = rankAndComputeDeltas(combined, previousRanks);
    const myRank = computeMyRankSummary(ranked, actor.userId);

    const filteredEntries = search
      ? ranked.filter(
          (entry) =>
            entry.name.toLowerCase().includes(search) ||
            entry.nik.toLowerCase().includes(search)
        )
      : ranked;

    const entries = filteredEntries.map(
      ({
        _id,
        name,
        nik,
        profilePicture,
        department,
        points,
        approvedCount,
        totalSubmissions,
        avgScore,
        totalCostImpact,
        rank,
        rankDelta,
      }) => ({
        _id,
        name,
        nik,
        profilePicture,
        department,
        points,
        approvedCount,
        totalSubmissions,
        avgScore,
        totalCostImpact,
        rank,
        rankDelta,
      })
    );

    return NextResponse.json({
      periodLabel: range.label,
      entries,
      myRank,
    });
  } catch (error) {
    console.error("GET users leaderboard error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
