import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getCurrentAuthUser } from "@/lib/auth/current-identity";
import type { Prisma } from "@/lib/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { isPlatformAdmin, requirePlatformAdmin } from "./auth";

export type Reviewer = { id: string; email: string; grantId: string | null };

export const validatorGrant = cache(async (id: string, email: string) =>
  prisma.restaurantValidator.findUnique({
    where: { profileId: id, email: email.trim().toLowerCase() },
    select: { id: true },
  }),
);

export const requireReviewer = cache(async (): Promise<Reviewer> => {
  const user = await getCurrentAuthUser();
  if (isPlatformAdmin(user)) {
    await requirePlatformAdmin();
    return { id: user.id, email: user.email, grantId: null };
  }
  if (!user?.email || !user.email_confirmed_at || user.is_anonymous || user.id === process.env.ADMIN_USER_ID) notFound();
  const grant = await validatorGrant(user.id, user.email);
  if (!grant) notFound();
  return { id: user.id, email: user.email, grantId: grant.id };
});

// Apply the same limits to search, deep links and evidence downloads.
export function reviewerScope(actor: Reviewer): Prisma.RestaurantApplicationWhereInput {
  return actor.grantId ? {
    status: { in: ["PENDING", "NEEDS_INFORMATION"] },
    applicantId: { not: actor.id },
    NOT: { applicantEmail: { equals: actor.email, mode: "insensitive" } },
  } : {};
}
