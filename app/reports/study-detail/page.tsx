import Link from "next/link";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";

import { StudyDetailStudyFilter } from "@/components/study-detail-study-filter";
import type { Database, Tables } from "@/src/types/supabase";
import { createClient } from "@/utils/supabase/server";
import { buildStudySearchOptions } from "@/utils/study-search-options";
import { getStudyStatsEntryCounts } from "@/utils/supabase/study-stats";

type LegacyStudyDetailPageProps = {
  searchParams: Promise<{
    studyId?: string;
    minVoteSeconds?: string;
    maxVoteSeconds?: string;
    minVoteMs?: string;
    maxVoteMs?: string;
  }>;
};

type StudySummary = Pick<
  Tables<"studies">,
  | "id"
  | "slug"
  | "description"
  | "start_datetime_utc"
  | "end_datetime_utc"
  | "created_datetime_utc"
>;

const PAGE_SIZE = 1000;

const parseStudyIdParam = (rawValue: string | undefined) => {
  if (!rawValue) {
    return null;
  }

  const parsed = Number.parseInt(rawValue, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return null;
  }

  return parsed;
};

const buildDestination = (
  studyId: number,
  minVoteSeconds: string | undefined,
  maxVoteSeconds: string | undefined,
  minVoteMs: string | undefined,
  maxVoteMs: string | undefined,
) => {
  const nextSearchParams = new URLSearchParams();
  const values = [
    ["minVoteSeconds", minVoteSeconds],
    ["maxVoteSeconds", maxVoteSeconds],
    ["minVoteMs", minVoteMs],
    ["maxVoteMs", maxVoteMs],
  ] as const;

  for (const [key, value] of values) {
    const trimmed = value?.trim();
    if (trimmed) {
      nextSearchParams.set(key, trimmed);
    }
  }

  const query = nextSearchParams.toString();
  const pathname = "/study/" + studyId + "/study-detail";

  return query ? pathname + "?" + query : pathname;
};

const getStudies = async (supabase: SupabaseClient<Database>) => {
  const studies: StudySummary[] = [];

  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("studies")
      .select("id, slug, description, start_datetime_utc, end_datetime_utc, created_datetime_utc")
      .order("id", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);

    if (error) {
      throw new Error("Unable to load studies: " + error.message);
    }

    const page = data ?? [];
    studies.push(...page);
    if (page.length < PAGE_SIZE) {
      return studies;
    }
  }
};

const getStudyLabel = (study: StudySummary) => {
  if (study.slug) {
    return study.id + " - " + study.slug;
  }

  if (study.description) {
    return study.id + " - " + study.description;
  }

  return "Study " + study.id;
};

export const dynamic = "force-dynamic";

export default async function LegacyStudyDetailPage({
  searchParams,
}: LegacyStudyDetailPageProps) {
  const params = await searchParams;
  const requestedStudyId = parseStudyIdParam(params.studyId);

  if (requestedStudyId !== null) {
    redirect(
      buildDestination(
        requestedStudyId,
        params.minVoteSeconds,
        params.maxVoteSeconds,
        params.minVoteMs,
        params.maxVoteMs,
      ),
    );
  }

  const supabase = await createClient();
  const [studies, statsEntryCounts] = await Promise.all([
    getStudies(supabase),
    getStudyStatsEntryCounts(supabase),
  ]);
  const studyDatesById = new Map(
    studies.map((study) => [
      study.id,
      {
        startDateTimeUtc: study.start_datetime_utc,
        endDateTimeUtc: study.end_datetime_utc,
      },
    ]),
  );
  const options = buildStudySearchOptions(studies, statsEntryCounts, getStudyLabel).map((option) => ({
    ...option,
    startDateTimeUtc: studyDatesById.get(option.id)?.startDateTimeUtc ?? null,
    endDateTimeUtc: studyDatesById.get(option.id)?.endDateTimeUtc ?? null,
  }));

  return (
    <main className="page-shell min-h-screen px-4 py-6 text-foreground sm:p-6">
      <StudyDetailStudyFilter options={options} selectedStudyId={null}>
        <section className="app-panel flex min-h-72 flex-col items-center justify-center rounded-2xl p-8 text-center">
          <p className="app-kicker text-xs font-semibold uppercase tracking-[0.2em]">
            Study Details
          </p>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight">
            Select a study
          </h1>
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
