import type {
  UserResponse,
  UserRole,
} from "../api/auth";

export type AppPermissions = {
  role: UserRole | null;

  canCreateTask: boolean;
  canEditTask: boolean;
  canDeleteTask: boolean;

  canChangeTaskStatus: boolean;
  canComment: boolean;
  canCommentAllUnits: boolean;

  canManageMembers: boolean;

  canAccessUnit: (unitId: number) => boolean;
  canWriteUnit: (unitId: number) => boolean;
  canCommentUnit: (unitId: number) => boolean;
};

export function getPermissions(
  user: UserResponse | null
): AppPermissions {
  const role = user?.role ?? null;

  const isCaptain =
    role === "captain";

  const isDepartmentLead =
    role === "department_lead";

  const isLead =
    role === "lead";

  const isMember =
    role === "member";

  const accessibleUnitIds =
    user?.accessible_unit_ids ?? [];

  const writableUnitIds =
    user?.writable_unit_ids;

  const canCommentAllUnits =
    isCaptain ||
    isDepartmentLead ||
    Boolean(user?.can_comment_all_units);

  const canAccessUnit = (unitId: number) => {
    if (isCaptain) {
      return true;
    }

    return Array.isArray(accessibleUnitIds) && accessibleUnitIds.includes(unitId);
  };

  const canWriteUnit = (unitId: number) => {
    if (isCaptain) {
      return true;
    }

    if (isMember) {
      return false;
    }

    if (Array.isArray(writableUnitIds)) {
      return writableUnitIds.includes(unitId);
    }

    return canAccessUnit(unitId);
  };

  const canCommentUnit = (unitId: number) => {
    if (canCommentAllUnits) {
      return true;
    }

    return canAccessUnit(unitId);
  };

  return {
    role,

    canCreateTask:
      isCaptain || isDepartmentLead || isLead,

    canEditTask:
      isCaptain || isDepartmentLead || isLead,

    canDeleteTask:
      isCaptain || isDepartmentLead || isLead,

    canChangeTaskStatus:
      isCaptain ||
      isDepartmentLead ||
      isLead ||
      isMember,

    canComment:
      isCaptain ||
      isDepartmentLead ||
      isLead ||
      isMember,

    canCommentAllUnits,

    canManageMembers:
      isCaptain,

    canAccessUnit,
    canWriteUnit,
    canCommentUnit,
  };
}