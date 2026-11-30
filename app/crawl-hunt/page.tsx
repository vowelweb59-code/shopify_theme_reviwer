import type { Metadata } from "next";
import { PageContainer } from "@/app/_components/shell/PageContainer";

export const metadata: Metadata = { title: "Crawl Hunt · Shopify Theme Auditor" };

export default function CrawlHuntPage() {
  return (
    <PageContainer>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">Crawl Hunt</h1>
        <p className="mt-1 text-sm text-zinc-500">This tab is ready and empty. Tell me what Crawl Hunt should show here and I will build it.</p>
      </div>
    </PageContainer>
  );
}
