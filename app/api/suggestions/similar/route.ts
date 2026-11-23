import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import mongoose from "mongoose";
import { authOptions } from "@/lib/auth";
import { findSimilarSuggestions } from "@/lib/suggestionSimilarity";
import { canAccessSuggestion, getAuthorizedActor } from "@/lib/authz";

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const actor = await getAuthorizedActor(session);
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { title, problem, department, excludeId } = body;

    if (!title || !department) {
      return NextResponse.json(
        { error: "Missing required fields: title and department" },
        { status: 400 }
      );
    }

    if (!mongoose.Types.ObjectId.isValid(department)) {
      return NextResponse.json(
        { error: "Invalid department" },
        { status: 400 }
      );
    }

    if (excludeId && !mongoose.Types.ObjectId.isValid(excludeId)) {
      return NextResponse.json(
        { error: "Invalid excludeId" },
        { status: 400 }
      );
    }

    const rawMatches = await findSimilarSuggestions({
      title,
      problem: problem || "",
      department,
      excludeId,
    });

    const matches = rawMatches.map((m) => ({
      _id: m._id,
      title: m.title,
      score: m.score,
      canOpen: canAccessSuggestion(actor, m),
    }));

    return NextResponse.json({ matches });
  } catch (error: any) {
    console.error("POST similar error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
