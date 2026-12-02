import test from "node:test";
import assert from "node:assert/strict";
import {
  ASSESSMENT_CRITERIA_A,
  KOLOM_A_MAX_SCORE,
  getCriterionOption,
  isKolomAComplete,
  validateKolomAAssessment,
} from "../assessmentRubric.ts";

test("ASSESSMENT_CRITERIA_A defines exact rubric options and max sum of 60", () => {
  assert.equal(ASSESSMENT_CRITERIA_A.length, 3);
  const maxSum = ASSESSMENT_CRITERIA_A.reduce((acc, item) => acc + item.max, 0);
  assert.equal(maxSum, KOLOM_A_MAX_SCORE);

  const original = ASSESSMENT_CRITERIA_A.find((c) => c.key === "original");
  assert.deepEqual(
    original?.options.map((o) => o.score),
    [25, 20, 15]
  );

  const hoshin = ASSESSMENT_CRITERIA_A.find((c) => c.key === "hoshinKanri");
  assert.deepEqual(
    hoshin?.options.map((o) => o.score),
    [20, 15, 5]
  );

  const yokoten = ASSESSMENT_CRITERIA_A.find((c) => c.key === "yokoten");
  assert.deepEqual(
    yokoten?.options.map((o) => o.score),
    [15, 10, 5]
  );
});

test("validateKolomAAssessment accepts valid discrete rubric combinations", () => {
  const resMax = validateKolomAAssessment({
    original: 25,
    hoshinKanri: 20,
    yokoten: 15,
  });
  assert.equal(resMax.ok, true);
  if (resMax.ok) {
    assert.deepEqual(resMax.values, {
      original: 25,
      hoshinKanri: 20,
      yokoten: 15,
    });
  }

  const resMid = validateKolomAAssessment({
    original: 20,
    hoshinKanri: 15,
    yokoten: 10,
  });
  assert.equal(resMid.ok, true);

  const resLow = validateKolomAAssessment({
    original: 15,
    hoshinKanri: 5,
    yokoten: 5,
  });
  assert.equal(resLow.ok, true);
  assert.equal(
    isKolomAComplete({ original: 15, hoshinKanri: 5, yokoten: 5 }),
    true
  );
});

test("validateKolomAAssessment rejects unselected (0) or custom numeric values", () => {
  assert.equal(
    validateKolomAAssessment({ original: 0, hoshinKanri: 20, yokoten: 15 }).ok,
    false
  );
  assert.equal(
    validateKolomAAssessment({ original: 22, hoshinKanri: 20, yokoten: 15 }).ok,
    false
  );
  assert.equal(
    validateKolomAAssessment({ original: 25, hoshinKanri: 10, yokoten: 15 }).ok,
    false
  );
  assert.equal(
    validateKolomAAssessment({ original: 25, hoshinKanri: 20, yokoten: 12 }).ok,
    false
  );
  assert.equal(
    isKolomAComplete({ original: 25, hoshinKanri: 20, yokoten: 0 }),
    false
  );
  assert.equal(validateKolomAAssessment(null).ok, false);
});

test("getCriterionOption returns matching explanation or null for legacy scores", () => {
  assert.equal(
    getCriterionOption("original", 25)?.label,
    "Ide baru dan inovatif"
  );
  assert.equal(
    getCriterionOption("hoshinKanri", 15)?.label,
    "Selaras dengan KPI department"
  );
  assert.equal(
    getCriterionOption("yokoten", 5)?.label,
    "Hanya digunakan di proses sendiri"
  );
  assert.equal(getCriterionOption("original", 12), null);
  assert.equal(getCriterionOption("original", undefined), null);
});
