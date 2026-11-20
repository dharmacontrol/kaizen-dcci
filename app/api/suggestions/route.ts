import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import connectToDatabase from "@/lib/mongodb";
import Suggestion, { ISuggestion } from "@/models/Suggestion";
import User from "@/models/User";
import Department from "@/models/Department";
import Role from "@/models/Role";
import Notification from "@/models/Notification";
import PointLog from "@/models/PointLog";
import { saveSuggestionImage, validateSuggestionImage } from "@/lib/suggestionUploads";
import { buildMonthlyQuotaQuery } from "@/lib/suggestionQuota";
import {
  ALL_VALID_CATEGORIES,
  WORK_TYPES,
  WorkType,
} from "@/lib/suggestionConstants";
import {
  buildSuggestionVisibilityQuery,
  getAuthorizedActor,
  shouldNotifyManagerForDepartment,
} from "@/lib/authz";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const actor = await getAuthorizedActor(session);
    if (!actor) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const query = buildSuggestionVisibilityQuery(actor);

    const suggestions = await Suggestion.find(query)
      .populate("author", "name nik")
      .populate("department", "name")
      .sort({ createdAt: -1 });

    return NextResponse.json(suggestions);
  } catch (error: any) {
    console.error("GET suggestions error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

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

    const formData = await req.formData();

    const statusField = formData.get("status");
    const status = statusField === null ? "Pending" : (statusField as string);
    if (status !== "Draft" && status !== "Pending") {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }

    const title = formData.get("title") as string;
    const problem = formData.get("problem") as string;
    const solution = formData.get("solution") as string;
    const category = formData.get("category") as ISuggestion["category"];
    const workTypeRaw = formData.get("workType");
    const workType = typeof workTypeRaw === "string" ? workTypeRaw.trim() : "";
    const departmentId = formData.get("department") as string;
    const costEffectiveExplanation = formData.get("costEffectiveExplanation") as string;
    const costEffectiveNominal = formData.get("costEffectiveNominal") as string;

    if (status === "Pending") {
      if (!title || !problem || !solution || !category || !departmentId || !workType) {
        return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
      }
      if (!(ALL_VALID_CATEGORIES as readonly string[]).includes(category)) {
        return NextResponse.json({ error: "Invalid category" }, { status: 400 });
      }
      if (!(WORK_TYPES as readonly string[]).includes(workType)) {
        return NextResponse.json({ error: "Invalid workType" }, { status: 400 });
      }
    } else {
      if (!title) {
        return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
      }
      if (category && !(ALL_VALID_CATEGORIES as readonly string[]).includes(category)) {
        return NextResponse.json({ error: "Invalid category" }, { status: 400 });
      }
      if (workType && !(WORK_TYPES as readonly string[]).includes(workType)) {
        return NextResponse.json({ error: "Invalid workType" }, { status: 400 });
      }
    }

    const beforeImage = formData.get("beforeImage") as File | null;
    const afterImage = formData.get("afterImage") as File | null;
    const additionalImagesRaw = formData.getAll("additionalImages");
    const additionalImages = additionalImagesRaw.filter(
      (f): f is File => f instanceof File && f.size > 0
    );

    if (additionalImages.length > 3) {
      return NextResponse.json({ error: "Maximum of 3 additional images allowed" }, { status: 400 });
    }

    const imagesToValidate = [beforeImage, afterImage, ...additionalImages].filter(
      (f): f is File => !!f && f.size > 0
    );

    for (const file of imagesToValidate) {
      const validationError = validateSuggestionImage(file);
      if (validationError) {
        return NextResponse.json({ error: validationError }, { status: 400 });
      }
    }

    let beforeImagePath = "";
    let afterImagePath = "";
    const additionalImagePaths: string[] = [];

    try {
      if (beforeImage && beforeImage.size > 0) {
        beforeImagePath = await saveSuggestionImage(beforeImage);
      }

      if (afterImage && afterImage.size > 0) {
        afterImagePath = await saveSuggestionImage(afterImage);
      }

      for (const file of additionalImages) {
        additionalImagePaths.push(await saveSuggestionImage(file));
      }
    } catch (err) {
      return NextResponse.json({ error: "File bukan gambar yang valid" }, { status: 400 });
    }

    await connectToDatabase();

    if (status === "Draft") {
      const newSuggestion = await Suggestion.create({
        title,
        problem: problem || undefined,
        solution: solution || undefined,
        category: category || undefined,
        workType: (workType as WorkType) || undefined,
        costEffective: {
          explanation: costEffectiveExplanation || "",
          nominal: costEffectiveNominal ? Number(costEffectiveNominal) : 0,
        },
        images: {
          before: beforeImagePath,
          after: afterImagePath,
          additional: additionalImagePaths,
        },
        status: "Draft",
        author: actor.userId,
        department: departmentId || undefined,
        pointsAwarded: 0,
      });

      return NextResponse.json(newSuggestion, { status: 201 });
    }

    const now = new Date();
    const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

    // Validate max 5 suggestions per month. Counted by submittedAt (falling
    // back to createdAt only when submittedAt doesn't exist), not createdAt
    // alone — see lib/suggestionQuota.ts for why.
    const currentMonthSuggestions = await Suggestion.countDocuments(
      buildMonthlyQuotaQuery(actor.userId, startOfMonth, endOfMonth)
    );

    if (currentMonthSuggestions >= 5) {
      return NextResponse.json({ error: "Anda telah mencapai batas maksimal 5 usulan untuk periode bulan ini." }, { status: 400 });
    }

    // Base participation points = 5
    const participationPoints = 5;

    const newSuggestion = await Suggestion.create({
      title,
      problem,
      solution,
      category,
      workType: workType as WorkType,
      costEffective: {
        explanation: costEffectiveExplanation || "",
        nominal: costEffectiveNominal ? Number(costEffectiveNominal) : 0,
      },
      images: {
        before: beforeImagePath,
        after: afterImagePath,
        additional: additionalImagePaths,
      },
      status: "Pending",
      submittedAt: now,
      author: actor.userId,
      department: departmentId,
      pointsAwarded: participationPoints, // Initial points for submitting
    });

    // Update Gamification Points for User and Department (All-time)
    await User.findByIdAndUpdate(actor.userId, {
      $inc: { personalPoints: participationPoints }
    });

    await Department.findByIdAndUpdate(departmentId, {
      $inc: { totalPoints: participationPoints }
    });

    // Record PointLog for period-based tracking
    await PointLog.create({
      user: actor.userId,
      department: departmentId,
      suggestion: newSuggestion._id,
      points: participationPoints,
      type: "Submission",
      period: period
    });

    // Notify eligible managers with canManageSuggestions (cross-dept or matching department)
    void Role.modelName;
    const managerRoles = await Role.find({ "permissions.canManageSuggestions": true }).select("_id");
    const managerRoleIds = managerRoles.map(r => r._id);

    if (managerRoleIds.length > 0) {
      const managers = await User.find({ role: { $in: managerRoleIds } })
        .select("_id department role")
        .populate("role", "permissions")
        .lean();

      const notifications = managers
        .filter((manager: any) =>
          shouldNotifyManagerForDepartment(
            {
              department: manager.department,
              permissions: manager.role?.permissions,
            },
            departmentId
          )
        )
        .map((manager: any) => ({
          recipient: manager._id,
          type: "INFO",
          title: "New Suggestion Submitted",
          message: `${session.user.name} submitted a new suggestion in the ${category} category.`,
          link: `/dashboard/suggestions/${newSuggestion._id}`,
        }));

      if (notifications.length > 0) {
        await Notification.insertMany(notifications);
      }
    }

    return NextResponse.json(newSuggestion, { status: 201 });
  } catch (error: any) {
    console.error("POST suggestion error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
