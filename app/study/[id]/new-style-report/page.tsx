import Link from "next/link";
import { notFound } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";

import { LocalStudyWindow } from "@/components/local-study-window";
import { MetricStatCard } from "@/components/metric-stat-card";
import { StudyDetailStudyFilter } from "@/components/study-detail-study-filter";
import type { Database, Tables } from "@/src/types/supabase";
import { formatDurationFromMinutes } from "@/utils/format-duration";
import { createClient } from "@/utils/supabase/server";
import { isPositiveStudyVote } from "@/utils/study-vote-events";
import { buildStudySearchOptions } from "@/utils/study-search-options";
import { getStudyStatsEntryCounts } from "@/utils/supabase/study-stats";

const NEW_STYLE_MIN_STUDY_ID = 7;
const OVERVIEW_INCLUDED_VOTER_MIN_VOTES = 10;
const QUERY_CHUNK_SIZE = 120;
const MIN_QUERY_CHUNK_SIZE = 1;
const QUERY_RETRY_ATTEMPTS = 3;
const QUERY_RETRY_BASE_DELAY_MS = 150;
const QUERY_PAGE_SIZE = 1000;
const MS_PER_MINUTE = 1000 * 60;

type NewStyleReportPageProps = {
  params: Promise<{
    id: string;
  }>;
  searchParams: Promise<{ latest?: string }>;
};

type StudySearchSummary = Pick<Tables<"studies">, "id" | "slug" | "description" | "start_datetime_utc" | "end_datetime_utc" | "created_datetime_utc">;

const getStudySearchSummaries = async (supabase: SupabaseClient<Database>): Promise<StudySearchSummary[]> => {
  const { data, error } = await supabase
    .from("studies")
    .select("id, slug, description, start_datetime_utc, end_datetime_utc, created_datetime_utc")
    .gte("id", NEW_STYLE_MIN_STUDY_ID)
    .order("id", { ascending: false });
  if (error) throw new Error(`Unable to load studies: ${error.message}`);
  return data ?? [];
};

const getStudySearchTimingAvailability = async (supabase: SupabaseClient<Database>, studies: StudySearchSummary[]) => {
  const hasVoteTiming = new Set<number>();
  const hasNavigationTiming = new Set<number>();
  const batchSize = 32;
  for (let start = 0; start < studies.length; start += batchSize) {
    const batch = studies.slice(start, start + batchSize);
    const availability = await Promise.all(batch.map(async (study) => {
      const [navigation, votes] = await Promise.all([
        supabase.from("study_caption_navigation_events").select("id, study_caption_mappings!inner(study_id)").eq("study_caption_mappings.study_id", study.id).gte("time_to_next_caption_ms", 0).limit(1),
        supabase.from("study_caption_vote_events").select("id, study_caption_mappings!inner(study_id)").eq("study_caption_mappings.study_id", study.id).not("time_to_vote_ms", "is", null).gte("time_to_vote_ms", 0).limit(1),
      ]);
      if (navigation.error) throw new Error(`Unable to check navigation timing: ${navigation.error.message}`);
      if (votes.error) throw new Error(`Unable to check vote timing: ${votes.error.message}`);
      return { id: study.id, hasNavigationTiming: Boolean(navigation.data?.length), hasVoteTiming: Boolean(votes.data?.length) };
    }));
    for (const study of availability) {
      if (study.hasNavigationTiming) hasNavigationTiming.add(study.id);
      if (study.hasVoteTiming) hasVoteTiming.add(study.id);
    }
  }
  return { hasVoteTiming, hasNavigationTiming };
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

type StudyCaptionMappingRow = Pick<
  Tables<"study_caption_mappings">,
  "id" | "study_id" | "caption_id"
>;

type StudyCaptionNavigationEventRow = Pick<
  Tables<"study_caption_navigation_events">,
  | "profile_id"
  | "study_caption_mapping_id"
  | "time_to_next_caption_ms"
  | "session_id"
>;

type StudyCaptionVoteEventRow = Pick<
  Tables<"study_caption_vote_events">,
  | "id"
  | "profile_id"
  | "caption_id"
  | "study_caption_mapping_id"
  | "time_to_vote_ms"
  | "session_id"
  | "created_datetime_utc"
  | "vote_value"
>;

type SupabaseQueryResult<TRow> = {
  data: TRow[] | null;
  error: { message: string } | null;
};

type NewStyleReport = {
  study: StudySummary;
  distinct_users: number;
  total_votes: number;
  distinct_voters: number;
  total_upvotes: number;
  study_upvote_rate: number | null;
  caption_count: number;
  captions_with_votes: number;
  highest_user_upvote_rate: number | null;
  users_with_minimum_votes: number;
  user_captions_seen: number;
  user_captions_liked: number;
  fastest_voting_span_minutes: number | null;
  median_voting_span_minutes: number | null;
  like_rate: number | null;
  median_time_to_next_caption_minutes: number | null;
  median_time_to_vote_minutes: number | null;
};

const roundNumber = (value: number, digits = 4) => Number(value.toFixed(digits));

const parseStudyIdParam = (rawValue: string) => {
  const parsed = Number.parseInt(rawValue, 10);
  if (!Number.isInteger(parsed) || parsed < NEW_STYLE_MIN_STUDY_ID) {
    return null;
  }

  return parsed;
};

const wait = (ms: number): Promise<void> =>
  new Promise((resolve: () => void) => {
    setTimeout(() => resolve(), ms);
  });

const isLikelyTransientFetchError = (message: string) => {
  const normalized = message.toLowerCase();

  return (
    normalized.includes("fetch failed") ||
    normalized.includes("failed to fetch") ||
    normalized.includes("network") ||
    normalized.includes("timed out") ||
    normalized.includes("econnreset") ||
    normalized.includes("socket hang up")
  );
};

const chunkArray = <T,>(items: T[], chunkSize: number): T[][] => {
  if (items.length === 0) {
    return [];
  }

  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += chunkSize) {
    chunks.push(items.slice(index, index + chunkSize));
  }

  return chunks;
};

const fetchRowsWithPagination = async <TRow,>({
  contextLabel,
  pageSize = QUERY_PAGE_SIZE,
  runQuery,
}: {
  contextLabel: string;
  pageSize?: number;
  runQuery: (from: number, to: number) => Promise<SupabaseQueryResult<TRow>>;
}): Promise<TRow[]> => {
  for (let attempt = 1; attempt <= QUERY_RETRY_ATTEMPTS; attempt += 1) {
    try {
      const rows: TRow[] = [];
      let from = 0;

      while (true) {
        const to = from + pageSize - 1;
        const { data, error } = await runQuery(from, to);
        if (error) {
          throw new Error(error.message);
        }

        const pageRows = data ?? [];
        rows.push(...pageRows);
        if (pageRows.length < pageSize) {
          return rows;
        }

        from += pageSize;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown query error";
      const transient = isLikelyTransientFetchError(message);
      const hasRemainingRetries = attempt < QUERY_RETRY_ATTEMPTS;
      if (transient && hasRemainingRetries) {
        await wait(QUERY_RETRY_BASE_DELAY_MS * attempt);
        continue;
      }

      throw new Error(`Unable to load ${contextLabel}: ${message}`);
    }
  }

  throw new Error(`Unable to load ${contextLabel}: exhausted retries`);
};

const fetchRowsWithAdaptiveChunks = async <TRow,>({
  ids,
  contextLabel,
  pageSize = QUERY_PAGE_SIZE,
  runQuery,
}: {
  ids: string[];
  contextLabel: string;
  pageSize?: number;
  runQuery: (chunk: string[], from: number, to: number) => Promise<SupabaseQueryResult<TRow>>;
}): Promise<TRow[]> => {
  const rows: TRow[] = [];

  const fetchChunk = async (chunk: string[]): Promise<void> => {
    for (let attempt = 1; attempt <= QUERY_RETRY_ATTEMPTS; attempt += 1) {
      try {
        const chunkRows: TRow[] = [];
        let from = 0;

        while (true) {
          const to = from + pageSize - 1;
          const { data, error } = await runQuery(chunk, from, to);
          if (error) {
            throw new Error(error.message);
          }

          const pageRows = data ?? [];
          chunkRows.push(...pageRows);
          if (pageRows.length < pageSize) {
            break;
          }

          from += pageSize;
        }

        rows.push(...chunkRows);
        return;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown query error";
        const transient = isLikelyTransientFetchError(message);
        const hasRemainingRetries = attempt < QUERY_RETRY_ATTEMPTS;
        if (transient && hasRemainingRetries) {
          await wait(QUERY_RETRY_BASE_DELAY_MS * attempt);
          continue;
        }

        const canSplitChunk = transient && chunk.length > MIN_QUERY_CHUNK_SIZE;
        if (canSplitChunk) {
          const midpoint = Math.ceil(chunk.length / 2);
          await fetchChunk(chunk.slice(0, midpoint));
          await fetchChunk(chunk.slice(midpoint));
          return;
        }

        throw new Error(`Unable to load ${contextLabel}: ${message}`);
      }
    }
  };

  for (const chunk of chunkArray(ids, QUERY_CHUNK_SIZE)) {
    await fetchChunk(chunk);
  }

  return rows;
};

const getStudyById = async (
  supabase: SupabaseClient<Database>,
  studyId: number,
): Promise<StudySummary | null> => {
  const { data, error } = await supabase
    .from("studies")
    .select("id, slug, description, start_datetime_utc, end_datetime_utc, created_datetime_utc")
    .eq("id", studyId)
    .maybeSingle();

  if (error) {
    throw new Error(`Unable to load study ${studyId}: ${error.message}`);
  }

  return data;
};

const getStudyCaptionMappings = async (
  supabase: SupabaseClient<Database>,
  studyId: number,
): Promise<StudyCaptionMappingRow[]> =>
  fetchRowsWithPagination<StudyCaptionMappingRow>({
    contextLabel: "study caption mappings",
    runQuery: async (from, to) =>
      (await supabase
        .from("study_caption_mappings")
        .select("id, study_id, caption_id")
        .eq("study_id", studyId)
        .order("id", { ascending: true })
        .range(from, to)) as SupabaseQueryResult<StudyCaptionMappingRow>,
  });

const getNavigationEventsByStudyCaptionMappingId = async (
  supabase: SupabaseClient<Database>,
  studyCaptionMappingIds: number[],
): Promise<StudyCaptionNavigationEventRow[]> => {
  if (studyCaptionMappingIds.length === 0) {
    return [];
  }

  return fetchRowsWithAdaptiveChunks<StudyCaptionNavigationEventRow>({
    ids: studyCaptionMappingIds.map(String),
    contextLabel: "study caption navigation events",
    runQuery: async (chunk, from, to) =>
      (await supabase
        .from("study_caption_navigation_events")
        .select(
          "profile_id, study_caption_mapping_id, time_to_next_caption_ms, session_id",
        )
        .in(
          "study_caption_mapping_id",
          chunk.map((value) => Number.parseInt(value, 10)),
        )
        .order("created_datetime_utc", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)) as SupabaseQueryResult<StudyCaptionNavigationEventRow>,
  });
};

const getVoteEventsByStudyCaptionMappingId = async (
  supabase: SupabaseClient<Database>,
  studyCaptionMappingIds: number[],
): Promise<StudyCaptionVoteEventRow[]> => {
  if (studyCaptionMappingIds.length === 0) {
    return [];
  }

  return fetchRowsWithAdaptiveChunks<StudyCaptionVoteEventRow>({
    ids: studyCaptionMappingIds.map(String),
    contextLabel: "study caption vote events",
    runQuery: async (chunk, from, to) =>
      (await supabase
        .from("study_caption_vote_events")
        .select(
          "profile_id, study_caption_mapping_id, time_to_vote_ms, session_id, created_datetime_utc, vote_value",
        )
        .in(
          "study_caption_mapping_id",
          chunk.map((value) => Number.parseInt(value, 10)),
        )
        .order("created_datetime_utc", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)) as SupabaseQueryResult<StudyCaptionVoteEventRow>,
  });
};

const getStudyLabel = (study: StudySummary) => {
  if (study.slug) {
    return `${study.id} - ${study.slug}`;
  }

  if (study.description) {
    return `${study.id} - ${study.description}`;
  }

  return `Study ${study.id}`;
};

const computeMedian = (values: number[]) => {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((left, right) => left - right);
  const middleIndex = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 1) {
    return sorted[middleIndex];
  }

  return (sorted[middleIndex - 1] + sorted[middleIndex]) / 2;
};

const computeMedianMinutesFromMs = (values: number[]) => {
  const medianMs = computeMedian(values.filter((value) => Number.isFinite(value) && value >= 0));

  return medianMs === null ? null : roundNumber(medianMs / MS_PER_MINUTE, 2);
};

const computeRate = (numerator: number, denominator: number) =>
  denominator === 0 ? null : roundNumber(numerator / denominator, 4);

const getEventMatchKey = ({
  profile_id,
  study_caption_mapping_id,
  session_id,
}: {
  profile_id: string;
  study_caption_mapping_id: number | null;
  session_id: string | null;
}) => {
  if (study_caption_mapping_id === null) {
    return null;
  }

  return `${profile_id}|${study_caption_mapping_id}|${session_id ?? "no-session"}`;
};

const buildNewStyleReport = ({
  study,
  mappings,
  navigationRows,
  voteRows,
}: {
  study: StudySummary;
  mappings: StudyCaptionMappingRow[];
  navigationRows: StudyCaptionNavigationEventRow[];
  voteRows: StudyCaptionVoteEventRow[];
}): NewStyleReport => {
  const distinctUsers = new Set<string>();
  const distinctVoters = new Set<string>();
  const seenUserCaptionPairs = new Set<string>();
  const likedUserCaptionPairs = new Set<string>();
  const captionsWithVotes = new Set<number>();
  const votesByUser = new Map<string, { total: number; upvotes: number; timestamps: number[] }>();
  const sameSessionVoteKeys = new Set<string>();

  for (const vote of voteRows) {
    const key = getEventMatchKey(vote);
    if (key) sameSessionVoteKeys.add(key);

    const user = votesByUser.get(vote.profile_id) ?? { total: 0, upvotes: 0, timestamps: [] };
    user.total += 1;
    if (isPositiveStudyVote(vote.vote_value)) user.upvotes += 1;
    const timestamp = Date.parse(vote.created_datetime_utc);
    if (Number.isFinite(timestamp)) user.timestamps.push(timestamp);
    votesByUser.set(vote.profile_id, user);
    distinctVoters.add(vote.profile_id);
    distinctUsers.add(vote.profile_id);
    if (vote.study_caption_mapping_id !== null) captionsWithVotes.add(vote.study_caption_mapping_id);
  }

  const nextCaptionTimes = navigationRows
    .map((row) => row.time_to_next_caption_ms)
    .filter((value) => Number.isFinite(value) && value >= 0);
  const voteTimes = voteRows
    .map((row) => row.time_to_vote_ms)
    .filter((value): value is number => value !== null && Number.isFinite(value) && value >= 0);
  const votingSpans: number[] = [];
  const userRates: number[] = [];
  let includedVoters = 0;
  let totalUpvotes = 0;

  for (const user of votesByUser.values()) {
    totalUpvotes += user.upvotes;
    userRates.push(user.upvotes / user.total);
    if (user.total >= OVERVIEW_INCLUDED_VOTER_MIN_VOTES) includedVoters += 1;
    if (user.total >= 2 && user.timestamps.length >= 2) {
      votingSpans.push((Math.max(...user.timestamps) - Math.min(...user.timestamps)) / MS_PER_MINUTE);
    }
  }

  for (const event of navigationRows) {
    if (event.study_caption_mapping_id === null) continue;
    distinctUsers.add(event.profile_id);
    const pair = `${event.profile_id}|${event.study_caption_mapping_id}`;
    seenUserCaptionPairs.add(pair);
    const key = getEventMatchKey(event);
    if (key !== null && sameSessionVoteKeys.has(key)) likedUserCaptionPairs.add(pair);
  }

  const validUserRates = userRates.filter(Number.isFinite);
  const totalVotes = voteRows.length;
  const medianSpan = computeMedian(votingSpans);
  const fastestSpan = votingSpans.length ? Math.min(...votingSpans) : null;

  return {
    study,
    distinct_users: distinctUsers.size,
    total_votes: totalVotes,
    distinct_voters: distinctVoters.size,
    total_upvotes: totalUpvotes,
    study_upvote_rate: computeRate(totalUpvotes, totalVotes),
    caption_count: mappings.length,
    captions_with_votes: captionsWithVotes.size,
    highest_user_upvote_rate: validUserRates.length ? Math.max(...validUserRates) : null,
    users_with_minimum_votes: includedVoters,
    user_captions_seen: seenUserCaptionPairs.size,
    user_captions_liked: likedUserCaptionPairs.size,
    fastest_voting_span_minutes: fastestSpan === null ? null : roundNumber(fastestSpan, 2),
    median_voting_span_minutes: medianSpan === null ? null : roundNumber(medianSpan, 2),
    like_rate: computeRate(likedUserCaptionPairs.size, seenUserCaptionPairs.size),
    median_time_to_next_caption_minutes: computeMedianMinutesFromMs(nextCaptionTimes),
    median_time_to_vote_minutes: computeMedianMinutesFromMs(voteTimes),
  };
};

const formatPercent = (value: number | null) => {
  if (value === null || !Number.isFinite(value)) {
    return "n/a";
  }

  return `${(value * 100).toFixed(2)}%`;
};

export const dynamic = "force-dynamic";

export default async function NewStyleReportPage({ params: routeParams, searchParams }: NewStyleReportPageProps) {
  const [{ id }, query] = await Promise.all([routeParams, searchParams]);
  const isLatestDashboardView = query.latest === "1";
  const requestedStudyId = parseStudyIdParam(id);
  if (requestedStudyId === null) {
    notFound();
  }

  const supabase = await createClient();
  const [selectedStudy, mappings, studies, statsEntryCounts] = await Promise.all([
    getStudyById(supabase, requestedStudyId),
    getStudyCaptionMappings(supabase, requestedStudyId),
    isLatestDashboardView ? Promise.resolve([] as StudySearchSummary[]) : getStudySearchSummaries(supabase),
    isLatestDashboardView ? Promise.resolve(null) : getStudyStatsEntryCounts(supabase),
  ]);
  if (selectedStudy === null) {
    notFound();
  }

  const mappingIds = mappings.map((mapping) => mapping.id);
  const [navigationRows, voteRows] = await Promise.all([
    getNavigationEventsByStudyCaptionMappingId(supabase, mappingIds),
    getVoteEventsByStudyCaptionMappingId(supabase, mappingIds),
  ]);
  const report = buildNewStyleReport({
    study: selectedStudy,
    mappings,
    navigationRows,
    voteRows,
  });
  const hasStudyInteractionData = navigationRows.length > 0 || voteRows.length > 0;
  const timingAvailability = isLatestDashboardView
    ? { hasVoteTiming: new Set<number>(), hasNavigationTiming: new Set<number>() }
    : await getStudySearchTimingAvailability(supabase, studies);
  const studySearchOptions = buildStudySearchOptions(studies, statsEntryCounts, (study) =>
    study.slug ? `${study.id} - ${study.slug}` : study.description ? `${study.id} - ${study.description}` : `Study ${study.id}`,
  ).map((option) => ({
    ...option,
    hasVoteTiming: timingAvailability.hasVoteTiming.has(option.id),
    hasNavigationTiming: timingAvailability.hasNavigationTiming.has(option.id),
  }));

  return (
    <main className="page-shell min-h-screen px-4 py-6 text-foreground sm:p-6">
      <StudyDetailStudyFilter enabled={!isLatestDashboardView} options={studySearchOptions} selectedStudyId={report.study.id} studyRouteSuffix="new-style-report" showVoteTimeFilter showNavigationTimeFilter>
      <section className="app-panel min-w-0 space-y-6 rounded-2xl p-5 sm:p-6">
        <header className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="app-kicker text-xs font-semibold uppercase tracking-[0.24em]">
                Humor Study Stats
              </p>
              <h1 className="text-2xl font-semibold">Study Overview</h1>
            </div>
            <div className="flex flex-wrap gap-2">
              {isLatestDashboardView && hasStudyInteractionData ? (
                <Link
                  href="/reports/new-style-report"
                  className="app-button app-button-primary inline-flex rounded-lg px-4 py-2 text-sm font-semibold transition"
                >
                  Browse all studies
                </Link>
              ) : null}
              <Link
                href="/"
                className="app-button inline-flex rounded-lg px-3 py-2 text-sm font-medium transition"
              >
                Home
              </Link>
            </div>
          </div>

          <section className="app-card rounded-xl p-5">
            <p className="app-kicker text-xs font-semibold uppercase tracking-[0.2em]">
              Current Study
            </p>
            <p className="mt-2 text-2xl font-bold sm:text-3xl">{getStudyLabel(report.study)}</p>
            <p className="app-muted mt-2 text-sm">
              Study window:{" "}
              <LocalStudyWindow
                start={report.study.start_datetime_utc ?? report.study.created_datetime_utc}
                end={report.study.end_datetime_utc}
              />
            </p>
          </section>

          {!hasStudyInteractionData ? (
            <aside
              role="status"
              className="rounded-xl border border-amber-300/70 bg-amber-100/80 px-4 py-3 text-amber-950 shadow-sm dark:border-amber-300/30 dark:bg-amber-300/10 dark:text-amber-100"
            >
              <p className="text-sm font-semibold">
                This study has 0 users and no collected interaction data.
              </p>
              {isLatestDashboardView ? (
                <div className="mt-2 flex flex-wrap items-center gap-3 text-sm opacity-90">
                  <span>To find studies with recorded data, press:</span>
                  <Link
                    href="/reports/new-style-report"
                    className="app-button app-button-primary inline-flex min-h-10 items-center rounded-lg px-4 py-2 font-semibold opacity-100 transition"
                  >
                    Browse all studies
                  </Link>
                </div>
              ) : (
                <p className="mt-1 text-sm opacity-90">
                  Use the study search on the left to explore reports with recorded data.
                </p>
              )}
            </aside>
          ) : null}


        </header>

        <section className="grid gap-3 md:grid-cols-2">
          <MetricStatCard
            label="Total Votes"
            explanation="The number of recorded vote events mapped to captions in this study."
            note={hasStudyInteractionData && report.total_votes === 0 ? "No vote records were collected. Set Filter by logged entries to At least 1 entry to find studies with recorded activity." : undefined}
            className="app-card app-stat-card-teal rounded-xl p-5 sm:p-6"
          >
            <p className="mt-2 text-4xl font-semibold sm:text-5xl">{report.total_votes.toLocaleString()}</p>
          </MetricStatCard>
          <MetricStatCard
            label="Distinct Voters"
            explanation="The number of unique profiles that submitted at least one vote in this study."
            note={hasStudyInteractionData && report.distinct_voters === 0 ? "No users submitted votes. Set Filter by logged entries to At least 1 entry to find studies with recorded activity." : undefined}
            className="app-card app-stat-card-amber rounded-xl p-5 sm:p-6"
          >
            <p className="mt-2 text-4xl font-semibold sm:text-5xl">{report.distinct_voters.toLocaleString()}</p>
          </MetricStatCard>
        </section>

        <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <MetricStatCard
            label="Users with Activity"
            explanation="Unique people with at least one mapped caption-navigation event or vote event in this study."
            note={hasStudyInteractionData && report.distinct_users === 0 ? "No users recorded a vote or caption-navigation event. Set Filter by logged entries to At least 1 entry to find studies with recorded activity." : undefined}
            className="app-card app-stat-card-sky rounded-xl p-4"
          >
            <p className="mt-2 text-2xl font-semibold">{report.distinct_users.toLocaleString()}</p>
          </MetricStatCard>
          <MetricStatCard
            label="Study Upvote Rate"
            explanation="Votes marked Funny or Very funny divided by all recorded vote events in the study."
            note={hasStudyInteractionData ? (report.study_upvote_rate === null ? "No votes were recorded, so this rate cannot be calculated. Set Filter by logged entries to At least 1 entry to find studies with vote data." : report.study_upvote_rate === 0 ? "This is a measured 0%: no votes were marked Funny or Very funny." : undefined) : undefined}
            className="app-card app-stat-card-rose rounded-xl p-4"
          >
            <p className="mt-2 text-2xl font-semibold">{formatPercent(report.study_upvote_rate)}</p>
            <p className="app-muted mt-1 text-xs">{report.total_upvotes.toLocaleString()} upvotes</p>
          </MetricStatCard>
          <MetricStatCard
            label="Caption Coverage"
            explanation="Mapped captions with at least one recorded vote, out of all captions mapped to this study."
            note={hasStudyInteractionData && (report.caption_count === 0 || report.captions_with_votes === 0) ? "No mapped captions received votes. Set Filter by logged entries to At least 1 entry to find studies with recorded activity." : undefined}
            className="app-card app-stat-card-teal rounded-xl p-4"
          >
            <p className="mt-2 text-2xl font-semibold">
              {report.captions_with_votes.toLocaleString()} / {report.caption_count.toLocaleString()}
            </p>
            <p className="app-muted mt-1 text-xs">
              {report.caption_count === 0 ? "No mapped captions" : formatPercent(computeRate(report.captions_with_votes, report.caption_count))} with a vote
            </p>
          </MetricStatCard>
          <MetricStatCard
            label="Median Time to Vote"
            explanation="The median non-negative time_to_vote_ms across this study’s vote events, converted to minutes."
            note={hasStudyInteractionData && report.median_time_to_vote_minutes === null ? "Vote timing was not collected for this study. Turn on “Only studies with vote time data” in the study search to find reports with this metric." : undefined}
            className="app-card rounded-xl p-4"
          >
            <p className="mt-2 text-2xl font-semibold">{formatDurationFromMinutes(report.median_time_to_vote_minutes)}</p>
          </MetricStatCard>
          <MetricStatCard
            label="Median Time to Next Caption"
            explanation="The median recorded time_to_next_caption_ms across caption-navigation events, converted to minutes."
            note={hasStudyInteractionData && report.median_time_to_next_caption_minutes === null ? "Navigation timing was not collected for this study. Turn on “Only studies with navigation time data” in the study search to find reports with this metric." : undefined}
            className="app-card app-stat-card-sky rounded-xl p-4"
          >
            <p className="mt-2 text-2xl font-semibold">{formatDurationFromMinutes(report.median_time_to_next_caption_minutes)}</p>
          </MetricStatCard>
          <MetricStatCard
            label="Like Rate"
            explanation="Distinct user-caption pairs with a same-session vote divided by distinct user-caption pairs seen in caption-navigation events."
            note={hasStudyInteractionData ? (report.like_rate === null ? "No caption-view pairs were recorded, so this rate cannot be calculated. Turn on “Only studies with navigation time data” in the study search to find reports with this metric." : report.like_rate === 0 ? "This is a measured 0%: no viewed user-caption pair had a same-session vote." : undefined) : undefined}
            className="app-card app-stat-card-amber rounded-xl p-4"
          >
            <p className="mt-2 text-2xl font-semibold">{formatPercent(report.like_rate)}</p>
            <p className="app-muted mt-1 text-xs">
              {report.user_captions_liked.toLocaleString()} liked / {report.user_captions_seen.toLocaleString()} seen
            </p>
          </MetricStatCard>
          <MetricStatCard
            label="Voters with 10+ Votes"
            explanation="Unique voters who submitted at least 10 votes. This matches the default minimum-vote cohort used by the engagement-risk report."
            note={hasStudyInteractionData && report.users_with_minimum_votes === 0 ? "No voter reached the 10-vote threshold. Use the logged-entries filter to find studies with more recorded activity." : undefined}
            className="app-card app-stat-card-rose rounded-xl p-4"
          >
            <p className="mt-2 text-2xl font-semibold">{report.users_with_minimum_votes.toLocaleString()}</p>
          </MetricStatCard>
          <MetricStatCard
            label="Fastest Voting Span"
            explanation="The shortest first-to-last vote duration among users who submitted at least two votes."
            note={hasStudyInteractionData ? (report.fastest_voting_span_minutes === null ? "A span needs at least two timestamped votes from one user. Sorting by entries or setting a higher entry minimum can help find more active studies." : report.fastest_voting_span_minutes === 0 ? "This is a measured zero-second span at the report’s display precision." : undefined) : undefined}
            className="app-card app-stat-card-teal rounded-xl p-4"
          >
            <p className="mt-2 text-2xl font-semibold">{formatDurationFromMinutes(report.fastest_voting_span_minutes)}</p>
          </MetricStatCard>
          <MetricStatCard
            label="Median Voting Span"
            explanation="The median first-to-last vote duration across users who submitted at least two votes."
            note={hasStudyInteractionData ? (report.median_voting_span_minutes === null ? "A span needs at least two timestamped votes from one user. Sorting by entries or setting a higher entry minimum can help find more active studies." : report.median_voting_span_minutes === 0 ? "This is a measured zero-second median at the report’s display precision." : undefined) : undefined}
            className="app-card app-stat-card-sky rounded-xl p-4"
          >
            <p className="mt-2 text-2xl font-semibold">{formatDurationFromMinutes(report.median_voting_span_minutes)}</p>
          </MetricStatCard>
          <MetricStatCard
            label="Highest Individual Upvote Rate"
            explanation="The highest per-user rate of Funny or Very funny votes divided by all votes cast by that user in this study."
            note={hasStudyInteractionData ? (report.highest_user_upvote_rate === null ? "No vote records are available for this calculation. Set Filter by logged entries to At least 1 entry to find studies with votes." : report.highest_user_upvote_rate === 0 ? "This is a measured 0%: no user cast a Funny or Very funny vote." : undefined) : undefined}
            className="app-card app-stat-card-rose rounded-xl p-4"
          >
            <p className="mt-2 text-2xl font-semibold">{formatPercent(report.highest_user_upvote_rate)}</p>
          </MetricStatCard>
        </section>

      </section>
      </StudyDetailStudyFilter>
    </main>
  );
}
