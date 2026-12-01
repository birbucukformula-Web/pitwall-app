import type { Task } from "../types/task";

const PRIORITY_RANK: Record<Task["priority"], number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export function parseLocalDate(value?: string | null): Date | null {
  if (!value) return null;
  const parts = value.split("T")[0].split("-").map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null;
  const parsed = new Date(parts[0], parts[1] - 1, parts[2]);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function compareTasksByDueDate(a: Task, b: Task): number {
  const dateA = parseLocalDate(a.due_date)?.getTime() ?? Number.POSITIVE_INFINITY;
  const dateB = parseLocalDate(b.due_date)?.getTime() ?? Number.POSITIVE_INFINITY;
  if (dateA !== dateB) {
    return dateA - dateB;
  }
  const priorityDiff =
    (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9);
  if (priorityDiff !== 0) {
    return priorityDiff;
  }
  return a.id - b.id;
}

export function compareTasksByPriority(a: Task, b: Task): number {
  const priorityDiff =
    (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9);
  if (priorityDiff !== 0) {
    return priorityDiff;
  }
  return compareTasksByDueDate(a, b);
}
