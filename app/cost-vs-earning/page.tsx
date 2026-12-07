import type { Metadata } from "next";
import { PageContainer } from "@/app/_components/shell/PageContainer";
import { CostVsEarningView } from "./CostVsEarningView";

export const metadata: Metadata = { title: "Cost vs Earning · Shopify Theme Auditor" };

export default function CostVsEarningPage() {
  return (
    <PageContainer>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">Cost vs Earning</h1>
        <p className="mt-1 max-w-3xl text-sm text-zinc-500">
          What each theme cost to make (hours x salary, from Product Team) against what it earned in the sales period you choose (our net share from the Sales
          sheets).
        </p>
      </div>
      <CostVsEarningView />
    </PageContainer>
  );
}
