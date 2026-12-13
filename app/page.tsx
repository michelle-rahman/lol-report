import { createClient } from "@/utils/supabase/server";
import Link from "next/link";

const NEW_STYLE_MIN_STUDY_ID = 7;

const studyDateFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "America/New_York",
});

const formatStudyDate = (value: string | null) => {
  if (!value) return null;

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : studyDateFormatter.format(date);
};

const reportCardClassName =
  "overflow-hidden rounded-xl border border-[var(--button-border)] bg-[var(--button-bg)] transition";

function ReportLink({
  href,
  title,
  description,
  includes,
}: {
  href: string | null;
  title: string;
  description: string;
  includes: string[];
}) {
  const content = (
    <>
      <span>
        <span className="block text-base font-semibold">{title}</span>
        <span className="app-muted mt-0.5 block text-xs">{description}</span>
      </span>
      <span aria-hidden="true" className="app-muted text-lg transition group-hover:translate-x-0.5">
        →
      </span>
    </>
  );

  return (
    <article className={reportCardClassName}>
      {href ? (
        <Link
          href={href}
          className="group flex min-h-16 items-center justify-between gap-4 px-4 py-3 hover:bg-[var(--button-hover)]"
        >
          {content}
        </Link>
      ) : (
        <div aria-disabled="true" className="flex min-h-16 cursor-not-allowed items-center justify-between gap-4 px-4 py-3 opacity-50">
          {content}
        </div>
      )}
      <details className="group border-t border-[var(--button-border)] px-4">
        <summary className="app-muted flex min-h-9 cursor-pointer list-none items-center justify-between gap-3 text-[11px] font-normal marker:content-none hover:text-foreground">
          <span>What’s included</span>
          <span aria-hidden="true" className="transition group-open:rotate-180">⌄</span>
        </summary>
        <ul className="app-muted list-disc space-y-1 pb-3 pl-4 pt-1 text-xs leading-5">
          {includes.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </details>
    </article>
  );
}

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [
    { data: studies, error: studiesError },
    { data: newStyleStudies, error: newStyleStudiesError },
  ] = await Promise.all([
    supabase.from("studies").select("id").order("id", { ascending: false }).limit(1),
    supabase
      .from("studies")
      .select("id, slug, description, start_datetime_utc, end_datetime_utc, created_datetime_utc")
      .gte("id", NEW_STYLE_MIN_STUDY_ID)
      .order("id", { ascending: false })
      .limit(1),
  ]);

  if (studiesError) {
    throw new Error("Unable to load studies: " + studiesError.message);
  }

  if (newStyleStudiesError) {
    throw new Error("Unable to load new style studies: " + newStyleStudiesError.message);
  }

  const latestStudyId = studies?.[0]?.id ?? null;
  const latestNewStyleStudy = newStyleStudies?.[0] ?? null;
  const latestNewStyleStudyId = latestNewStyleStudy?.id ?? null;
  const latestStudyTitle = latestNewStyleStudy?.slug
    ?? latestNewStyleStudy?.description
    ?? (latestNewStyleStudyId ? "Study " + latestNewStyleStudyId : null);
  const latestStudyStart = formatStudyDate(
    latestNewStyleStudy?.start_datetime_utc ?? latestNewStyleStudy?.created_datetime_utc ?? null,
  );
  const latestStudyEnd = formatStudyDate(latestNewStyleStudy?.end_datetime_utc ?? null);
  const studyWindow = latestStudyStart
    ? latestStudyStart + (latestStudyEnd ? " – " + latestStudyEnd : "")
    : "Dates unavailable";

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <main className="page-shell flex-1 px-5 py-8 sm:px-8 sm:py-12">
        <div className="mx-auto w-full max-w-6xl space-y-8">
          <section className="flex flex-wrap items-end justify-between gap-3">
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Admin dashboard
            </h1>
            {user?.email ? <p className="app-muted text-xs">{user.email}</p> : null}
          </section>

          <Link
            href="/reports/new-style-report"
            className="app-button app-button-primary flex min-h-14 w-full items-center justify-center rounded-2xl px-6 py-4 text-base font-semibold transition sm:min-h-16 sm:text-lg"
          >
            Browse all studies
          </Link>

          <section
            className="app-panel rounded-3xl p-5 sm:p-7"
            aria-labelledby="latest-study-heading"
          >
            <div className="flex flex-wrap items-center justify-between gap-5">
              <div className="min-w-0">
                <p className="app-kicker text-xs font-semibold uppercase tracking-[0.18em]">
                  Latest study report
                </p>
                <h2 id="latest-study-heading" className="mt-2 break-words text-xl font-semibold sm:text-2xl">
                  {latestStudyTitle ?? "No study available"}
                </h2>
                {latestStudyTitle ? <p className="app-muted mt-1 text-sm">{studyWindow}</p> : null}
              </div>
              {latestNewStyleStudyId ? (
                <Link
                  href={"/study/" + latestNewStyleStudyId + "/new-style-report?latest=1"}
                  className="app-button app-button-primary inline-flex min-h-11 w-full items-center justify-center rounded-xl px-5 py-2.5 text-sm font-semibold transition sm:w-auto"
                >
                  Open report
                </Link>
              ) : null}
            </div>
          </section>

          <section
            aria-labelledby="reports-heading"
            className="mt-10 space-y-4 border-t border-[var(--button-border)] pt-8 sm:mt-12 sm:pt-10"
          >
            <h2 id="reports-heading" className="text-xl font-semibold tracking-tight">
              Detailed Reports
            </h2>
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="app-panel rounded-2xl p-4 sm:p-5" aria-labelledby="study-reports-heading">
                <h3 id="study-reports-heading" className="mb-3 text-sm font-semibold">
                  For one study
                </h3>
                <div className="grid gap-2">
                  <ReportLink
                    href="/reports/study-detail"
                    title="Study details"
                    description="Votes and caption results"
                    includes={[
                      "Total votes and vote distribution",
                      "Vote timing summary",
                      "Caption-by-caption vote coverage",
                    ]}
                  />
                  <ReportLink
                    href="/reports/study-engagement-risk"
                    title="Participant engagement"
                    description="Voting patterns and timing"
                    includes={[
                      "Participation risk scores by user",
                      "Voting speed and agreement with study consensus",
                      "Vote-pattern variety and polarity",
                    ]}
                  />
                  <ReportLink
                    href="/reports/study-vote-timing"
                    title="Voting span"
                    description="Time spent voting"
                    includes={[
                      "Time from each user’s first to last vote",
                      "Vote counts and voting-span summary",
                      "Sortable participant breakdown",
                    ]}
                  />
                  <ReportLink
                    href="/reports/study-user-upvote-rate"
                    title="Participant upvote rates"
                    description="Compare individual voting rates"
                    includes={[
                      "Upvote percentage for each participant",
                      "Vote and upvote counts behind each rate",
                      "Ranked participant breakdown",
                    ]}
                  />
                  <ReportLink
                    href="/reports/selected-user-report"
                    title="Selected participants"
                    description="Analyze a chosen group"
                    includes={[
                      "Choose participants to analyze together",
                      "Combined upvote rate and votes for the group",
                      "Comparison with study baseline and median vote time",
                    ]}
                  />
                </div>
              </section>

              <section className="app-panel rounded-2xl p-4 sm:p-5" aria-labelledby="cross-study-heading">
                <h3 id="cross-study-heading" className="mb-3 text-sm font-semibold">
                  Across studies
                </h3>
                <div className="grid content-start gap-2">
                  <ReportLink
                    href="/reports/study-comparison"
                    title="Study comparison"
                    description="Compare two studies"
                    includes={[
                      "Vote totals and weighted scores",
                      "Caption coverage and shared captions",
                      "Differences between study results",
                    ]}
                  />
                  <ReportLink
                    href="/reports/weekly-study-summary"
                    title="Weekly summary"
                    description="Track trends over time"
                    includes={[
                      "Weighted score across recent studies",
                      "Caption and vote volume by study",
                      "Votes per caption over time",
                    ]}
                  />
                </div>
              </section>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
