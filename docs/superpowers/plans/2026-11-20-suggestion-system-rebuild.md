# Suggestion System Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the DCCI Suggestion System with a single-page SS submission form (optional photos, `Office`/`Non-Office` `workType`, 7 `SQCDMPE` categories), reviewer notes & dynamic department-scoped permissions, an updated official Excel export template, an advanced multi-period leaderboard, and a role-aware dashboard for Proposer, Reviewer, and Admin.

**Architecture:** Evolve the existing Next.js App Router + Mongoose + NextAuth stack in place via shared domain constants (`lib/suggestionConstants.ts`), a server-side authorization helper (`lib/authz.ts`) that reads fresh role permissions & department from MongoDB, and pure tested helper modules (`lib/leaderboardHelpers.ts`, `lib/dashboardHelpers.ts`, `lib/suggestionFormValidation.ts`) consumed by API routes and modular client components. Backward compatibility with existing MongoDB documents (3 legacy categories and missing `workType`) is preserved across schemas, aggregations, charts, and Excel export without destructive DB migrations.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript 5, Mongoose 9, NextAuth 4, Tailwind CSS 4, Recharts 3, ExcelJS 4, `lucide-react`, Node.js v23.10 native `node --test` for pure TypeScript unit tests, `npx tsc --noEmit`, and `npm run build`.

**Spec:** `docs/superpowers/specs/2026-11-20-suggestion-system-rebuild-design.md`

---

## Global Constraints

- **Strict Access Scoping:** Proposers (`!canManageSuggestions`) can only read, export, download documents for, or comment on their own suggestions (`author === userId`). Reviewers (`canManageSuggestions && !canManageAllDepartments`) can only view, export, comment on, and review suggestions in their own `department` (plus their own authored suggestions). Only users with `canManageAllDepartments` (or legacy fallback `canManageSystem`) have cross-department visibility and review authority.
- **Permission-Driven, Never Role-Name Hardcoded:** All new access checks and dashboard routing must inspect `permissions` flags (`canManageSuggestions`, `canManageAllDepartments`, `canManageSystem`), never hardcoded role strings like `"Employee"` or `"Admin"`.
- **Legacy Data Compatibility:** Historical `Suggestion` records using the 3 legacy categories (`"Safety / 5S / Lingkungan"`, `"Quality / Product Improvement"`, `"Cost Down / Efisiensi Biaya Operasional"`) or missing `workType` must never error in schemas, API queries, UI filters, analytics charts, or Excel/CSV exports.
- **Photos Stay Optional:** Neither `beforeImage`, `afterImage`, nor `additionalImages` may ever be required in the form or `POST`/`PUT` APIs.
- **Keep Existing Submission Safeguards:** The single-page form must preserve `localStorage` draft auto-mirror & resume prompt, client-side image compression (`lib/compressImage.ts`), `VoiceInputButton`, monthly quota banner (`/api/suggestions/quota`, max 5 non-draft/month), and duplicate-idea detection (`/api/suggestions/similar`).
- **Node 23 Test Compatibility:** Pure helper unit tests in `lib/__tests__/*.test.ts` use Node's built-in `node:test` + `node:assert/strict` with relative `.ts` imports so `node --test lib/__tests__/*.test.ts` runs with zero new npm dependencies.

## Review Focus

1. **Existing `Role` documents missing `canManageAllDepartments`:** When `canManageAllDepartments` is `undefined` on a pre-existing DB role, `resolveEffectivePermissions` must fall back to `Boolean(permissions.canManageSystem)` so existing Admins are not locked out on deploy, while an explicit `false` always restricts. *(Tested in Task 2)*
2. **Duplicate-idea links for Proposers:** `POST /api/suggestions/similar` must return `canOpen: false` for matches the caller cannot read (`author !== userId` for a Proposer), and the form UI must render those as non-clickable text warnings instead of dead links to `/dashboard/suggestions/[id]`. *(Tested in Task 3 & Task 5)*
3. **Whitespace-only `reviewNote` on Reject/Revision:** `PATCH /api/suggestions/[id]` must reject empty or whitespace-only `reviewNote` (`"   "`) with HTTP `400` when `status` is `"Rejected"` or `"Revision"`. *(Tested in Task 2 / Task 3)*
4. **Leaderboard `"all"` period delta & zero-point entries:** `periodType === "all"` must return `rankDelta: null` (no previous period comparison), and users/departments with `0` points in a period must still appear in `entries` and `myRank`. *(Tested in Task 6)*
5. **Legacy categories & missing `workType` in charts and Excel export:** Dashboard category/area breakdowns must group legacy categories into `"Kategori Lama"` and missing `workType` into `"Belum Diisi"` so chart sums equal 100% of suggestions, and Excel export must safely handle both 7 SQCDMPE and 3 legacy categories without coordinate crashes. *(Tested in Task 4 & Task 7)*

---

## File Structure

**New Files:**
- `lib/suggestionConstants.ts` — `SQCDMPE_CATEGORIES`, `LEGACY_CATEGORIES`, `ALL_VALID_CATEGORIES`, `WORK_TYPES`, and category/workType badge helpers.
- `lib/authzHelpers.ts` — pure permission, visibility, review validation, and notification targeting helpers (tested directly by `node --test`).
- `lib/authz.ts` — DB-backed `getAuthorizedActor` plus re-exports from `lib/authzHelpers.ts`.
- `lib/documentMapping.ts` — Excel category mark (`✓`) and reviewer comment mapping helpers.
- `lib/suggestionFormValidation.ts` — pure validation & completion-checklist helpers shared by the single-page suggestion form.
- `lib/leaderboardHelpers.ts` — period range calculation (`month`/`quarter`/`year`/`all`), previous period calculation, rank/delta & participation math.
- `lib/dashboardHelpers.ts` — `resolveDashboardView(permissions)` and pure aggregation/bucketing helpers for Proposer/Reviewer/Admin metrics & legacy buckets.
- `components/dashboard/ProposerDashboard.tsx` — Proposer home view (CTA, quota progress, personal KPIs, actionable Draft/Revision list with reviewer notes, recent SS).
- `components/dashboard/ReviewerDashboard.tsx` — Department-scoped Reviewer home view (oldest pending queue with SLA age, dept KPIs, dept SQCDMPE & Office/Non-Office charts, dept top contributors, personal summary).
- `components/dashboard/AdminDashboard.tsx` — Company-wide Admin home view (global KPIs, dept comparison & backlog table, Office/Non-Office & SQCDMPE analytics, 6-month Submitted vs Approved trend, top depts/users).
- `scripts/update-excel-template.mjs` — repeatable Node script using `exceljs` to add `MORALE` and `Office / Non-Office` fields cleanly to `public/templates/FR.MI-001-26 Form Suggestion System.xlsx`.
- `lib/__tests__/suggestionConstants.test.ts`, `lib/__tests__/authz.test.ts`, `lib/__tests__/documentMapping.test.ts`, `lib/__tests__/suggestionFormValidation.test.ts`, `lib/__tests__/leaderboardHelpers.test.ts`, `lib/__tests__/dashboardHelpers.test.ts` — unit test suites runnable via `node --test`.

**Modified Files:**
- `models/Suggestion.ts` — add `workType`, `assessment.notes`, `reviewNote`, `reviewedBy`, `reviewedAt`, update `category` enum to `ALL_VALID_CATEGORIES`, add `workType` to `revisionHistory`.
- `models/Role.ts`, `types/next-auth.d.ts`, `types/profile.ts`, `lib/auth.ts`, `app/api/seed/route.ts` — add `canManageAllDepartments`.
- `app/(dashboard)/dashboard/roles/page.tsx` — add `canManageAllDepartments` toggle & preview item.
- `app/api/suggestions/route.ts` — use `getAuthorizedActor` + `buildSuggestionVisibilityQuery`, save `workType`, target new-submission notifications to dept reviewers + `canManageAllDepartments` users.
- `app/api/suggestions/[id]/route.ts` — enforce `canAccessSuggestion` on `GET`, `canReviewSuggestion` + `validateReviewDecisionPayload` on `PATCH`, save `workType` + sync `PointLog.department` on `PUT`.
- `app/api/suggestions/[id]/comments/route.ts` — enforce `canAccessSuggestion` on `POST`.
- `app/api/suggestions/counts/route.ts` — scope pending approval count by `department` when `!canManageAllDepartments`.
- `app/api/suggestions/export/route.ts` — enforce `buildSuggestionVisibilityQuery`, add `Area (Office/Non-Office)` & `Catatan Reviewer` CSV columns.
- `app/api/suggestions/similar/route.ts` — attach `canOpen` boolean to each match using `canAccessSuggestion`.
- `public/templates/FR.MI-001-26 Form Suggestion System.xlsx` & `app/api/suggestions/[id]/document/route.ts` — update template & Excel cell mapping (7 SQCDMPE + legacy fallback, `workType`, reviewer notes, `canAccessSuggestion` guard).
- `components/suggestions/SuggestionWizard.tsx` — refactor from 5-step wizard to 1-page responsive form with `workType`, 7 SQCDMPE pills, live counters, optional photos, sticky checklist, and non-clickable duplicate warnings when `!canOpen`.
- `app/(dashboard)/dashboard/suggestions/create/page.tsx` & `app/(dashboard)/dashboard/suggestions/[id]/edit/page.tsx` — pass `workType` in `FormData` & initial data.
- `app/(dashboard)/dashboard/suggestions/page.tsx` & `app/(dashboard)/dashboard/approvals/page.tsx` — activate search, dept, `workType`, and `SQCDMPE` filters + badges.
- `app/(dashboard)/dashboard/suggestions/[id]/page.tsx` — display `workType` & reviewer notes, dept-guard reviewer panel, add **Minta Revisi** & **Tolak Ide** note modals + **Catatan Reviewer** textarea in rubric modal.
- `app/api/leaderboard/route.ts`, `app/api/leaderboard/users/route.ts`, `app/(dashboard)/dashboard/leaderboard/page.tsx` — multi-period, multi-filter, `My Rank`, `rankDelta`, `profilePicture`, full table, dept participation.
- `app/api/dashboard/stats/route.ts`, `app/api/analytics/route.ts`, `app/(dashboard)/dashboard/page.tsx` — role-scoped API payloads + 3-persona dashboard rendering.

---

### Task 1: Shared Suggestion Constants, Schema Updates & Role Permission Field

**Files:**
- Create: `lib/suggestionConstants.ts`
- Modify: `models/Suggestion.ts:3-159`
- Modify: `models/Role.ts:3-46`
- Modify: `types/next-auth.d.ts:10-20`
- Modify: `types/profile.ts:1-25`
- Modify: `lib/auth.ts:52-70`
- Modify: `app/api/seed/route.ts:22-59`
- Test: `lib/__tests__/suggestionConstants.test.ts`

**Interfaces:**
- Produces in `lib/suggestionConstants.ts`:
  - `SQCDMPE_CATEGORIES`, `LEGACY_CATEGORIES`, `ALL_VALID_CATEGORIES`, `WORK_TYPES`
  - `export type SqcdmpeCategory = (typeof SQCDMPE_CATEGORIES)[number]`
  - `export type SuggestionCategory = (typeof ALL_VALID_CATEGORIES)[number]`
  - `export type WorkType = (typeof WORK_TYPES)[number]`
  - `export function isLegacyCategory(category?: string | null): boolean`
  - `export function isCostCategory(category?: string | null): boolean`
  - `export function getCategoryMeta(category?: string | null): { label: string; shortLabel: string; badgeClass: string; isLegacy: boolean }`

- [ ] **Step 1: Write the failing test in `lib/__tests__/suggestionConstants.test.ts`**

```ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  SQCDMPE_CATEGORIES,
  LEGACY_CATEGORIES,
  ALL_VALID_CATEGORIES,
  WORK_TYPES,
  isLegacyCategory,
  isCostCategory,
  getCategoryMeta,
} from "../suggestionConstants.ts";

test("SQCDMPE_CATEGORIES has exact 7 categories and WORK_TYPES has Office & Non-Office", () => {
  assert.deepEqual([...SQCDMPE_CATEGORIES], [
    "Safety",
    "Quality",
    "Cost",
    "Delivery",
    "Morale",
    "Productivity",
    "Environment",
  ]);
  assert.deepEqual([...WORK_TYPES], ["Office", "Non-Office"]);
  assert.equal(ALL_VALID_CATEGORIES.length, SQCDMPE_CATEGORIES.length + LEGACY_CATEGORIES.length);
});

test("isLegacyCategory, isCostCategory, and getCategoryMeta handle SQCDMPE, legacy, and empty values", () => {
  assert.equal(isLegacyCategory("Safety / 5S / Lingkungan"), true);
  assert.equal(isLegacyCategory("Safety"), false);
  assert.equal(isCostCategory("Cost"), true);
  assert.equal(isCostCategory("Cost Down / Efisiensi Biaya Operasional"), true);
  assert.equal(isCostCategory("Quality"), false);
  assert.equal(getCategoryMeta("Morale").shortLabel, "Morale");
  assert.equal(getCategoryMeta(undefined).shortLabel, "Lainnya");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test lib/__tests__/suggestionConstants.test.ts`  
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `../suggestionConstants.ts`.

- [ ] **Step 3: Create `lib/suggestionConstants.ts` and update models/types/auth/seed**

1. Create `lib/suggestionConstants.ts` exporting `SQCDMPE_CATEGORIES`, `LEGACY_CATEGORIES`, `ALL_VALID_CATEGORIES`, `WORK_TYPES`, `isLegacyCategory`, `isCostCategory`, and `getCategoryMeta` (using static Tailwind badge classes for each of the 7 SQCDMPE categories plus neutral slate styling for legacy/empty).
2. Update `models/Suggestion.ts`:
   - Import `ALL_VALID_CATEGORIES`, `SuggestionCategory`, `WORK_TYPES`, `WorkType` from `@/lib/suggestionConstants`.
   - Add `workType?: WorkType` (`enum: [...WORK_TYPES]`) on `ISuggestion`, `SuggestionSchema`, and `revisionHistory`.
   - Update `category` on `ISuggestion`, `SuggestionSchema`, and `revisionHistory` to use `enum: [...ALL_VALID_CATEGORIES]`.
   - Add `notes?: string` inside `assessment`, plus top-level `reviewNote?: string`, `reviewedBy?: mongoose.Types.ObjectId` (`ref: "User"`), and `reviewedAt?: Date`.
3. Update `models/Role.ts`, `types/next-auth.d.ts`, `types/profile.ts` (read `types/profile.ts` first to match exact shape), and `lib/auth.ts`:
   - Add `canManageAllDepartments: boolean` (schema default `false`; in `lib/auth.ts` `permissions` object: `role?.permissions?.canManageAllDepartments ?? Boolean(role?.permissions?.canManageSystem)`).
4. Update `app/api/seed/route.ts`:
   - Set `canManageAllDepartments: true`, `canManageSystem: true`, `canManageNews: true` on `Admin SS`; set `canManageAllDepartments: false` on `Reviewer` and `Proposer`.

- [ ] **Step 4: Run test and TypeScript check**

Run: `node --test lib/__tests__/suggestionConstants.test.ts && npx tsc --noEmit`  
Expected: Test PASS, `tsc --noEmit` exits 0.

- [ ] **Step 5: Commit**

```bash
git add lib/suggestionConstants.ts lib/__tests__/suggestionConstants.test.ts models/Suggestion.ts models/Role.ts types/next-auth.d.ts types/profile.ts lib/auth.ts app/api/seed/route.ts
git commit -m "feat: add SQCDMPE constants, workType, review notes, and canManageAllDepartments schema"
```

---

### Task 2: Server Authorization Helper (`lib/authz.ts`) & Dynamic Role Permissions UI

**Files:**
- Create: `lib/authz.ts`
- Modify: `app/(dashboard)/dashboard/roles/page.tsx:6-24,73-91,310-366,515-585`
- Test: `lib/__tests__/authz.test.ts`

**Interfaces:**
- Produces in `lib/authz.ts`:
  - `export interface EffectivePermissions` (all 9 boolean flags including `canManageAllDepartments`)
  - `export interface AuthorizedActor { userId: string; departmentId: string; roleName: string; permissions: EffectivePermissions }`
  - `export function resolveEffectivePermissions(raw?: Partial<EffectivePermissions> | null): EffectivePermissions`
  - `export function canAccessSuggestion(actor: AuthorizedActor, suggestion: { status?: string; author?: any; department?: any }): boolean`
  - `export function canReviewSuggestion(actor: AuthorizedActor, suggestion: { department?: any }): boolean`
  - `export function buildSuggestionVisibilityQuery(actor: AuthorizedActor): Record<string, any>`
  - `export function validateReviewDecisionPayload(body: { status?: string; reviewNote?: string; assessment?: { notes?: string } }): { ok: true; status: "Approved" | "Rejected" | "Revision"; normalizedNote: string } | { ok: false; error: string }`
  - `export async function getAuthorizedActor(session: { user?: { id?: string } } | null): Promise<AuthorizedActor | null>`

- [ ] **Step 1: Write the failing test in `lib/__tests__/authz.test.ts`**

```ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveEffectivePermissions,
  canAccessSuggestion,
  canReviewSuggestion,
  buildSuggestionVisibilityQuery,
  validateReviewDecisionPayload,
  type AuthorizedActor,
} from "../authzHelpers.ts";
// Note: pure functions live in lib/authzHelpers.ts (no DB imports) and are re-exported by lib/authz.ts so node --test runs cleanly without Mongoose.

const makeActor = (overrides: Partial<AuthorizedActor> = {}): AuthorizedActor => ({
  userId: "u1",
  departmentId: "deptA",
  roleName: "Reviewer",
  permissions: resolveEffectivePermissions({
    canViewDashboard: true,
    canViewSuggestions: true,
    canCreateSuggestions: true,
    canManageSuggestions: true,
    canManageAllDepartments: false,
  }),
  ...overrides,
});

test("resolveEffectivePermissions falls back canManageAllDepartments to canManageSystem only when undefined", () => {
  assert.equal(resolveEffectivePermissions({ canManageSystem: true }).canManageAllDepartments, true);
  assert.equal(resolveEffectivePermissions({ canManageSystem: true, canManageAllDepartments: false }).canManageAllDepartments, false);
  assert.equal(resolveEffectivePermissions({ canManageSuggestions: true }).canManageAllDepartments, false);
});

test("Proposer strict visibility: only own suggestions", () => {
  const proposer = makeActor({
    roleName: "Proposer",
    permissions: resolveEffectivePermissions({ canViewSuggestions: true, canCreateSuggestions: true }),
  });
  assert.equal(canAccessSuggestion(proposer, { status: "Pending", author: "u1", department: "deptA" }), true);
  assert.equal(canAccessSuggestion(proposer, { status: "Approved", author: "u2", department: "deptA" }), false);
  assert.deepEqual(buildSuggestionVisibilityQuery(proposer), { author: "u1" });
});

test("Dept Reviewer visibility and review authority are strictly scoped to own department", () => {
  const reviewer = makeActor();
  assert.equal(canAccessSuggestion(reviewer, { status: "Draft", author: "u2", department: "deptA" }), false);
  assert.equal(canAccessSuggestion(reviewer, { status: "Pending", author: "u2", department: "deptA" }), true);
  assert.equal(canAccessSuggestion(reviewer, { status: "Pending", author: "u2", department: "deptB" }), false);
  assert.equal(canAccessSuggestion(reviewer, { status: "Pending", author: "u1", department: "deptB" }), true);
  assert.equal(canReviewSuggestion(reviewer, { department: "deptA" }), true);
  assert.equal(canReviewSuggestion(reviewer, { department: "deptB" }), false);
});

test("Admin with canManageAllDepartments can access and review any non-draft department", () => {
  const admin = makeActor({
    roleName: "Admin SS",
    permissions: resolveEffectivePermissions({ canManageSuggestions: true, canManageAllDepartments: true }),
  });
  assert.equal(canAccessSuggestion(admin, { status: "Pending", author: "u2", department: "deptB" }), true);
  assert.equal(canAccessSuggestion(admin, { status: "Draft", author: "u2", department: "deptB" }), false);
  assert.equal(canReviewSuggestion(admin, { department: "deptB" }), true);
});

test("validateReviewDecisionPayload requires non-whitespace reviewNote for Rejected and Revision", () => {
  assert.equal(validateReviewDecisionPayload({ status: "Rejected", reviewNote: "   " }).ok, false);
  assert.equal(validateReviewDecisionPayload({ status: "Revision", reviewNote: "" }).ok, false);
  assert.deepEqual(
    validateReviewDecisionPayload({ status: "Revision", reviewNote: "  Lengkapi data biaya  " }),
    { ok: true, status: "Revision", normalizedNote: "Lengkapi data biaya" }
  );
  assert.deepEqual(
    validateReviewDecisionPayload({ status: "Approved", assessment: { notes: " Bagus sekali " } }),
    { ok: true, status: "Approved", normalizedNote: "Bagus sekali" }
  );
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test lib/__tests__/authz.test.ts`  
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `../authzHelpers.ts`.

- [ ] **Step 3: Implement `lib/authzHelpers.ts`, `lib/authz.ts`, and update `roles/page.tsx`**

1. Create `lib/authzHelpers.ts` with pure types & functions (`resolveEffectivePermissions`, `extractId`, `canAccessSuggestion`, `canReviewSuggestion`, `buildSuggestionVisibilityQuery`, `validateReviewDecisionPayload`).
2. Create `lib/authz.ts` re-exporting all helpers from `./authzHelpers` and adding `getAuthorizedActor(session)`: connects to DB, loads `User.findById(session.user.id).populate("role", "name permissions").lean()`, resolves `permissions` via `resolveEffectivePermissions(role?.permissions)` and `departmentId = user.department?.toString() || ""`.
3. Update `app/(dashboard)/dashboard/roles/page.tsx`:
   - Add `canManageAllDepartments: boolean` to `RolePermissions` interface and `handleAddClick` initial state (`false`), plus safe normalization in `handleEditClick` (`canManageAllDepartments: role.permissions?.canManageAllDepartments ?? Boolean(role.permissions?.canManageSystem)`).
   - Add preview row and edit toggle for **"Kelola / Nilai Semua Departemen"** (`canManageAllDepartments`) under Modul Suggestion, explaining that without it, reviewers are restricted to their own department.

- [ ] **Step 4: Run test and TypeScript check**

Run: `node --test lib/__tests__/authz.test.ts && npx tsc --noEmit`  
Expected: All 5 tests PASS, `tsc --noEmit` exits 0.

- [ ] **Step 5: Commit**

```bash
git add lib/authzHelpers.ts lib/authz.ts lib/__tests__/authz.test.ts app/(dashboard)/dashboard/roles/page.tsx
git commit -m "feat: add server authz helpers and canManageAllDepartments toggle in roles UI"
```

---

### Task 3: Enforce Strict Scoping, `workType`, Review Notes & Notification Filtering Across Suggestion APIs

**Files:**
- Modify: `app/api/suggestions/route.ts:14-231`
- Modify: `app/api/suggestions/[id]/route.ts:18-460`
- Modify: `app/api/suggestions/[id]/comments/route.ts:9-61`
- Modify: `app/api/suggestions/counts/route.ts:7-21`
- Modify: `app/api/suggestions/export/route.ts:7-62`
- Modify: `app/api/suggestions/similar/route.ts:7-50`
- Modify: `lib/suggestionSimilarity.ts:46-92`

**Interfaces:**
- Consumes: `getAuthorizedActor`, `buildSuggestionVisibilityQuery`, `canAccessSuggestion`, `canReviewSuggestion`, `validateReviewDecisionPayload` from `@/lib/authz`, `ALL_VALID_CATEGORIES`, `WORK_TYPES` from `@/lib/suggestionConstants`.
- Produces:
  - `POST /api/suggestions` & `PUT /api/suggestions/[id]`: validates `workType` (`"Office" | "Non-Office"`) & `category` (`ALL_VALID_CATEGORIES`) on `Pending`, persists `workType`, updates `revisionHistory.workType` + `PointLog.department` on `Revision -> Pending`, and sends new-suggestion notifications only to users with `canManageSuggestions` whose role has `canManageAllDepartments` (or `canManageSystem` when unset) OR whose `department` matches `suggestion.department`.
  - `PATCH /api/suggestions/[id]`: enforces `canReviewSuggestion`, validates `reviewNote` via `validateReviewDecisionPayload`, saves `assessment.notes`, `reviewNote`, `reviewedBy`, `reviewedAt`, and includes `reviewNote` excerpt in author `Notification`.
  - `POST /api/suggestions/similar`: returns `matches: { _id: string; title: string; score: number; canOpen: boolean }[]`.

- [ ] **Step 1: Write unit test for department-targeted notification & `canOpen` matching logic (or extend `lib/__tests__/authz.test.ts`)**

Add tests in `lib/__tests__/authz.test.ts` for `shouldNotifyManagerForDepartment(manager, suggestionDepartmentId)` and `canOpenSimilarSuggestion(actor, candidate)` (verifying Proposer gets `canOpen: false` on a colleague's match and `canOpen: true` on their own match, and Reviewer gets `canOpen: true` on same-dept matches).

- [ ] **Step 2: Run test to verify new assertions fail**

Run: `node --test lib/__tests__/authz.test.ts`  
Expected: FAIL because `shouldNotifyManagerForDepartment` is not yet exported.

- [ ] **Step 3: Implement helper functions & update all 6 suggestion API routes**

1. Add `shouldNotifyManagerForDepartment(manager: { department?: any; permissions?: Partial<EffectivePermissions> }, suggestionDepartmentId: string): boolean` to `lib/authzHelpers.ts`.
2. Update `app/api/suggestions/route.ts`:
   - `GET`: use `getAuthorizedActor(session)` + `buildSuggestionVisibilityQuery(actor)` (replacing `session.user.role === "Employee"`).
   - `POST`: read `workType` from `formData`; when `status === "Pending"`, require valid `category` in `ALL_VALID_CATEGORIES` and `workType` in `WORK_TYPES`; persist `workType`; filter notified managers using `shouldNotifyManagerForDepartment` (populate `role` & include `department`).
3. Update `app/api/suggestions/[id]/route.ts`:
   - `GET`: use `getAuthorizedActor(session)` + `canAccessSuggestion(actor, suggestion)` (`403` on false); populate `reviewedBy` (`"name role"`).
   - `PATCH`: use `getAuthorizedActor(session)` + `canReviewSuggestion(actor, suggestion)` (`403`: `"Anda hanya dapat menilai suggestion dari departemen Anda sendiri."`), validate payload with `validateReviewDecisionPayload`, save `assessment` (including `notes`), `reviewNote`, `reviewedBy`, `reviewedAt`, and include `reviewNote` in Notification message when non-empty.
   - `PUT`: parse & validate `workType` and `category` (`ALL_VALID_CATEGORIES` on `Pending`); update `workType` across all 3 branches (`Draft->Draft`, `Draft->Pending`, `Revision->Pending`), push `workType` to `revisionHistory`, sync `PointLog.updateMany({ suggestion: suggestion._id, type: "Submission" }, { $set: { department: departmentId } })` if `department` changed on `Revision->Pending`, and scope `Draft->Pending` manager notifications via `shouldNotifyManagerForDepartment`.
4. Update `app/api/suggestions/[id]/comments/route.ts`:
   - Enforce `canAccessSuggestion(actor, suggestion)` (`403` if false).
5. Update `app/api/suggestions/counts/route.ts`:
   - Use `getAuthorizedActor(session)`; if `!actor.permissions.canManageSuggestions` return `0`; if `!actor.permissions.canManageAllDepartments`, count `{ status: "Pending", department: actor.departmentId }`.
6. Update `app/api/suggestions/export/route.ts`:
   - Use `getAuthorizedActor(session)` + `buildSuggestionVisibilityQuery(actor)`; add `Area` (`workType`) and `Catatan Reviewer` (`reviewNote`) columns to CSV with proper CSV quote-escaping.
7. Update `lib/suggestionSimilarity.ts` & `app/api/suggestions/similar/route.ts`:
   - Select `author department status` on candidate matches in `findSimilarSuggestions` and return `{ _id, title, score, canOpen }` in `POST /api/suggestions/similar` using `canAccessSuggestion(actor, candidate)` (stripping internal `author`/`department` from response).

- [ ] **Step 4: Run tests and TypeScript check**

Run: `node --test lib/__tests__/authz.test.ts && npx tsc --noEmit`  
Expected: All tests PASS, `tsc --noEmit` exits 0.

- [ ] **Step 5: Commit**

```bash
git add lib/authzHelpers.ts lib/__tests__/authz.test.ts lib/suggestionSimilarity.ts app/api/suggestions/
git commit -m "feat: enforce strict department/proposer access scoping, workType, and review notes in suggestion APIs"
```

---

### Task 4: Update Official Excel Template & Document Export (`document/route.ts`)

**Files:**
- Create: `scripts/update-excel-template.mjs`
- Modify: `public/templates/FR.MI-001-26 Form Suggestion System.xlsx`
- Modify: `app/api/suggestions/[id]/document/route.ts:1-235`
- Test: `lib/__tests__/documentMapping.test.ts`

**Interfaces:**
- Produces pure mapping helpers in `lib/documentMapping.ts` (consumed by `app/api/suggestions/[id]/document/route.ts` and tested by `documentMapping.test.ts`):
  - `export function resolveExcelCategoryMark(category?: string | null): { cell: string; markText: string } | null`
  - `export function resolveReviewerCommentText(suggestion: { reviewNote?: string; assessment?: { notes?: string } }): string`

- [ ] **Step 1: Inspect the exact layout of `FR.MI-001-26 Form Suggestion System.xlsx` using an `exceljs` one-liner and write failing test `lib/__tests__/documentMapping.test.ts`**

First run a read-only node command with `exceljs` to print rows 5–17 and 40–55 (cell values & merges) of `public/templates/FR.MI-001-26 Form Suggestion System.xlsx` so `update-excel-template.mjs` targets exact cells without corrupting merges or formatting.

Then write `lib/__tests__/documentMapping.test.ts`:
```ts
import test from "node:test";
import assert from "node:assert/strict";
import { resolveExcelCategoryMark, resolveReviewerCommentText } from "../documentMapping.ts";

test("resolveExcelCategoryMark maps all 7 SQCDMPE and 3 legacy categories without returning null", () => {
  const categories = [
    "Safety",
    "Quality",
    "Cost",
    "Delivery",
    "Morale",
    "Productivity",
    "Environment",
    "Safety / 5S / Lingkungan",
    "Quality / Product Improvement",
    "Cost Down / Efisiensi Biaya Operasional",
  ];
  for (const cat of categories) {
    const res = resolveExcelCategoryMark(cat);
    assert.ok(res && res.cell && res.markText.includes("✓"), `Missing mapping for ${cat}`);
  }
  assert.equal(resolveExcelCategoryMark("Morale")?.markText, "✓ MORALE");
  assert.equal(resolveExcelCategoryMark(undefined), null);
});

test("resolveReviewerCommentText prefers reviewNote and falls back to assessment.notes", () => {
  assert.equal(resolveReviewerCommentText({ reviewNote: "  Mantap  " }), "Mantap");
  assert.equal(resolveReviewerCommentText({ assessment: { notes: "Catatan rubrik" } }), "Catatan rubrik");
  assert.equal(resolveReviewerCommentText({}), "-");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test lib/__tests__/documentMapping.test.ts`  
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `../documentMapping.ts`.

- [ ] **Step 3: Update the `.xlsx` template via `scripts/update-excel-template.mjs`, implement `lib/documentMapping.ts`, and update `app/api/suggestions/[id]/document/route.ts`**

1. Write and run `scripts/update-excel-template.mjs` using `exceljs` to cleanly update `public/templates/FR.MI-001-26 Form Suggestion System.xlsx`:
   - Add `MORALE` to Row 7 (e.g., splitting or adding an adjacent header cell alongside existing `E7/G7/I7/K7/M7/P7` while preserving merges, borders, fonts, and alignments).
   - Add an `Area Kerja (Office / Non-Office)` label + value cell in the header metadata block (near `D11:K12` / `K13` or adjacent empty header row).
   - Verify the updated `.xlsx` opens cleanly with `exceljs` and print its new Row 7 & header cell addresses.
2. Implement `lib/documentMapping.ts` matching the verified cell coordinates in the updated `.xlsx` template.
3. Update `app/api/suggestions/[id]/document/route.ts`:
   - Add `getAuthorizedActor(session)` + `canAccessSuggestion(actor, suggestion)` guard (`403` if unauthorized).
   - Use `resolveExcelCategoryMark(suggestion.category)` for Row 7, write `suggestion.workType || "-"` into the new `Area Kerja` cell, and write `resolveReviewerCommentText(suggestion)` into the `"Komentar Penilai : "` cell (`J48` or verified coordinate).

- [ ] **Step 4: Run test, verify Excel generation script, and run `tsc --noEmit`**

Run: `node --test lib/__tests__/documentMapping.test.ts && npx tsc --noEmit`  
Expected: Test PASS, `tsc --noEmit` exits 0.

- [ ] **Step 5: Commit**

```bash
git add scripts/update-excel-template.mjs "public/templates/FR.MI-001-26 Form Suggestion System.xlsx" lib/documentMapping.ts lib/__tests__/documentMapping.test.ts app/api/suggestions/[id]/document/route.ts
git commit -m "feat: add MORALE and workType to Excel template and enforce access in document export"
```

---

### Task 5: Single-Page Suggestion Form, Review Note Modals, & List/Approvals UI Overhaul

**Files:**
- Create: `lib/suggestionFormValidation.ts`
- Modify: `components/suggestions/SuggestionWizard.tsx:1-1849`
- Modify: `app/(dashboard)/dashboard/suggestions/create/page.tsx:1-293`
- Modify: `app/(dashboard)/dashboard/suggestions/[id]/edit/page.tsx:1-245`
- Modify: `app/(dashboard)/dashboard/suggestions/page.tsx:1-199`
- Modify: `app/(dashboard)/dashboard/approvals/page.tsx:1-140`
- Modify: `app/(dashboard)/dashboard/suggestions/[id]/page.tsx:1-925`
- Test: `lib/__tests__/suggestionFormValidation.test.ts`

**Interfaces:**
- Produces in `lib/suggestionFormValidation.ts`:
  - `export interface SinglePageSuggestionFormData` (`title`, `workType`, `category`, `department`, `problem`, `solution`, `costEffectiveExplanation`, `costEffectiveNominal`, `beforeImage`, `afterImage`, `additionalImages`)
  - `export const MIN_PROBLEM_SOLUTION_LENGTH = 50`
  - `export function getSuggestionChecklist(data: SinglePageSuggestionFormData): { key: string; label: string; done: boolean }[]`
  - `export function isFormReadyToSubmit(data: SinglePageSuggestionFormData): boolean`
  - `export function getFieldValidationError(field: string, data: SinglePageSuggestionFormData): string | null`
- Consumes in `SuggestionWizard.tsx` (keep exported symbol names `SuggestionFormData` & `SuggestionWizardProps` so imports stay clean):
  - `SQCDMPE_CATEGORIES`, `WORK_TYPES`, `getCategoryMeta` from `@/lib/suggestionConstants`.

- [ ] **Step 1: Write the failing test in `lib/__tests__/suggestionFormValidation.test.ts`**

```ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  getSuggestionChecklist,
  isFormReadyToSubmit,
  getFieldValidationError,
  type SinglePageSuggestionFormData,
} from "../suggestionFormValidation.ts";

const validData: SinglePageSuggestionFormData = {
  title: "Perbaikan Rak Komponen",
  workType: "Non-Office",
  category: "Safety",
  department: "dept1",
  problem: "A".repeat(50),
  solution: "B".repeat(50),
  costEffectiveExplanation: "",
  costEffectiveNominal: "",
  beforeImage: null,
  afterImage: null,
  additionalImages: [],
};

test("isFormReadyToSubmit returns true without any photos or cost fields", () => {
  assert.equal(isFormReadyToSubmit(validData), true);
  assert.equal(getSuggestionChecklist(validData).every((item) => item.done), true);
});

test("isFormReadyToSubmit requires workType, category, department, title, and >= 50 char problem & solution", () => {
  assert.equal(isFormReadyToSubmit({ ...validData, workType: "" }), false);
  assert.equal(isFormReadyToSubmit({ ...validData, problem: "Terlalu pendek" }), false);
  assert.ok(getFieldValidationError("workType", { ...validData, workType: "" }));
  assert.ok(getFieldValidationError("problem", { ...validData, problem: "Pendek" }));
  assert.equal(getFieldValidationError("costEffectiveNominal", validData), null);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test lib/__tests__/suggestionFormValidation.test.ts`  
Expected: FAIL with `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implement `lib/suggestionFormValidation.ts`, refactor `SuggestionWizard.tsx` to 1 page, and upgrade list/approvals/detail pages**

1. Create `lib/suggestionFormValidation.ts` implementing the checklist, `isFormReadyToSubmit`, and `getFieldValidationError`.
2. Update `components/suggestions/SuggestionWizard.tsx`:
   - Add `workType: string` (`"Office" | "Non-Office" | ""`) to `SuggestionFormData`, `EMPTY_FORM_DATA`, `createFormData`, and `StoredDraftFields` (`localStorage` mirror).
   - Remove the 5-step stepper state/transitions and render a clean **2-column responsive single-page form** (`lg:grid-cols-12`: 8 cols main sections + 4 cols sticky summary/checklist/submit sidebar on desktop, bottom action bar on mobile):
     - **Section 1 (Informasi Dasar):** Judul (+ `VoiceInputButton`), **Area Kerja** (`Office` / `Non-Office` toggle cards), **Departemen**, **Kategori Improvement** (7 `SQCDMPE` cards/pills; if editing a legacy SS whose `category` is one of the 3 legacy strings, show a clear notice prompting selection or keeping compatibility).
     - **Section 2 (Kondisi Saat Ini & Solusi):** Masalah + Solusi textareas with `VoiceInputButton`, live 50-char progress indicator, and debounced auto-check of `/api/suggestions/similar` when `department` + (`title.length >= 6 || problem.length >= 20`) are present. Render duplicate matches as clickable `<Link>` only when `match.canOpen` is true, otherwise render plain warning text (`"Ide serupa sudah ada di departemen ini"`).
     - **Section 3 (Dampak & Efisiensi Biaya — Opsional):** Explanation + nominal (`Rp`).
     - **Section 4 (Dokumentasi Foto — Opsional):** Clear `"Opsional"` badge, Before / After / up to 3 Additional image slots with `compressImageFile` + `capture="environment"` preserved.
     - **Sticky Sidebar / Action Panel:** Live `getSuggestionChecklist` items, Quota Banner, `Simpan Draft` button (`mode === "create"`, disabled while `savingDraft`), and `Kirim Usulan` / `Kirim Revisi` button.
3. Update `create/page.tsx` and `edit/page.tsx`:
   - Append `workType` in `buildSuggestionFormData` and `buildResubmitFormData`; include `workType: doc.workType ?? ""` in `edit/page.tsx`'s `initialData`.
4. Update `app/(dashboard)/dashboard/suggestions/page.tsx` and `app/(dashboard)/dashboard/approvals/page.tsx`:
   - Wire up live client-side search (ID, title, author name, NIK), Department filter (fetched from `/api/departments`), `Area` filter (`All` / `Office` / `Non-Office`), and `Kategori` filter (`7 SQCDMPE` + `"Kategori Lama"`), and render `workType` + `getCategoryMeta(category)` badges cleanly.
5. Update `app/(dashboard)/dashboard/suggestions/[id]/page.tsx`:
   - Display `workType` badge & `SQCDMPE` category badge in the top metadata grid.
   - Display **Catatan Reviewer** (with `reviewedBy?.name` and `reviewedAt`) inside the Approved Assessment card and inside a prominent status banner when `Revision` or `Rejected`.
   - In the **Tinjauan Reviewer** sidebar card: compute `canReviewThis = canManage && (canManageAllDepartments || suggestion.department?._id === session?.user?.department)`. When `!canReviewThis && canManage`, show a clear info notice that this SS belongs to another department. When `canReviewThis`, show 3 buttons:
     - **Setujui Ide**: opens Rubric Assessment Modal with a new **Catatan Reviewer (Opsional)** `<textarea>`, and shows `Estimasi Penghematan (Rp)` whenever `isCostCategory(suggestion.category)` is true (and optionally collapsible/optional for others).
     - **Minta Revisi**: opens a clean modal with a **wajib** textarea (`Catatan Revisi`) and submits `{ status: "Revision", reviewNote }`.
     - **Tolak Ide**: opens a clean modal with a **wajib** textarea (`Alasan Penolakan`) replacing `window.confirm` and submits `{ status: "Rejected", reviewNote }`.

- [ ] **Step 4: Run tests and TypeScript check**

Run: `node --test lib/__tests__/suggestionFormValidation.test.ts && npx tsc --noEmit`  
Expected: All tests PASS, `tsc --noEmit` exits 0.

- [ ] **Step 5: Commit**

```bash
git add lib/suggestionFormValidation.ts lib/__tests__/suggestionFormValidation.test.ts components/suggestions/SuggestionWizard.tsx app/\(dashboard\)/dashboard/suggestions/ app/\(dashboard\)/dashboard/approvals/
git commit -m "feat: rebuild suggestion form as single page with optional photos, SQCDMPE, workType, and reviewer note modals"
```

---

### Task 6: Rebuild Klasemen (Leaderboard) API & Advanced UI

**Files:**
- Create: `lib/leaderboardHelpers.ts`
- Modify: `app/api/leaderboard/route.ts:1-64`
- Modify: `app/api/leaderboard/users/route.ts:1-85`
- Modify: `app/(dashboard)/dashboard/leaderboard/page.tsx:1-236`
- Test: `lib/__tests__/leaderboardHelpers.test.ts`

**Interfaces:**
- Produces in `lib/leaderboardHelpers.ts`:
  - `export type LeaderboardPeriodType = "month" | "quarter" | "year" | "all"`
  - `export function resolvePeriodRanges(periodType: LeaderboardPeriodType, periodValue?: string, now?: Date): { label: string; periods: string[] | null; prevPeriods: string[] | null; startDate: Date | null; endDate: Date | null }`
  - `export function rankAndComputeDeltas<T extends { id: string; points: number; approvedCount: number; name: string }>(current: T[], previousRanks: Map<string, number> | null): (T & { rank: number; rankDelta: number | null })[]`
  - `export function computeMyRankSummary(entries: { id: string; rank: number; points: number; rankDelta: number | null }[], userId: string): { rank: number; points: number; rankDelta: number | null; pointsToNext: number | null } | null`
- API Response Contracts:
  - `GET /api/leaderboard/users`: returns `{ periodLabel: string; entries: Array<{ _id, name, nik, profilePicture, department: { _id, name } | null, points, approvedCount, totalSubmissions, avgScore, totalCostImpact, rank, rankDelta }>; myRank: { rank, points, rankDelta, pointsToNext } | null }`
  - `GET /api/leaderboard`: returns `{ periodLabel: string; entries: Array<{ _id, name, totalPoints, approvedCount, totalSubmissions, totalCostImpact, activeContributors, totalMembers, participationRate, topCategory, rank, rankDelta }> }`

- [ ] **Step 1: Write the failing test in `lib/__tests__/leaderboardHelpers.test.ts`**

```ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  resolvePeriodRanges,
  rankAndComputeDeltas,
  computeMyRankSummary,
} from "../leaderboardHelpers.ts";

test("resolvePeriodRanges computes month, quarter, year, and all-time period arrays & previous ranges", () => {
  const q = resolvePeriodRanges("quarter", "2026-Q1");
  assert.deepEqual(q.periods, ["2026-01", "2026-02", "2026-03"]);
  assert.deepEqual(q.prevPeriods, ["2025-10", "2025-11", "2025-12"]);

  const all = resolvePeriodRanges("all");
  assert.equal(all.periods, null);
  assert.equal(all.prevPeriods, null);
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
  assert.equal(ranked[2].id, "u3");
  assert.equal(ranked[2].rank, 3);
  assert.equal(ranked[2].rankDelta, null);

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
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test lib/__tests__/leaderboardHelpers.test.ts`  
Expected: FAIL with `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implement `lib/leaderboardHelpers.ts`, upgrade both `/api/leaderboard*` routes, and rebuild `leaderboard/page.tsx`**

1. Create `lib/leaderboardHelpers.ts` with `resolvePeriodRanges`, `rankAndComputeDeltas`, and `computeMyRankSummary`.
2. Update `app/api/leaderboard/users/route.ts`:
   - Parse `periodType`, `periodValue`, `department`, `workType`, `category`, `search`.
   - Load all users (filtered by `department` and `search` if provided, populating `department`), aggregate `PointLog` joined with `Suggestion` (when `workType` or `category` filter is set, match `suggestion.workType` / `suggestion.category`; support `"legacy"` matching `LEGACY_CATEGORIES`), and aggregate `Suggestion` counts (`approvedCount`, `totalSubmissions`, `avgScore` from total assessment points, `totalCostImpact`) in the period.
   - Compute previous-period ranks when `prevPeriods !== null`, rank all matching users (including 0-point users) via `rankAndComputeDeltas`, and compute `myRank` for `session.user.id` (across unfiltered-by-search users in the selected period/scope).
3. Update `app/api/leaderboard/route.ts`:
   - Parse same `periodType`, `periodValue`, `workType`, `category`.
   - Load all departments & total user counts per department (`totalMembers`), aggregate `PointLog` + `Suggestion` metrics per department (`totalPoints`, `approvedCount`, `totalSubmissions`, `totalCostImpact`, `activeContributors` = unique authors with >= 1 non-Draft SS in period, `topCategory`), compute `participationRate`, compute previous period ranks, and return `{ periodLabel, entries }`.
4. Rebuild `app/(dashboard)/dashboard/leaderboard/page.tsx`:
   - Filter bar: `periodType` selector (`Bulanan`, `Kuartalan`, `Tahunan`, `All-Time`), dynamic period value input (`month` input, `quarter` selector, `year` selector), `Area (Office/Non-Office)`, `Kategori SQCDMPE` (+ `Kategori Lama`), `Departemen`, and search box.
   - **My Rank** summary card (visible on Innovators tab) showing current rank, total points, `pointsToNext`, and `rankDelta` badge.
   - **Top 3 Podium** (displaying `profilePicture` with initials fallback) + **Full Leaderboard Table** (paginated client-side, 15 per page) for both `Top Innovators` and `Top Departments` tabs.

- [ ] **Step 4: Run tests and TypeScript check**

Run: `node --test lib/__tests__/leaderboardHelpers.test.ts && npx tsc --noEmit`  
Expected: All tests PASS, `tsc --noEmit` exits 0.

- [ ] **Step 5: Commit**

```bash
git add lib/leaderboardHelpers.ts lib/__tests__/leaderboardHelpers.test.ts app/api/leaderboard/ app/\(dashboard\)/dashboard/leaderboard/page.tsx
git commit -m "feat: rebuild leaderboard with multi-period filters, myRank, rank delta, and participation metrics"
```

---

### Task 7: Rebuild Role-Aware Dashboard APIs & 3-Persona UI (`Proposer`, `Reviewer`, `Admin`)

**Files:**
- Create: `lib/dashboardHelpers.ts`
- Modify: `app/api/dashboard/stats/route.ts:1-61`
- Modify: `app/api/analytics/route.ts:1-76`
- Create: `components/dashboard/ProposerDashboard.tsx`
- Create: `components/dashboard/ReviewerDashboard.tsx`
- Create: `components/dashboard/AdminDashboard.tsx`
- Modify: `app/(dashboard)/dashboard/page.tsx:1-502`
- Test: `lib/__tests__/dashboardHelpers.test.ts`

**Interfaces:**
- Produces in `lib/dashboardHelpers.ts`:
  - `export type DashboardViewMode = "proposer" | "reviewer" | "admin"`
  - `export function resolveDashboardView(permissions: Pick<EffectivePermissions, "canManageSuggestions" | "canManageAllDepartments" | "canManageSystem">): DashboardViewMode`
  - `export function normalizeCategoryBucket(category?: string | null): string` (returns category if in `SQCDMPE_CATEGORIES`, else `"Kategori Lama"`)
  - `export function normalizeWorkTypeBucket(workType?: string | null): string` (returns `"Office"` / `"Non-Office"`, else `"Belum Diisi"`)
  - `export function bucketCategoriesForChart(rows: { _id?: string | null; count: number }[]): { name: string; count: number }[]`
  - `export function bucketWorkTypesForChart(rows: { _id?: string | null; count: number }[]): { name: string; count: number }[]`

- [ ] **Step 1: Write the failing test in `lib/__tests__/dashboardHelpers.test.ts`**

```ts
import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveDashboardView,
  bucketCategoriesForChart,
  bucketWorkTypesForChart,
} from "../dashboardHelpers.ts";

test("resolveDashboardView maps permissions cleanly without role name strings", () => {
  assert.equal(
    resolveDashboardView({ canManageSuggestions: false, canManageAllDepartments: false, canManageSystem: false }),
    "proposer"
  );
  assert.equal(
    resolveDashboardView({ canManageSuggestions: true, canManageAllDepartments: false, canManageSystem: false }),
    "reviewer"
  );
  assert.equal(
    resolveDashboardView({ canManageSuggestions: true, canManageAllDepartments: true, canManageSystem: false }),
    "admin"
  );
  assert.equal(
    resolveDashboardView({ canManageSuggestions: false, canManageAllDepartments: false, canManageSystem: true }),
    "admin"
  );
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test lib/__tests__/dashboardHelpers.test.ts`  
Expected: FAIL with `ERR_MODULE_NOT_FOUND`.

- [ ] **Step 3: Implement `lib/dashboardHelpers.ts`, update dashboard APIs, and build the 3 dashboard components**

1. Create `lib/dashboardHelpers.ts` with `resolveDashboardView`, `normalizeCategoryBucket`, `normalizeWorkTypeBucket`, `bucketCategoriesForChart`, and `bucketWorkTypesForChart`.
2. Update `app/api/dashboard/stats/route.ts` and `app/api/analytics/route.ts`:
   - Both use `getAuthorizedActor(session)` and `resolveDashboardView(actor.permissions)`.
   - `GET /api/dashboard/stats` returns common personal data (`viewMode`, `departmentName`, `personalPoints`, `quota: { used, max }`, `myRank`, `myCounts: { draft, pending, revision, approved, rejected }`, `myAttentionItems` for Draft & Revision with `reviewNote`, `myRecentSuggestions`) PLUS:
     - When `viewMode === "reviewer"`: `departmentSummary` (`pending`, `approvedThisMonth`, `totalThisMonth`, `approvalRate`, `totalCostImpact`, `workTypeBreakdown`) and `pendingQueue` (5 oldest `Pending` in `actor.departmentId` with `ageDays`).
     - When `viewMode === "admin"`: `companySummary` (`totalSuggestions`, `thisMonthTotal`, `pending`, `approvalRate`, `totalCostImpact`, `activeParticipants`, `totalUsers`, `participationRate`), `departmentComparison` (per-dept `total`, `pending`, `approved`, `costImpact`), and `workTypeBreakdown`.
   - `GET /api/analytics` scopes all aggregations by `viewMode`:
     - `proposer`: author-only 6-month trend & SQCDMPE breakdown (`bucketCategoriesForChart`).
     - `reviewer`: `actor.departmentId` 6-month trend, `bucketCategoriesForChart`, `bucketWorkTypesForChart`, and `departmentTopContributors` (top 5 in dept for current month).
     - `admin`: company-wide 6-month trend (`Submitted` vs `Approved`), `bucketCategoriesForChart`, `bucketWorkTypesForChart`, `topDepartments`, and `topUsers` (reading updated `{ entries }` shape or querying `PointLog` directly).
3. Create `components/dashboard/ProposerDashboard.tsx`, `components/dashboard/ReviewerDashboard.tsx`, and `components/dashboard/AdminDashboard.tsx`, each rendering Announcements + Recent News + its tailored KPIs, actionable lists, and charts.
4. Update `app/(dashboard)/dashboard/page.tsx` to fetch `/api/dashboard/stats`, `/api/analytics`, `/api/announcements`, `/api/news` and delegate rendering cleanly based on `stats.viewMode` (with proper loading skeletons).

- [ ] **Step 4: Run ALL tests, TypeScript check, Next.js production build, and update graphify**

Run:
```bash
node --test lib/__tests__/*.test.ts
npx tsc --noEmit
npm run build
graphify update .
```
Expected: All unit test files PASS, `tsc --noEmit` exits 0, `npm run build` succeeds without errors, and `graphify update .` completes.

- [ ] **Step 5: Commit**

```bash
git add lib/dashboardHelpers.ts lib/__tests__/dashboardHelpers.test.ts app/api/dashboard/stats/route.ts app/api/analytics/route.ts components/dashboard/ app/\(dashboard\)/dashboard/page.tsx
git commit -m "feat: rebuild role-aware dashboards for proposer, reviewer, and admin"
```
