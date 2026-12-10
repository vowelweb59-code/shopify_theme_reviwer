import { MemberReports } from "../../_components/MemberReports";

// A team member's daily reports from the Theme Status Group (opened from Product Team > Current Work).
export default async function MemberReportsPage({ params }: { params: Promise<{ memberId: string }> }) {
  const { memberId } = await params;
  return <MemberReports memberId={memberId} />;
}
