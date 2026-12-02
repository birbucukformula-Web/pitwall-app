import type { UserRole } from "../api/auth";

export function getRoleLabel(role?: UserRole | string | null): string {
  switch (role) {
    case "captain":
      return "Genel Kaptan";
    case "department_lead":
      return "Departman Kaptanı";
    case "lead":
      return "Birim Kaptanı";
    default:
      return "Üye";
  }
}

export function isManagerRole(role?: UserRole | string | null): boolean {
  return role === "captain" || role === "department_lead" || role === "lead";
}
