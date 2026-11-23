import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveDashboardView,
  normalizeCategoryBucket,
  normalizeWorkTypeBucket,
  bucketCategoriesForChart,
  bucketWorkTypesForChart,
  computeApprovalRate,
  computeAgeDays,
  buildLastSixMonthBuckets,
} from "../dashboardHelpers.ts";

test("resolveDashboardView maps permissions cleanly without role name strings", () => {
  assert.equal(
    resolveDashboardView({
      canManageSuggestions: false,
      canManageAllDepartments: false,
      canManageSystem: false,
    }),
    "proposer"
  );
  assert.equal(
    resolveDashboardView({
      canManageSuggestions: true,
      canManageAllDepartments: false,
      canManageSystem: false,
    }),
    "reviewer"
  );
  assert.equal(
    resolveDashboardView({
      canManageSuggestions: true,
      canManageAllDepartments: true,
      canManageSystem: false,
    }),
    "admin"
  );
  assert.equal(
    resolveDashboardView({
      canManageSuggestions: false,
      canManageAllDepartments: false,
      canManageSystem: true,
    }),
    "admin"
  );
});

test("normalizeCategoryBucket and normalizeWorkTypeBucket classify SQCDMPE, legacy, and empty values", () => {
  assert.equal(normalizeCategoryBucket("Safety"), "Safety");
  assert.equal(normalizeCategoryBucket("Productivity"), "Productivity");
  assert.equal(normalizeCategoryBucket("Safety / 5S / Lingkungan"), "Kategori Lama");
  assert.equal(normalizeCategoryBucket(null), "Kategori Lama");
  assert.equal(normalizeCategoryBucket(undefined), "Kategori Lama");
  assert.equal(normalizeCategoryBucket("Unknown Legacy"), "Kategori Lama");

  assert.equal(normalizeWorkTypeBucket("Office"), "Office");
  assert.equal(normalizeWorkTypeBucket("Non-Office"), "Non-Office");
  assert.equal(normalizeWorkTypeBucket(null), "Belum Diisi");
  assert.equal(normalizeWorkTypeBucket(""), "Belum Diisi");
  assert.equal(normalizeWorkTypeBucket(undefined), "Belum Diisi");
});

test("bucketCategoriesForChart and bucketWorkTypesForChart preserve 100% of legacy and unset counts", () => {
  const cats = bucketCategoriesForChart([
    { _id: "Safety", count: 4 },
    { _id: "Safety / 5S / Lingkungan", count: 3 },
    { _id: "Cost Down / Efisiensi Biaya Operasional", count: 2 },
  ]);
  assert.deepEqual(cats, [
    { name: "Safety", count: 4 },
    { name: "Kategori Lama", count: 5 },
  ]);

  const areas = bucketWorkTypesForChart([
    { _id: "Office", count: 2 },
    { _id: null, count: 5 },
  ]);
  assert.deepEqual(areas, [
    { name: "Office", count: 2 },
    { name: "Belum Diisi", count: 5 },
  ]);
});

test("computeApprovalRate, computeAgeDays, and buildLastSixMonthBuckets handle edge cases", () => {
  assert.equal(computeApprovalRate(0, 0), 0);
  assert.equal(computeApprovalRate(3, 4), 75);
  assert.equal(computeApprovalRate(5, 4), 100);

  const now = new Date(2026, 10, 20, 12, 0, 0); // Nov 20, 2026
  assert.equal(computeAgeDays(new Date(2026, 10, 17, 12, 0, 0), now), 3);
  assert.equal(computeAgeDays(new Date(2026, 10, 25, 12, 0, 0), now), 0);
  assert.equal(computeAgeDays("invalid-date", now), 0);

  const buckets = buildLastSixMonthBuckets(now);
  assert.equal(buckets.length, 6);
  assert.equal(buckets[0].name, "Jun 2026");
  assert.equal(buckets[5].name, "Nov 2026");

  // UTC/local boundary: 2026-11-30T20:00:00Z is 2026-12-01 03:00 in UTC+7,
  // but must resolve to the UTC Nov 2026 bucket to match MongoDB $month/$year.
  const utcBoundaryNow = new Date("2026-11-30T20:00:00.000Z");
  const utcBuckets = buildLastSixMonthBuckets(utcBoundaryNow);
  assert.equal(utcBuckets.length, 6);
  assert.equal(utcBuckets[0].name, "Jun 2026");
  assert.equal(utcBuckets[0].year, 2026);
  assert.equal(utcBuckets[0].month, 6);
  assert.equal(utcBuckets[0].startDate.toISOString(), "2026-06-01T00:00:00.000Z");
  assert.equal(utcBuckets[5].name, "Nov 2026");
  assert.equal(utcBuckets[5].year, 2026);
  assert.equal(utcBuckets[5].month, 11);
  assert.equal(utcBuckets[5].startDate.toISOString(), "2026-11-01T00:00:00.000Z");
});
