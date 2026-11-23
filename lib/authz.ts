import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import Role from "@/models/Role";
import {
  resolveEffectivePermissions,
  type AuthorizedActor,
  type EffectivePermissions,
} from "./authzHelpers";

export * from "./authzHelpers";

export async function getAuthorizedActor(
  session: { user?: { id?: string } } | null
): Promise<AuthorizedActor | null> {
  if (!session?.user?.id) {
    return null;
  }

  await connectToDatabase();
  // Ensure Role schema is registered before populating `role`.
  void Role.modelName;

  const user = await User.findById(session.user.id)
    .populate("role", "name permissions")
    .lean();

  if (!user) {
    return null;
  }

  const role = user.role as unknown as
    | { name?: string; permissions?: Partial<EffectivePermissions> }
    | null
    | undefined;

  return {
    userId: String(user._id),
    departmentId: user.department?.toString() || "",
    roleName: role?.name || "Employee",
    permissions: resolveEffectivePermissions(role?.permissions),
  };
}
