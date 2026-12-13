import Link from "next/link";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";

import { StudyDetailStudyFilter } from "@/components/study-detail-study-filter";
import type { Database, Tables } from "@/src/types/supabase";
import { createClient } from "@/utils/supabase/server";
import { buildStudySearchOptions } from "@/utils/study-search-options";
import { getStudyStatsEntryCounts } from "@/utils/supabase/study-stats";

const NEW_STYLE_MIN_STUDY_ID = 7;
const PAGE_SIZE = 1000;
const TIMING_CHECK_BATCH_SIZE = 32;

type StudySummary = Pick<
  Tables<"studies">,
  | "id"
  | "slug"
  | "description"
  | "start_datetime_utc"
  | "end_datetime_utc"
  | "created_datetime_utc"
>;

type AllStudiesPageProps = {
  searchParams: Promise<{ studyId?: string }>;
};

const getStudies = async (supabase: SupabaseClient<Database>): Promise<StudySummary[]> => {
  const studies: StudySummary[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("studies")
      .select("id, slug, description, start_datetime_utc, end_datetime_utc, created_datetime_utc")
      .gte("id", NEW_STYLE_MIN_STUDY_ID)
      .order("id", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw new Error(`Unable to load studies: ${error.message}`);
    const page = data ?? [];
    studies.push(...page);
    if (page.length < PAGE_SIZE) return studies;
  }
};

const getStudyLabel = (study: StudySummary) =>
  study.slug ? `${study.id} - ${study.slug}` : study.description ? `${study.id} - ${study.description}` : `Study ${study.id}`;

const getTimingAvailability = async (
  supabase: SupabaseClient<Database>,
  studies: StudySummary[],
) => {
  const navigationStudyIds = new Set<number>();
  const voteStudyIds = new Set<number>();

  for (let start = 0; start < studies.length; start += TIMING_CHECK_BATCH_SIZE) {
    const batch = studies.slice(start, start + TIMING_CHECK_BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async ({ id }) => {
        const [navigation, votes] = await Promise.all([
          supabase
            .from("study_caption_navigation_events")
            .select("id, study_caption_mappings!inner(study_id)")
            .eq("study_caption_mappings.study_id", id)
            .gte("time_to_next_caption_ms", 0)
            .limit(1),
          supabase
            .from("study_caption_vote_events")
            .select("id, study_caption_mappings!inner(study_id)")
            .eq("study_caption_mappings.study_id", id)
            .not("time_to_vote_ms", "is", null)
            .gte("time_to_vote_ms", 0)
            .limit(1),
        ]);

        if (navigation.error) throw new Error(`Unable to check navigation timing: ${navigation.error.message}`);
        if (votes.error) throw new Error(`Unable to check vote timing: ${votes.error.message}`);
        return {
          id,
          hasNavigationTiming: (navigation.data?.length ?? 0) > 0,
          hasVoteTiming: (votes.data?.length ?? 0) > 0,
        };
      }),
    );

    for (const result of results) {
      if (result.hasNavigationTiming) navigationStudyIds.add(result.id);
      if (result.hasVoteTiming) voteStudyIds.add(result.id);
    }
  }

  return { navigationStudyIds, voteStudyIds };
};

const parseStudyId = (value: string | undefined) => {
  const id = Number.parseInt(value ?? "", 10);
  return Number.isInteger(id) && id >= NEW_STYLE_MIN_STUDY_ID ? id : null;
};

export const dynamic = "force-dynamic";

export default async function AllStudiesPage({ searchParams }: AllStudiesPageProps) {
  const params = await searchParams;
  const selectedId = parseStudyId(params.studyId);
  if (selectedId !== null) redirect(`/study/${selectedId}/new-style-report`);

  const supabase = await createClient();
  const [studies, statsEntryCounts] = await Promise.all([
    getStudies(supabase),
    getStudyStatsEntryCounts(supabase),
  ]);
  const timingAvailability = await getTimingAvailability(supabase, studies);
  const options = buildStudySearchOptions(studies, statsEntryCounts, getStudyLabel).map((option) => ({
    ...option,
    hasNavigationTiming: timingAvailability.navigationStudyIds.has(option.id),
    hasVoteTiming: timingAvailability.voteStudyIds.has(option.id),
  }));

  return (
    <main className="page-shell min-h-screen px-4 py-6 text-foreground sm:p-6">
      <StudyDetailStudyFilter
        options={options}
        selectedStudyId={null}
        studyRouteSuffix="new-style-report"
        showVoteTimeFilter
        showNavigationTimeFilter
      >
        <section className="app-panel flex min-h-72 flex-col items-center justify-center rounded-2xl p-8 text-center">
          <p className="app-kicker text-xs font-semibold uppercase tracking-[0.2em]">Study archive</p>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight">All studies</h1>
          <p className="app-muted mt-2 max-w-md text-sm leading-6">
            Choose a study from the list to open its overview. Use the search and filters to find
            previous studies with the data you need.
          </p>
          <Link href="/" className="app-button mt-5 inline-flex rounded-lg px-4 py-2 text-sm font-medium">
            Back to dashboard
          </Link>
        </section>
      </StudyDetailStudyFilter>
    </main>
  );
}
