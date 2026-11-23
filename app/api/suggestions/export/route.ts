import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import connectToDatabase from "@/lib/mongodb";
import Suggestion from "@/models/Suggestion";
import Department from "@/models/Department";
import { buildSuggestionVisibilityQuery, getAuthorizedActor } from "@/lib/authz";

function escapeCsvCell(value: unknown): string {
  const str = value == null ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    const actor = await getAuthorizedActor(session);
    if (!actor) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    await connectToDatabase();
    void Department.modelName;

    const suggestions = await Suggestion.find(buildSuggestionVisibilityQuery(actor))
      .populate("author", "name nik")
      .populate("department", "name")
      .sort({ createdAt: -1 })
      .lean();

    // Create CSV Header
    let csvData =
      "ID,Tanggal,Penulis,NIK,Departemen,Kategori,Area,Judul,Status,Poin,Target Selesai,Catatan Reviewer\n";

    // Populate rows
    suggestions.forEach((item: any) => {
      const id = item._id.toString().substring(item._id.toString().length - 8).toUpperCase();
      const date = new Date(item.createdAt).toLocaleDateString("id-ID");
      const author = escapeCsvCell(item.author?.name || "Unknown");
      const nik = escapeCsvCell(item.author?.nik || "Unknown");
      const dept = escapeCsvCell(item.department?.name || "Unknown");
      const category = escapeCsvCell(item.category || "");
      const workType = escapeCsvCell(item.workType || "-");
      const title = escapeCsvCell(item.title || "");
      const status = escapeCsvCell(item.status);
      const points = item.pointsAwarded || 0;
      const target = item.targetDate ? new Date(item.targetDate).toLocaleDateString("id-ID") : "N/A";
      const reviewNote = escapeCsvCell(item.reviewNote || "");

      csvData += `${id},${date},${author},${nik},${dept},${category},${workType},${title},${status},${points},${target},${reviewNote}\n`;
    });

    return new NextResponse(csvData, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="suggestions_report.csv"',
      }
    });

  } catch (error: any) {
    console.error("GET export error:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
