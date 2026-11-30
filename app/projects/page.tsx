import { istMonth } from "@/lib/service/chat/months";
import { ProductTeamPage } from "./_components/ProductTeamPage";

export const dynamic = "force-dynamic";

const VIEWS = ["projects", "deadlines", "team", "current-work", "attendance"] as const;

export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const initialView = VIEWS.find((v) => v === view) ?? "projects";
  return <ProductTeamPage initialView={initialView} initialMonth={istMonth(new Date())} />;
}
