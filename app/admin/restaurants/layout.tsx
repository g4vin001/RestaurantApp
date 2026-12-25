import Link from "next/link";
import type { ReactNode } from "react";
import { requireReviewer } from "@/lib/admin/validators";

export default async function RestaurantAdminLayout({ children }: { children: ReactNode }) {
  const { grantId } = await requireReviewer();
  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:py-12">
      <nav aria-label="Administration" className="mb-6 flex flex-wrap gap-x-6 gap-y-2 border-b border-stone-200 pb-4 text-sm font-semibold text-emerald-900">
        {grantId ? <span>Restaurant validator</span> : <Link href="/admin">Platform administration</Link>}
        <Link href="/admin/restaurants">Applications</Link>
        {!grantId && <Link href="/admin/restaurants?view=listings">Restaurant listings</Link>}
      </nav>
      {children}
    </main>
  );
}
