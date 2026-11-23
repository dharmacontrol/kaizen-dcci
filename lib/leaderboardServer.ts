import mongoose, { type PipelineStage } from "mongoose";
import PointLog from "@/models/PointLog";
import Suggestion from "@/models/Suggestion";
import { LEGACY_CATEGORIES } from "@/lib/suggestionConstants";

export interface LeaderboardSuggestionFilters {
  workType: string;
  category: string;
}

export function normalizeWorkTypeFilter(raw?: string | null): string {
  if (raw === "Office" || raw === "Non-Office") {
    return raw;
  }
  return "all";
}

export function normalizeCategoryFilter(raw?: string | null): string {
  if (!raw || raw === "all") {
    return "all";
  }
  return raw;
}

export function buildSuggestionCategoryCondition(
  category: string
): Record<string, unknown> | null {
  if (category === "all") return null;
  if (category === "legacy") {
    return { $in: [...LEGACY_CATEGORIES] };
  }
  return category as unknown as Record<string, unknown>;
}

export function buildSuggestionMatch(params: {
  startDate: Date | null;
  endDate: Date | null;
  workType: string;
  category: string;
  extra?: Record<string, unknown>;
}): Record<string, unknown> {
  const { startDate, endDate, workType, category, extra } = params;
  const match: Record<string, unknown> = {
    status: { $ne: "Draft" },
    ...(extra ?? {}),
  };

  if (startDate && endDate) {
    match.$or = [
      { submittedAt: { $gte: startDate, $lte: endDate } },
      {
        submittedAt: { $exists: false },
        createdAt: { $gte: startDate, $lte: endDate },
      },
      {
        submittedAt: null,
        createdAt: { $gte: startDate, $lte: endDate },
      },
    ];
  }

  if (workType === "Office" || workType === "Non-Office") {
    match.workType = workType;
  }

  if (category === "legacy") {
    match.category = { $in: [...LEGACY_CATEGORIES] };
  } else if (category !== "all") {
    match.category = category;
  }

  return match;
}

/**
 * Aggregates PointLog points grouped by user or department, optionally filtered
 * by period list and joined Suggestion workType / category.
 */
export async function aggregatePointLogTotals(params: {
  groupBy: "user" | "department";
  periods: string[] | null;
  workType: string;
  category: string;
  scopedIds?: mongoose.Types.ObjectId[];
}): Promise<Map<string, number>> {
  const { groupBy, periods, workType, category, scopedIds } = params;

  if (scopedIds && scopedIds.length === 0) {
    return new Map();
  }

  const initialMatch: Record<string, unknown> = {};
  if (periods !== null) {
    initialMatch.period = { $in: periods };
  }
  if (scopedIds && scopedIds.length > 0) {
    initialMatch[groupBy] = { $in: scopedIds };
  }

  const pipeline: PipelineStage[] = [];
  if (Object.keys(initialMatch).length > 0) {
    pipeline.push({ $match: initialMatch });
  }

  const needsSuggestionJoin =
    workType === "Office" ||
    workType === "Non-Office" ||
    category !== "all";

  if (needsSuggestionJoin) {
    const joinedMatch: Record<string, unknown> = {};
    if (workType === "Office" || workType === "Non-Office") {
      joinedMatch["suggestionDoc.workType"] = workType;
    }
    if (category === "legacy") {
      joinedMatch["suggestionDoc.category"] = { $in: [...LEGACY_CATEGORIES] };
    } else if (category !== "all") {
      joinedMatch["suggestionDoc.category"] = category;
    }

    pipeline.push(
      {
        $lookup: {
          from: "suggestions",
          localField: "suggestion",
          foreignField: "_id",
          as: "suggestionDoc",
        },
      },
      { $unwind: "$suggestionDoc" },
      { $match: joinedMatch }
    );
  }

  pipeline.push({
    $group: {
      _id: `$${groupBy}`,
      points: { $sum: "$points" },
    },
  });

  const rows = await PointLog.aggregate<{
    _id: mongoose.Types.ObjectId | null;
    points: number;
  }>(pipeline);

  const map = new Map<string, number>();
  for (const row of rows) {
    if (row._id) {
      map.set(String(row._id), row.points);
    }
  }
  return map;
}

export interface UserSuggestionMetricRow {
  totalSubmissions: number;
  approvedCount: number;
  totalCostImpact: number;
  avgScore: number;
}

export async function aggregateUserSuggestionMetrics(params: {
  startDate: Date | null;
  endDate: Date | null;
  workType: string;
  category: string;
  userIds: mongoose.Types.ObjectId[];
}): Promise<Map<string, UserSuggestionMetricRow>> {
  const { startDate, endDate, workType, category, userIds } = params;
  if (userIds.length === 0) {
    return new Map();
  }

  const match = buildSuggestionMatch({
    startDate,
    endDate,
    workType,
    category,
    extra: { author: { $in: userIds } },
  });

  const approvedScoreExpr = {
    $add: [
      { $ifNull: ["$assessment.original", 0] },
      { $ifNull: ["$assessment.hoshinKanri", 0] },
      { $ifNull: ["$assessment.yokoten", 0] },
      { $ifNull: ["$assessment.sqcdmpe.safety", 0] },
      { $ifNull: ["$assessment.sqcdmpe.quality", 0] },
      { $ifNull: ["$assessment.sqcdmpe.cost", 0] },
      { $ifNull: ["$assessment.sqcdmpe.delivery", 0] },
      { $ifNull: ["$assessment.sqcdmpe.morale", 0] },
      { $ifNull: ["$assessment.sqcdmpe.productivity", 0] },
      { $ifNull: ["$assessment.sqcdmpe.environment", 0] },
      { $ifNull: ["$assessment.sqcdmpe.peopleDevelopment", 0] },
    ],
  };

  const rows = await Suggestion.aggregate<{
    _id: mongoose.Types.ObjectId | null;
    totalSubmissions: number;
    approvedCount: number;
    totalCostImpact: number;
    approvedScoreSum: number;
  }>([
    { $match: match },
    {
      $group: {
        _id: "$author",
        totalSubmissions: { $sum: 1 },
        approvedCount: {
          $sum: { $cond: [{ $eq: ["$status", "Approved"] }, 1, 0] },
        },
        totalCostImpact: {
          $sum: {
            $cond: [
              { $eq: ["$status", "Approved"] },
              { $ifNull: ["$costImpact", 0] },
              0,
            ],
          },
        },
        approvedScoreSum: {
          $sum: {
            $cond: [{ $eq: ["$status", "Approved"] }, approvedScoreExpr, 0],
          },
        },
      },
    },
  ]);

  const map = new Map<string, UserSuggestionMetricRow>();
  for (const row of rows) {
    if (!row._id) continue;
    const avgScore =
      row.approvedCount > 0
        ? Math.round((row.approvedScoreSum / row.approvedCount) * 10) / 10
        : 0;
    map.set(String(row._id), {
      totalSubmissions: row.totalSubmissions,
      approvedCount: row.approvedCount,
      totalCostImpact: row.totalCostImpact,
      avgScore,
    });
  }
  return map;
}

export interface DepartmentSuggestionMetricRow {
  totalSubmissions: number;
  approvedCount: number;
  totalCostImpact: number;
  activeContributors: number;
  topCategory: string | null;
}

export async function aggregateDepartmentSuggestionMetrics(params: {
  startDate: Date | null;
  endDate: Date | null;
  workType: string;
  category: string;
}): Promise<Map<string, DepartmentSuggestionMetricRow>> {
  const { startDate, endDate, workType, category } = params;

  const match = buildSuggestionMatch({
    startDate,
    endDate,
    workType,
    category,
    extra: { department: { $exists: true, $ne: null } },
  });

  const [metricRows, topCategoryRows] = await Promise.all([
    Suggestion.aggregate<{
      _id: mongoose.Types.ObjectId | null;
      totalSubmissions: number;
      approvedCount: number;
      totalCostImpact: number;
      activeAuthors: mongoose.Types.ObjectId[];
    }>([
      { $match: match },
      {
        $group: {
          _id: "$department",
          totalSubmissions: { $sum: 1 },
          approvedCount: {
            $sum: { $cond: [{ $eq: ["$status", "Approved"] }, 1, 0] },
          },
          totalCostImpact: {
            $sum: {
              $cond: [
                { $eq: ["$status", "Approved"] },
                { $ifNull: ["$costImpact", 0] },
                0,
              ],
            },
          },
          activeAuthors: { $addToSet: "$author" },
        },
      },
    ]),
    Suggestion.aggregate<{
      _id: mongoose.Types.ObjectId | null;
      topCategory: string | null;
    }>([
      {
        $match: {
          ...match,
          category:
            match.category !== undefined
              ? match.category
              : { $exists: true, $ne: null },
        },
      },
      {
        $group: {
          _id: { department: "$department", category: "$category" },
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1, "_id.category": 1 } },
      {
        $group: {
          _id: "$_id.department",
          topCategory: { $first: "$_id.category" },
        },
      },
    ]),
  ]);

  const topCategoryMap = new Map<string, string | null>();
  for (const row of topCategoryRows) {
    if (row._id) {
      topCategoryMap.set(String(row._id), row.topCategory ?? null);
    }
  }

  const map = new Map<string, DepartmentSuggestionMetricRow>();
  for (const row of metricRows) {
    if (!row._id) continue;
    const deptId = String(row._id);
    map.set(deptId, {
      totalSubmissions: row.totalSubmissions,
      approvedCount: row.approvedCount,
      totalCostImpact: row.totalCostImpact,
      activeContributors: Array.isArray(row.activeAuthors)
        ? row.activeAuthors.length
        : 0,
      topCategory: topCategoryMap.get(deptId) ?? null,
    });
  }
  return map;
}
