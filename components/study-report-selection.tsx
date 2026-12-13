import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";

import { StudyDetailStudyFilter } from "@/components/study-detail-study-filter";
import type { Database, Tables } from "@/src/types/supabase";
import { createClient } from "@/utils/supabase/server";
import { buildStudySearchOptions } from "@/utils/study-search-options";
import { getStudyStatsEntryCounts } from "@/utils/supabase/study-stats";

type StudySummary = Pick<
  Tables<"studies">,
  | "id"
  | "slug"
  | "description"
  | "start_datetime_utc"
  | "end_datetime_utc"
  | "created_datetime_utc"
>;

type StudyReportSelectionProps = {
  title: string;
  studyRouteSuffix: string;
  showVoteTimeFilter?: boolean;
};

const PAGE_SIZE = 1000;

const loadStudies = async (supabase: SupabaseClient<Database>) => {
  const studies: StudySummary[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("studies")
      .select("id, slug, description, start_datetime_utc, end_datetime_utc, created_datetime_utc")
      .order("id", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`Unable to load studies: ${error.message}`);
    const page = data ?? [];
    studies.push(...page);
    if (page.length < PAGE_SIZE) return studies;
  }
};

const getStudyLabel = (study: StudySummary) =>
  study.slug
    ? `${study.id} - ${study.slug}`
    : study.description
      ? `${study.id} - ${study.description}`
      : `Study ${study.id}`;

export async function StudyReportSelection({
  title,
  studyRouteSuffix,
  showVoteTimeFilter = false,
}: StudyReportSelectionProps) {
  const supabase = await createClient();
  const [studies, statsEntryCounts] = await Promise.all([
    loadStudies(supabase),
    getStudyStatsEntryCounts(supabase),
  ]);
  const options = buildStudySearchOptions(studies, statsEntryCounts, getStudyLabel);

  return (
    <main className="page-shell min-h-screen px-4 py-6 text-foreground sm:p-6">
      <StudyDetailStudyFilter
        options={options}
        selectedStudyId={null}
        studyRouteSuffix={studyRouteSuffix}
        showVoteTimeFilter={showVoteTimeFilter}
      >
        <section className="app-panel flex min-h-72 flex-col items-center justify-center rounded-2xl p-8 text-center">
          <p className="app-kicker text-xs font-semibold uppercase tracking-[0.2em]">
            {title}
          </p>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight">Select a study</h1>
          <p className="app-muted mt-2 max-w-sm text-sm leading-6">
            Choose a study from the list on the left to view its statistics.
          </p>
          <Link
            href="/"
            className="app-button mt-5 inline-flex min-h-10 items-center rounded-lg px-4 py-2 text-sm font-medium transition"
          >
            Home
          </Link>
        </section>
      </StudyDetailStudyFilter>
    </main>
  );
}
