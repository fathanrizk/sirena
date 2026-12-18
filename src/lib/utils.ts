import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { Role } from "@prisma/client";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Admin",
  KATIMJA: "Katimja",
  STAF: "Staf",
  PIMPINAN: "Pimpinan (Read-Only)",
};

export const ROLE_BADGE_STYLES: Record<Role, string> = {
  ADMIN: "bg-purple-100 text-purple-800 border-purple-200",
  KATIMJA: "bg-blue-100 text-blue-800 border-blue-200",
  STAF: "bg-emerald-100 text-emerald-800 border-emerald-200",
  PIMPINAN: "bg-amber-100 text-amber-800 border-amber-200",
};

export function formatDateId(date: Date | string | null | undefined): string {
  if (!date) return "-";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}
