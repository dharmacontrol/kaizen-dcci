import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import connectToDatabase from "@/lib/mongodb";
import Suggestion from "@/models/Suggestion";
import { getAuthorizedActor } from "@/lib/authz";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const actor = await getAuthorizedActor(session);
  if (!actor) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!actor.permissions.canManageSuggestions) {
    return NextResponse.json({ pendingApprovals: 0 });
  }

  if (!actor.permissions.canManageAllDepartments && !actor.departmentId) {
    return NextResponse.json({ pendingApprovals: 0 });
  }

  await connectToDatabase();
  const countQuery = actor.permissions.canManageAllDepartments
    ? { status: "Pending" as const }
    : { status: "Pending" as const, department: actor.departmentId };

  const pendingApprovals = await Suggestion.countDocuments(countQuery);

  return NextResponse.json({ pendingApprovals });
}
