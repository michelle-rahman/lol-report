import { redirect } from "next/navigation";

import { StudyReportSelection } from "@/components/study-report-selection";

type Props = { searchParams: Promise<{ studyId?: string; minVotes?: string }> };

export const dynamic = "force-dynamic";

export default async function StudyEngagementRiskLanding({ searchParams }: Props) {
  const params = await searchParams;
  const studyId = Number.parseInt(params.studyId ?? "", 10);
  if (Number.isInteger(studyId) && studyId > 0) {
    const query = params.minVotes ? `?minVotes=${encodeURIComponent(params.minVotes)}` : "";
    redirect(`/study/${studyId}/engagement-risk${query}`);
  }

  return <StudyReportSelection title="Participant Engagement" studyRouteSuffix="engagement-risk" />;
}
