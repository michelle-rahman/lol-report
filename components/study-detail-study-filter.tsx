"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import type { SearchableStudyOption } from "@/components/searchable-study-select";

const ENTRY_FILTERS = [
  { value: "all", label: "Any number of entries" },
  { value: "0", label: "No stats entries" },
  { value: "1", label: "At least 1 entry" },
  { value: "5", label: "At least 5 entries" },
  { value: "10", label: "At least 10 entries" },
  { value: "25", label: "At least 25 entries" },
  { value: "50", label: "At least 50 entries" },
  { value: "100", label: "At least 100 entries" },
] as const;

type StudyDetailStudyFilterProps = {
  children: ReactNode;
  options: SearchableStudyOption[];
  selectedStudyId: number | null;
  studyRouteSuffix?: string;
  showVoteTimeFilter?: boolean;
  showNavigationTimeFilter?: boolean;
  enabled?: boolean;
};

type StudySortBy = "entries" | "startDate" | "endDate";
type SortDirection = "ascending" | "descending";

const readStudySortBy = (value: string | null): StudySortBy =>
  value === "startDate" || value === "endDate" ? value : "entries";

const readSortDirection = (value: string | null): SortDirection =>
  value === "ascending" ? "ascending" : "descending";

const readMinimumEntries = (value: string | null) =>
  ENTRY_FILTERS.some((filter) => filter.value === value) ? value ?? "all" : "all";

export function StudyDetailStudyFilter({
  children,
  options,
  selectedStudyId,
  studyRouteSuffix = "study-detail",
  showVoteTimeFilter = true,
  showNavigationTimeFilter = false,
  enabled = true,
}: StudyDetailStudyFilterProps) {
  const searchParams = useSearchParams();
  const querySearch = searchParams.get("studySearch") ?? "";
  const queryMinimumEntries = readMinimumEntries(searchParams.get("studyMinimumEntries"));
  const queryHasVoteTimeData = searchParams.get("studyVoteTiming") === "yes" || searchParams.get("studyVoteTiming") === "on";
  const queryHasNavigationTimeData = searchParams.get("studyNavigationTiming") === "on";
  const querySortBy = readStudySortBy(searchParams.get("studySortBy"));
  const querySortDirection = readSortDirection(searchParams.get("studySortDirection"));
  const queryIsExpanded = searchParams.get("studyFilterExpanded") !== "0";
  const [isExpanded, setIsExpanded] = useState(queryIsExpanded);
  const [search, setSearch] = useState(querySearch);
  const [minimumEntries, setMinimumEntries] = useState(queryMinimumEntries);
  const [hasVoteTimeData, setHasVoteTimeData] = useState(queryHasVoteTimeData);
  const [hasNavigationTimeData, setHasNavigationTimeData] = useState(queryHasNavigationTimeData);
  const [sortBy, setSortBy] = useState<StudySortBy>(querySortBy);
  const [sortDirection, setSortDirection] = useState<SortDirection>(querySortDirection);

  useEffect(() => {
    setIsExpanded(queryIsExpanded);
    setSearch(querySearch);
    setMinimumEntries(queryMinimumEntries);
    setHasVoteTimeData(queryHasVoteTimeData);
    setHasNavigationTimeData(queryHasNavigationTimeData);
    setSortBy(querySortBy);
    setSortDirection(querySortDirection);
  }, [
    queryIsExpanded,
    queryMinimumEntries,
    queryHasVoteTimeData,
    queryHasNavigationTimeData,
    querySearch,
    querySortBy,
    querySortDirection,
  ]);

  const normalizedSearch = search.trim().toLocaleLowerCase();
  const minimumEntryCount = minimumEntries === "all" ? null : Number(minimumEntries);
  const statsAvailable =
    options.length > 0 && options.every((option) => option.statsEntryCount !== null);

  const matchingOptions = options
    .filter((option) => {
      const matchesSearch =
        normalizedSearch.length === 0 ||
        option.label.toLocaleLowerCase().includes(normalizedSearch) ||
        String(option.id).includes(normalizedSearch);
      const matchesCount =
        !statsAvailable ||
        minimumEntryCount === null ||
        (minimumEntryCount === 0
          ? option.statsEntryCount === 0
          : (option.statsEntryCount ?? 0) >= minimumEntryCount);
      const matchesVoteTiming =
        !showVoteTimeFilter || !hasVoteTimeData || option.hasVoteTiming === true;
      const matchesNavigationTiming =
        !showNavigationTimeFilter || !hasNavigationTimeData || option.hasNavigationTiming === true;

      return matchesSearch && matchesCount && matchesVoteTiming && matchesNavigationTiming;
    })
    .sort((left, right) => {
      const direction = sortDirection === "ascending" ? 1 : -1;
      let difference = 0;

      if (sortBy === "entries") {
        if (left.statsEntryCount === null || right.statsEntryCount === null) {
          if (left.statsEntryCount === right.statsEntryCount) {
            return left.label.localeCompare(right.label);
          }
          return left.statsEntryCount === null ? 1 : -1;
        }
        difference = left.statsEntryCount - right.statsEntryCount;
      } else {
        const leftDate = sortBy === "startDate" ? left.startDateTimeUtc : left.endDateTimeUtc;
        const rightDate = sortBy === "startDate" ? right.startDateTimeUtc : right.endDateTimeUtc;
        const leftTime = leftDate ? Date.parse(leftDate) : Number.NaN;
        const rightTime = rightDate ? Date.parse(rightDate) : Number.NaN;
        const leftHasDate = Number.isFinite(leftTime);
        const rightHasDate = Number.isFinite(rightTime);

        if (!leftHasDate || !rightHasDate) {
          if (leftHasDate !== rightHasDate) return leftHasDate ? -1 : 1;
          return left.label.localeCompare(right.label);
        }

        difference = leftTime - rightTime;
      }

      if (difference === 0) return left.label.localeCompare(right.label);
      return difference * direction;
    });

  if (!enabled) return <>{children}</>;

  const buildStudyHref = (studyId: number) => {
    const nextSearchParams = new URLSearchParams(searchParams.toString());
    nextSearchParams.set("studySearch", search);
    nextSearchParams.set("studyMinimumEntries", minimumEntries);
    if (showVoteTimeFilter) {
      nextSearchParams.set("studyVoteTiming", hasVoteTimeData ? "on" : "off");
    } else {
      nextSearchParams.delete("studyVoteTiming");
    }
    if (showNavigationTimeFilter) {
      nextSearchParams.set("studyNavigationTiming", hasNavigationTimeData ? "on" : "off");
    } else {
      nextSearchParams.delete("studyNavigationTiming");
    }
    nextSearchParams.set("studySortBy", sortBy);
    nextSearchParams.set("studySortDirection", sortDirection);
    nextSearchParams.set("studyFilterExpanded", isExpanded ? "1" : "0");
    return "/study/" + studyId + "/" + studyRouteSuffix + "?" + nextSearchParams.toString();
  };

  return (
    <div
      className={
        "mx-auto grid w-full max-w-[96rem] items-start gap-4 " +
        (isExpanded ? "lg:grid-cols-[20rem_minmax(0,1fr)]" : "lg:grid-cols-[3.5rem_minmax(0,1fr)]")
      }
    >
      <aside className="app-panel rounded-2xl p-3 sm:p-4" aria-label="Study filter">
        {isExpanded ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="app-kicker text-xs font-semibold uppercase tracking-[0.16em]">
                  Study filter
                </p>
                <h2 className="mt-1 text-base font-semibold">Find a study</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsExpanded(false)}
                aria-label="Hide study filter"
                title="Hide study filter"
                className="app-button flex size-9 shrink-0 items-center justify-center rounded-lg text-lg transition"
              >
                ←
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <label className="app-muted block space-y-1 text-xs font-medium">
                <span className="block">Search by name or ID</span>
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Study name or ID"
                  className="app-input h-9 w-full rounded-lg px-3 text-sm outline-none"
                />
              </label>

              {showVoteTimeFilter ? (
                <div className="app-muted flex items-center justify-between gap-3 text-xs font-medium">
                  <span>Only studies with vote time data</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hasVoteTimeData}
                    aria-label="Only studies with vote time data"
                    onClick={() => setHasVoteTimeData((enabled) => !enabled)}
                    className={
                      "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition " +
                      (hasVoteTimeData
                        ? "border-[var(--accent)] bg-[var(--accent)]"
                        : "border-[var(--button-border)] bg-[var(--button-bg)]")
                    }
                  >
                    <span
                      className={
                        "inline-block size-4 rounded-full bg-white shadow transition-transform " +
                        (hasVoteTimeData ? "translate-x-6" : "translate-x-1")
                      }
                    />
                    <span className="sr-only">{hasVoteTimeData ? "On" : "Off"}</span>
                  </button>
                </div>
              ) : null}

              {showNavigationTimeFilter ? (
                <div className="app-muted flex items-center justify-between gap-3 text-xs font-medium">
                  <span>Only studies with navigation time data</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hasNavigationTimeData}
                    aria-label="Only studies with navigation time data"
                    onClick={() => setHasNavigationTimeData((enabled) => !enabled)}
                    className={
                      "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition " +
                      (hasNavigationTimeData
                        ? "border-[var(--accent)] bg-[var(--accent)]"
                        : "border-[var(--button-border)] bg-[var(--button-bg)]")
                    }
                  >
                    <span
                      className={
                        "inline-block size-4 rounded-full bg-white shadow transition-transform " +
                        (hasNavigationTimeData ? "translate-x-6" : "translate-x-1")
                      }
                    />
                    <span className="sr-only">{hasNavigationTimeData ? "On" : "Off"}</span>
                  </button>
                </div>
              ) : null}

              <label className="app-muted block space-y-1 text-xs font-medium">
                <span className="block">Filter by logged entries</span>
                <select
                  value={minimumEntries}
                  onChange={(event) => setMinimumEntries(event.target.value)}
                  disabled={!statsAvailable}
                  className="app-input h-9 w-full rounded-lg px-2 text-sm outline-none disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {ENTRY_FILTERS.map((filter) => (
                    <option key={filter.value} value={filter.value}>
                      {filter.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid gap-3">
                <label className="app-muted block space-y-1 text-xs font-medium">
                  <span className="block">Sort by</span>
                  <select
                    value={sortBy}
                    onChange={(event) => setSortBy(event.target.value as StudySortBy)}
                    className="app-input h-9 w-full rounded-lg px-2 text-sm outline-none"
                  >
                    <option value="entries">Number of entries</option>
                    <option value="startDate">Start date</option>
                    <option value="endDate">End date</option>
                  </select>
                </label>
                <label className="app-muted block space-y-1 text-xs font-medium">
                  <span className="block">Order</span>
                  <select
                    value={sortDirection}
                    onChange={(event) => setSortDirection(event.target.value as SortDirection)}
                    className="app-input h-9 w-full rounded-lg px-2 text-sm outline-none"
                  >
                    <option value="ascending">
                      {sortBy === "entries" ? "Fewest to most" : "Earliest to latest"}
                    </option>
                    <option value="descending">
                      {sortBy === "entries" ? "Most to fewest" : "Latest to earliest"}
                    </option>
                  </select>
                </label>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <h3 className="text-xs font-semibold">Studies</h3>
                <p className="app-muted text-xs" aria-live="polite">
                  {matchingOptions.length.toLocaleString()} found
                </p>
              </div>

              <nav
                aria-label="Studies"
                className="max-h-[48vh] space-y-1 overflow-y-auto pr-1"
              >
                {matchingOptions.map((option) => {
                  const isSelected = option.id === selectedStudyId;
                  const entryLabel =
                    option.statsEntryCount === null
                      ? "Stats unavailable"
                      : option.statsEntryCount.toLocaleString() + " entries";

                  return (
                    <Link
                      key={option.id}
                      href={buildStudyHref(option.id)}
                      prefetch={false}
                      aria-current={isSelected ? "page" : undefined}
                      className={
                        "block rounded-lg border px-3 py-2.5 transition " +
                        (isSelected
                          ? "border-[var(--accent)] bg-black/[0.06] dark:bg-white/[0.06]"
                          : "border-transparent hover:border-[var(--button-border)] hover:bg-[var(--button-bg)]")
                      }
                    >
                      <span className="block break-words text-xs font-semibold leading-5">
                        {option.label}
                      </span>
                      <span className="app-muted mt-0.5 block text-[11px]">
                        {entryLabel}
                      </span>
                    </Link>
                  );
                })}
                {matchingOptions.length === 0 ? (
                  <p className="app-muted px-2 py-4 text-xs">No matching studies.</p>
                ) : null}
              </nav>

              <p className="app-muted text-[11px] leading-4">
                {statsAvailable
                  ? "Entry totals combine votes and caption navigation events."
                  : "Apply the study stats SQL migration to enable entry filters and counts."}
              </p>
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={() => setIsExpanded(true)}
            aria-label="Show study filter"
            aria-expanded={false}
            title="Show study filter"
            className="app-button flex min-h-16 w-full flex-col items-center justify-center gap-0.5 rounded-lg py-2 text-xs font-semibold transition"
          >
            <span aria-hidden="true" className="text-lg leading-5">→</span>
            <span>Search</span>
          </button>
        )}
      </aside>

      <div className="min-w-0 space-y-4">{children}</div>
    </div>
  );
}
