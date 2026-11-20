import test from "node:test";
import assert from "node:assert/strict";
import {
  resolvePeriodRanges,
  rankAndComputeDeltas,
  computeMyRankSummary,
} from "../leaderboardHelpers.ts";

test("resolvePeriodRanges computes month, quarter, year, and all-time period arrays & previous ranges", () => {
  const m = resolvePeriodRanges("month", "2026-01");
  assert.deepEqual(m.periods, ["2026-01"]);
  assert.deepEqual(m.prevPeriods, ["2025-12"]);
  assert.equal(m.startDate?.toISOString(), "2026-01-01T00:00:00.000Z");
  assert.equal(m.endDate?.toISOString(), "2026-01-31T23:59:59.999Z");

  const q = resolvePeriodRanges("quarter", "2026-Q1");
  assert.deepEqual(q.periods, ["2026-01", "2026-02", "2026-03"]);
  assert.deepEqual(q.prevPeriods, ["2025-10", "2025-11", "2025-12"]);
  assert.equal(q.startDate?.toISOString(), "2026-01-01T00:00:00.000Z");
  assert.equal(q.endDate?.toISOString(), "2026-03-31T23:59:59.999Z");

  const q4 = resolvePeriodRanges("quarter", "2026-Q4");
  assert.deepEqual(q4.periods, ["2026-10", "2026-11", "2026-12"]);
  assert.deepEqual(q4.prevPeriods, ["2026-07", "2026-08", "2026-09"]);

  const y = resolvePeriodRanges("year", "2026");
  assert.equal(y.periods?.length, 12);
  assert.equal(y.periods?.[0], "2026-01");
  assert.equal(y.periods?.[11], "2026-12");
  assert.equal(y.prevPeriods?.[0], "2025-01");
  assert.equal(y.prevPeriods?.[11], "2025-12");
  assert.equal(y.startDate?.toISOString(), "2026-01-01T00:00:00.000Z");
  assert.equal(y.endDate?.toISOString(), "2026-12-31T23:59:59.999Z");

  const all = resolvePeriodRanges("all");
  assert.equal(all.periods, null);
  assert.equal(all.prevPeriods, null);
  assert.equal(all.startDate, null);
  assert.equal(all.endDate, null);
});

test("resolvePeriodRanges falls back to provided now date when periodValue is missing or malformed", () => {
  const now = new Date("2026-11-20T05:00:00.000Z");
  const m = resolvePeriodRanges("month", "invalid", now);
  assert.deepEqual(m.periods, ["2026-11"]);
  assert.deepEqual(m.prevPeriods, ["2026-10"]);

  const q = resolvePeriodRanges("quarter", undefined, now);
  assert.deepEqual(q.periods, ["2026-10", "2026-11", "2026-12"]);

  const y = resolvePeriodRanges("year", "bad", now);
  assert.equal(y.periods?.[0], "2026-01");
});

test("rankAndComputeDeltas keeps 0-point entries, handles ties cleanly, and returns null delta for all-time", () => {
  const prev = new Map<string, number>([
    ["u1", 3],
    ["u2", 1],
  ]);
  const ranked = rankAndComputeDeltas(
    [
      { id: "u2", points: 40, approvedCount: 1, name: "Budi" },
      { id: "u1", points: 90, approvedCount: 2, name: "Ani" },
      { id: "u3", points: 0, approvedCount: 0, name: "Cici" },
    ],
    prev
  );
  assert.equal(ranked[0].id, "u1");
  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[0].rankDelta, 2);
  assert.equal(ranked[1].id, "u2");
  assert.equal(ranked[1].rank, 2);
  assert.equal(ranked[1].rankDelta, -1);
  assert.equal(ranked[2].id, "u3");
  assert.equal(ranked[2].rank, 3);
  assert.equal(ranked[2].rankDelta, null);

  // Tie-breaking by approvedCount desc, then name asc
  const tied = rankAndComputeDeltas(
    [
      { id: "a", points: 50, approvedCount: 1, name: "Zaki" },
      { id: "b", points: 50, approvedCount: 2, name: "Budi" },
      { id: "c", points: 50, approvedCount: 2, name: "Ani" },
    ],
    null
  );
  assert.deepEqual(
    tied.map((e) => ({ id: e.id, rank: e.rank })),
    [
      { id: "c", rank: 1 },
      { id: "b", rank: 2 },
      { id: "a", rank: 3 },
    ]
  );

  const allTimeRanked = rankAndComputeDeltas(
    [{ id: "u1", points: 90, approvedCount: 2, name: "Ani" }],
    null
  );
  assert.equal(allTimeRanked[0].rankDelta, null);
});

test("computeMyRankSummary calculates pointsToNext accurately", () => {
  const summary = computeMyRankSummary(
    [
      { id: "u1", rank: 1, points: 100, rankDelta: 0 },
      { id: "u2", rank: 2, points: 75, rankDelta: 1 },
    ],
    "u2"
  );
  assert.deepEqual(summary, { rank: 2, points: 75, rankDelta: 1, pointsToNext: 25 });

  const topSummary = computeMyRankSummary(
    [
      { id: "u1", rank: 1, points: 100, rankDelta: 0 },
      { id: "u2", rank: 2, points: 75, rankDelta: 1 },
    ],
    "u1"
  );
  assert.deepEqual(topSummary, { rank: 1, points: 100, rankDelta: 0, pointsToNext: null });

  assert.equal(computeMyRankSummary([], "missing"), null);
});
