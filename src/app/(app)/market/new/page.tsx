import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { ListingForm } from "@/components/listing-form";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "New listing" };

export default async function NewListingPage() {
  await requireUser();
  return (
    <div className="mx-auto max-w-2xl">
      <Link href="/market" className="text-sm text-zinc-500 hover:underline">← Marketplace</Link>
      <div className="mt-2"><PageHeader title="Sell something" subtitle="Buyers will message you to arrange payment and delivery." /></div>
      <ListingForm />
    </div>
  );
}
