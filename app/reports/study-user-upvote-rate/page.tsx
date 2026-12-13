import { redirect } from "next/navigation";

import { StudyReportSelection } from "@/components/study-report-selection";

type Props = { searchParams: Promise<{ studyId?: string }> };

export const dynamic = "force-dynamic";

export default async function StudyUserUpvoteRateLanding({ searchParams }: Props) {
  const params = await searchParams;
  const studyId = Number.parseInt(params.studyId ?? "", 10);
  if (Number.isInteger(studyId) && studyId > 0) {
    redirect(`/study/${studyId}/user-upvote-rate`);
  }

  return <StudyReportSelection title="Participant Upvote Rates" studyRouteSuffix="user-upvote-rate" />;
}
