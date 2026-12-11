import type { Metadata } from "next";
import { PageContainer } from "@/app/_components/shell/PageContainer";
import { GoogleAdsView } from "./GoogleAdsView";

export const metadata: Metadata = { title: "Google Ads · Shopify Theme Auditor" };

export default function GoogleAdsPage() {
  return (
    <PageContainer>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">Google Ads</h1>
        <p className="mt-1 max-w-3xl text-sm text-zinc-500">
          Each Google Ads account&apos;s balance, what it has spent this month and its budget for the month, read from the spend sheet your Google Ads script
          fills.
        </p>
      </div>
      <GoogleAdsView />
    </PageContainer>
  );
}
