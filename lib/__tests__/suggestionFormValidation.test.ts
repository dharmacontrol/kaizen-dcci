import test from "node:test";
import assert from "node:assert/strict";
import {
  MIN_PROBLEM_SOLUTION_LENGTH,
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
  assert.equal(MIN_PROBLEM_SOLUTION_LENGTH, 50);
  assert.equal(isFormReadyToSubmit(validData), true);
  assert.equal(getSuggestionChecklist(validData).every((item) => item.done), true);
});

test("isFormReadyToSubmit requires workType, category, department, title, and >= 50 char problem & solution", () => {
  assert.equal(isFormReadyToSubmit({ ...validData, workType: "" }), false);
  assert.equal(isFormReadyToSubmit({ ...validData, title: "   " }), false);
  assert.equal(isFormReadyToSubmit({ ...validData, category: "" }), false);
  assert.equal(isFormReadyToSubmit({ ...validData, department: "" }), false);
  assert.equal(isFormReadyToSubmit({ ...validData, problem: "Terlalu pendek" }), false);
  assert.equal(isFormReadyToSubmit({ ...validData, solution: "B".repeat(49) }), false);
  assert.ok(getFieldValidationError("workType", { ...validData, workType: "" }));
  assert.ok(getFieldValidationError("title", { ...validData, title: "" }));
  assert.ok(getFieldValidationError("category", { ...validData, category: "" }));
  assert.ok(getFieldValidationError("department", { ...validData, department: "" }));
  assert.ok(getFieldValidationError("problem", { ...validData, problem: "Pendek" }));
  assert.ok(getFieldValidationError("solution", { ...validData, solution: "Pendek" }));
  assert.equal(getFieldValidationError("costEffectiveNominal", validData), null);
  assert.equal(getFieldValidationError("problem", validData), null);
});
