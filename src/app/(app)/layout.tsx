import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/layout/AppShell";

export default async function AuthenticatedLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [user, pendingLettersCount] = await Promise.all([
    getCurrentUser(),
    prisma.letter.count({
      where: {
        type: "MASUK",
        dispositions: { none: {} },
      },
    }),
  ]);
  if (!user) {
    redirect("/login");
  }

  return (
    <AppShell user={user} pendingLettersCount={pendingLettersCount}>
      {children}
    </AppShell>
  );
}
