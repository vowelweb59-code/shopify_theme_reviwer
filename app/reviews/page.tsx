import type { Metadata } from "next";
import { PageContainer } from "@/app/_components/shell/PageContainer";
import { ReviewsView } from "./_components/ReviewsView";

export const metadata: Metadata = { title: "Reviews · Shopify Theme Auditor" };

export default function ReviewsPage() {
  return (
    <PageContainer>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">Reviews</h1>
        <p className="mt-1 max-w-3xl text-sm text-zinc-500">
          Every store that bought a theme (from the sales sheets), and whether it left a review on the Shopify Theme Store. A review is matched to a customer
          when the reviewing store&apos;s name equals the buyer&apos;s shop name or domain. Reviews are read live from the Theme Store and refreshed every 12
          hours.
        </p>
      </div>
      <ReviewsView />
    </PageContainer>
  );
}
