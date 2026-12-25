import Link from "next/link";
import { requirePlatformAdmin } from "@/lib/admin/auth";
import { prisma } from "@/lib/prisma";
import { formatScheduledAt } from "@/lib/helpers";
import { ReviewForm, ReviewNotice } from "@/components/review/ReviewForms";
import { grantValidator, revokeValidator } from "./actions";

export default async function ValidatorsPage() {
  await requirePlatformAdmin();
  const grants = await prisma.restaurantValidator.findMany({
    orderBy: { grantedAt: "desc" },
    include: { profile: { select: { displayName: true, email: true } } },
  });
  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <Link className="text-sm font-semibold text-emerald-900 hover:underline" href="/admin">← Platform administration</Link>
      <h1 className="mt-5 text-3xl font-bold tracking-tight text-stone-950">Restaurant validators</h1>
      <p className="mt-2 text-sm leading-6 text-stone-600">Validators can see open applications, private evidence and review notes.
        They can request information, approve or decline other people’s applications. Only admins can publish listings or change access.</p>
      <ReviewNotice />
      <section className="my-6 rounded-2xl border border-stone-200 bg-white p-5">
        <h2 className="mb-3 text-lg font-semibold">Add a validator</h2>
        <ReviewForm action={grantValidator} submit="Grant access"
          confirmation="Grant this account access to private application documents and the ability to approve restaurant owners?">
          <label className="block text-sm font-medium">Verified Halina email
            <input name="email" type="email" autoComplete="off" required maxLength={254} className="review-field" />
          </label>
          <p className="text-sm text-stone-600">Use an existing account. After signing in, they’ll find Review applications in the navigation.</p>
        </ReviewForm>
      </section>
      <h2 className="text-lg font-semibold">Validator grants ({grants.length})</h2>
      {!grants.length && <p className="mt-3 text-sm text-stone-600">No validators added. Only the platform admin can review applications.</p>}
      <ul className="mt-3 divide-y divide-stone-200 rounded-2xl bg-white">
        {grants.map((grant) => <li key={grant.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="min-w-0 break-words text-sm">
            <p className="font-semibold">{grant.profile.displayName}</p>
            <p>{grant.email}</p>
            <p className="mt-1 text-xs text-stone-600">Granted {formatScheduledAt(grant.grantedAt.toISOString())}</p>
            {grant.profile.email.toLowerCase() !== grant.email && <p className="text-amber-800">Email changed. Revoke this grant before replacing it.</p>}
          </div>
          <ReviewForm action={revokeValidator.bind(null, grant.id)} submit="Revoke access"
            confirmation={`Remove review access for ${grant.email}? Their Halina account and restaurant roles will stay intact.`} />
        </li>)}
      </ul>
    </main>
  );
}
