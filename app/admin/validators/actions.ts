"use server";

import { requirePlatformAdmin } from "@/lib/admin/auth";
import type { ReviewFormState } from "@/components/review/ReviewForms";
import { prisma } from "@/lib/prisma";
import { RestaurantReviewError, reviewUuid } from "@/lib/restaurants/review";
import { reviewError } from "@/lib/restaurants/review-errors";
import { createAdminClient } from "@/lib/supabase/admin";

export async function grantValidator(_state: ReviewFormState, form: FormData): Promise<ReviewFormState> {
  const admin = await requirePlatformAdmin();
  const raw = form.get("email");
  const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[^\s@\0]+@[^\s@\0]+\.[^\s@\0]+$/.test(email)) return { error: "Enter a valid account email." };
  try {
    const profiles = await prisma.profile.findMany({
      where: { email: { equals: email, mode: "insensitive" } }, take: 2, select: { id: true },
    });
    if (profiles.length !== 1) return { error: "No unique Halina profile found. Ask the person to sign in first." };
    const profileId = profiles[0].id;
    if (profileId === admin.id) return { error: "The platform administrator already has review access." };
    const { data, error } = await createAdminClient().auth.admin.getUserById(profileId);
    if (error) throw error;
    const user = data.user;
    if (!user || user.id !== profileId || user.is_anonymous || !user.email_confirmed_at ||
      user.email?.toLowerCase() !== email || (user.banned_until && Date.parse(user.banned_until) > Date.now())) {
      return { error: "This account must have an active, verified email matching its Halina profile." };
    }
    await prisma.$transaction(async (tx) => {
      const profile = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "Profile" WHERE id = ${profileId}::uuid AND lower(email) = ${email} FOR UPDATE
      `;
      if (!profile.length) throw new RestaurantReviewError("The account changed. Check the email and try again.");
      if (await tx.restaurantValidator.findUnique({ where: { profileId } })) {
        throw new RestaurantReviewError("This account already has a grant. Revoke it before granting access again.");
      }
      const grant = await tx.restaurantValidator.create({ data: { profileId, email } });
      await tx.adminAuditLog.create({ data: {
        actorProfileId: admin.id, action: "VALIDATOR_GRANTED", targetType: "Profile", targetId: profileId,
        details: { grantId: grant.id, email },
      } });
    });
    return { message: "Validator access granted.", refresh: true };
  } catch (error) {
    return { error: reviewError("grant-validator", error, "Could not verify the account or grant access.") };
  }
}

export async function revokeValidator(id: string, _state: ReviewFormState, _form: FormData): Promise<ReviewFormState> {
  const admin = await requirePlatformAdmin();
  if (!reviewUuid(id)) return { error: "Invalid grant." };
  try {
    await prisma.$transaction(async (tx) => {
      const grant = await tx.restaurantValidator.delete({ where: { id } });
      await tx.adminAuditLog.create({ data: {
        actorProfileId: admin.id, action: "VALIDATOR_REVOKED", targetType: "Profile", targetId: grant.profileId,
        details: { grantId: id, email: grant.email },
      } });
    });
    return { message: "Validator access revoked.", refresh: true };
  } catch (error) {
    return { error: reviewError("revoke-validator", error, "Could not revoke this grant. Refresh and try again.") };
  }
}
