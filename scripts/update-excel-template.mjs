import path from "node:path";
import { fileURLToPath } from "node:url";
import ExcelJS from "exceljs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TEMPLATE_PATH = path.resolve(
  __dirname,
  "..",
  "public",
  "templates",
  "FR.MI-001-26 Form Suggestion System.xlsx"
);

const THIN_SIDE = { style: "thin" };
const FULL_THIN_BORDER = {
  top: THIN_SIDE,
  left: THIN_SIDE,
  bottom: THIN_SIDE,
  right: THIN_SIDE,
};

const BASE_FONT = {
  name: "Aptos Narrow",
  size: 11,
  color: { theme: 1 },
  family: 2,
  scheme: "minor",
};

function safeUnmerge(sheet, range) {
  try {
    sheet.unMergeCells(range);
  } catch {
    // Ignore if range is not currently merged
  }
}

function unmergeRowRange(sheet, rowNumber, startCol, endCol) {
  const existingMerges = [...(sheet.model.merges || [])];
  for (const range of existingMerges) {
    const [tl, br] = range.split(":");
    if (!tl || !br) continue;
    const tlCell = sheet.getCell(tl);
    const brCell = sheet.getCell(br);
    const overlapsRow = tlCell.row <= rowNumber && brCell.row >= rowNumber;
    const overlapsCol = tlCell.col <= endCol && brCell.col >= startCol;
    if (overlapsRow && overlapsCol) {
      safeUnmerge(sheet, range);
    }
  }
}

async function updateTemplate() {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(TEMPLATE_PATH);

  const sheet = workbook.getWorksheet("Form");
  if (!sheet) {
    throw new Error("Worksheet 'Form' not found in template");
  }

  // 1. Update Row 7 (Kriteria SS) to include all 7 SQCDMPE categories in order:
  //    SAFETY (E7:F7), QUALITY (G7:H7), COST (I7), DELIVERY (J7:K7),
  //    MORALE (L7), PRODUKTIVITY (M7:O7), ENVIRONMENT (P7:Q7)
  unmergeRowRange(sheet, 7, 5, 17); // Columns E..Q

  const row7Boxes = [
    { start: "E7", end: "F7", label: "SAFETY" },
    { start: "G7", end: "H7", label: "QUALITY" },
    { start: "I7", end: null, label: "COST" },
    { start: "J7", end: "K7", label: "DELIVERY" },
    { start: "L7", end: null, label: "MORALE" },
    { start: "M7", end: "O7", label: "PRODUKTIVITY" },
    { start: "P7", end: "Q7", label: "ENVIRONMENT" },
  ];

  // Clear Row 7 E..Q values and normalize thin box borders first
  for (let col = 5; col <= 17; col++) {
    const cell = sheet.getRow(7).getCell(col);
    cell.value = null;
    cell.font = { ...BASE_FONT };
    cell.border = { ...FULL_THIN_BORDER };
    cell.alignment = {
      horizontal: "center",
      vertical: "middle",
      shrinkToFit: true,
    };
  }

  for (const box of row7Boxes) {
    if (box.end) {
      sheet.mergeCells(`${box.start}:${box.end}`);
    }
    const startCell = sheet.getCell(box.start);
    startCell.value = box.label;
    startCell.font = { ...BASE_FONT };
    startCell.alignment = {
      horizontal: "center",
      vertical: "middle",
      shrinkToFit: true,
    };
    startCell.border = { ...FULL_THIN_BORDER };
    if (box.end) {
      const endCell = sheet.getCell(box.end);
      endCell.border = { ...FULL_THIN_BORDER };
    }
  }

  // 2. Add Area Kerja (Office / Non-Office) in Row 10 right side (I10:J10 label, K10:Q10 value),
  //    aligned with Divisi / Dept. (I11:Q11) and Section (I12:Q12) without shifting rows 11-72.
  unmergeRowRange(sheet, 10, 9, 17); // Columns I..Q

  sheet.mergeCells("I10:J10");
  const areaLabel = sheet.getCell("I10");
  areaLabel.value = "Area Kerja";
  areaLabel.font = { ...BASE_FONT };
  areaLabel.alignment = { horizontal: "left", vertical: "middle" };
  areaLabel.border = { top: THIN_SIDE, left: THIN_SIDE, bottom: THIN_SIDE };
  sheet.getCell("J10").border = { top: THIN_SIDE, right: THIN_SIDE, bottom: THIN_SIDE };

  sheet.mergeCells("K10:Q10");
  for (let col = 11; col <= 17; col++) {
    const c = sheet.getRow(10).getCell(col);
    c.value = null;
    c.font = { ...BASE_FONT };
    c.alignment = { horizontal: "left", vertical: "middle" };
    c.border = {
      top: THIN_SIDE,
      bottom: THIN_SIDE,
      ...(col === 11 ? { left: THIN_SIDE } : {}),
      ...(col === 17 ? { right: THIN_SIDE } : {}),
    };
  }

  // 3. Prepare reviewer comment area J49:O51 right below "Komentar Penilai : " (J48)
  safeUnmerge(sheet, "J49:O51");
  sheet.mergeCells("J49:O51");
  for (let r = 49; r <= 51; r++) {
    for (let col = 10; col <= 15; col++) {
      const c = sheet.getRow(r).getCell(col);
      c.border = {
        ...(col === 10 ? { left: THIN_SIDE } : {}),
        ...(col === 15 ? { right: THIN_SIDE } : {}),
        ...(r === 51 ? { bottom: THIN_SIDE } : {}),
      };
    }
  }
  const commentCell = sheet.getCell("J49");
  commentCell.value = null;
  commentCell.font = { ...BASE_FONT };
  commentCell.alignment = {
    horizontal: "left",
    vertical: "top",
    wrapText: true,
  };

  await workbook.xlsx.writeFile(TEMPLATE_PATH);

  // Verify saved workbook re-opens cleanly
  const verifyWb = new ExcelJS.Workbook();
  await verifyWb.xlsx.readFile(TEMPLATE_PATH);
  const verifySheet = verifyWb.getWorksheet("Form");
  if (!verifySheet) {
    throw new Error("Verification failed: 'Form' sheet missing after save");
  }

  console.log("Updated template saved & verified:", TEMPLATE_PATH);
  console.log("Row 7 categories:");
  for (const box of row7Boxes) {
    console.log(
      `  ${box.start}${box.end ? `:${box.end}` : ""} => ${JSON.stringify(
        verifySheet.getCell(box.start).value
      )}`
    );
  }
  console.log("Area Kerja label I10:J10 =>", JSON.stringify(verifySheet.getCell("I10").value));
  console.log("Area Kerja value cell => K10 (merged K10:Q10)");
  console.log("Reviewer comment header J48 =>", JSON.stringify(verifySheet.getCell("J48").value));
  console.log("Reviewer comment value cell => J49 (merged J49:O51)");
}

updateTemplate().catch((err) => {
  console.error("Failed to update Excel template:", err);
  process.exit(1);
});
