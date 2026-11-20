export type LeaderboardPeriodType = "month" | "quarter" | "year" | "all";

export interface LeaderboardPeriodRange {
  label: string;
  periods: string[] | null;
  prevPeriods: string[] | null;
  startDate: Date | null;
  endDate: Date | null;
}

export interface RankableEntry {
  id: string;
  points: number;
  approvedCount: number;
  name: string;
}

export interface MyRankSummary {
  rank: number;
  points: number;
  rankDelta: number | null;
  pointsToNext: number | null;
}

function formatYearMonth(year: number, month1Based: number): string {
  return `${year}-${String(month1Based).padStart(2, "0")}`;
}

export function parseLeaderboardPeriodType(
  raw?: string | null
): LeaderboardPeriodType {
  if (raw === "month" || raw === "quarter" || raw === "year" || raw === "all") {
    return raw;
  }
  return "month";
}

/**
 * Computes UTC start/end date bounds covering a contiguous array of "YYYY-MM" periods.
 */
export function resolveDateBoundsFromPeriods(periods: string[] | null): {
  startDate: Date | null;
  endDate: Date | null;
} {
  if (!periods || periods.length === 0) {
    return { startDate: null, endDate: null };
  }

  const firstMatch = /^(\d{4})-(\d{2})$/.exec(periods[0]);
  const lastMatch = /^(\d{4})-(\d{2})$/.exec(periods[periods.length - 1]);
  if (!firstMatch || !lastMatch) {
    return { startDate: null, endDate: null };
  }

  const startYear = Number(firstMatch[1]);
  const startMonth = Number(firstMatch[2]);
  const endYear = Number(lastMatch[1]);
  const endMonth = Number(lastMatch[2]);

  return {
    startDate: new Date(Date.UTC(startYear, startMonth - 1, 1, 0, 0, 0, 0)),
    endDate: new Date(Date.UTC(endYear, endMonth, 0, 23, 59, 59, 999)),
  };
}

/**
 * Resolves current & previous period arrays, UTC date bounds, and display label
 * for monthly, quarterly, yearly, and all-time leaderboard views.
 */
export function resolvePeriodRanges(
  periodType: LeaderboardPeriodType,
  periodValue?: string,
  now: Date = new Date()
): LeaderboardPeriodRange {
  if (periodType === "all") {
    return {
      label: "All-Time",
      periods: null,
      prevPeriods: null,
      startDate: null,
      endDate: null,
    };
  }

  if (periodType === "month") {
    const match = /^(\d{4})-(\d{2})$/.exec((periodValue || "").trim());
    const parsedMonth = match ? Number(match[2]) : 0;
    const isValid = !!match && parsedMonth >= 1 && parsedMonth <= 12;

    const year = isValid ? Number(match[1]) : now.getFullYear();
    const month = isValid ? parsedMonth : now.getMonth() + 1;

    const prevYear = month === 1 ? year - 1 : year;
    const prevMonth = month === 1 ? 12 : month - 1;

    const periods = [formatYearMonth(year, month)];
    const prevPeriods = [formatYearMonth(prevYear, prevMonth)];
    const { startDate, endDate } = resolveDateBoundsFromPeriods(periods);

    const label = new Intl.DateTimeFormat("id-ID", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(startDate!);

    return {
      label,
      periods,
      prevPeriods,
      startDate,
      endDate,
    };
  }

  if (periodType === "quarter") {
    const match = /^(\d{4})-Q([1-4])$/i.exec((periodValue || "").trim());
    const year = match ? Number(match[1]) : now.getFullYear();
    const quarter = match
      ? Number(match[2])
      : Math.floor(now.getMonth() / 3) + 1;

    const startMonth = (quarter - 1) * 3 + 1;
    const periods = [0, 1, 2].map((offset) =>
      formatYearMonth(year, startMonth + offset)
    );

    const prevYear = quarter === 1 ? year - 1 : year;
    const prevQuarter = quarter === 1 ? 4 : quarter - 1;
    const prevStartMonth = (prevQuarter - 1) * 3 + 1;
    const prevPeriods = [0, 1, 2].map((offset) =>
      formatYearMonth(prevYear, prevStartMonth + offset)
    );

    const { startDate, endDate } = resolveDateBoundsFromPeriods(periods);

    return {
      label: `Q${quarter} ${year}`,
      periods,
      prevPeriods,
      startDate,
      endDate,
    };
  }

  // periodType === "year"
  const match = /^(\d{4})$/.exec((periodValue || "").trim());
  const year = match ? Number(match[1]) : now.getFullYear();

  const periods = Array.from({ length: 12 }, (_, idx) =>
    formatYearMonth(year, idx + 1)
  );
  const prevPeriods = Array.from({ length: 12 }, (_, idx) =>
    formatYearMonth(year - 1, idx + 1)
  );
  const { startDate, endDate } = resolveDateBoundsFromPeriods(periods);

  return {
    label: `Tahun ${year}`,
    periods,
    prevPeriods,
    startDate,
    endDate,
  };
}

/**
 * Sorts entries descending by points, then approvedCount, then name asc,
 * assigns 1-based rank, and computes rankDelta against previousRanks.
 */
export function rankAndComputeDeltas<T extends RankableEntry>(
  current: T[],
  previousRanks: Map<string, number> | null
): (T & { rank: number; rankDelta: number | null })[] {
  const sorted = [...current].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.approvedCount !== a.approvedCount) {
      return b.approvedCount - a.approvedCount;
    }
    return a.name.localeCompare(b.name);
  });

  return sorted.map((entry, idx) => {
    const rank = idx + 1;
    const rankDelta =
      previousRanks && previousRanks.has(entry.id)
        ? previousRanks.get(entry.id)! - rank
        : null;
    return {
      ...entry,
      rank,
      rankDelta,
    };
  });
}

/**
 * Computes the current user's rank summary card values from full ranked entries.
 */
export function computeMyRankSummary(
  entries: {
    id: string;
    rank: number;
    points: number;
    rankDelta: number | null;
  }[],
  userId: string
): MyRankSummary | null {
  const index = entries.findIndex((entry) => entry.id === userId);
  if (index === -1) {
    return null;
  }

  const entry = entries[index];
  const pointsToNext =
    index > 0 ? Math.max(0, entries[index - 1].points - entry.points) : null;

  return {
    rank: entry.rank,
    points: entry.points,
    rankDelta: entry.rankDelta,
    pointsToNext,
  };
}
