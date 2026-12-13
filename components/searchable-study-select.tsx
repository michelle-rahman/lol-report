"use client";

import { useId, useState, type KeyboardEvent } from "react";

export type SearchableStudyOption = {
  id: number;
  label: string;
  statsEntryCount: number | null;
  startDateTimeUtc?: string | null;
  endDateTimeUtc?: string | null;
  hasVoteTiming?: boolean;
  hasNavigationTiming?: boolean;
};

type SearchableStudySelectProps = {
  name: string;
  label: string;
  options: SearchableStudyOption[];
  defaultValue: string;
  disabled?: boolean;
  className?: string;
};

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

export function SearchableStudySelect({
  name,
  label,
  options,
  defaultValue,
  disabled = false,
  className = "app-input w-full min-w-0 rounded-md px-2 py-1 text-sm outline-none disabled:cursor-not-allowed disabled:opacity-60",
}: SearchableStudySelectProps) {
  const id = useId();
  const [search, setSearch] = useState("");
  const [minimumEntries, setMinimumEntries] = useState("all");
  const [selectedValue, setSelectedValue] = useState(defaultValue);
  const [sortAscending, setSortAscending] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const minimumEntryCount = minimumEntries === "all" ? null : Number(minimumEntries);
  const statsAvailable = options.length > 0 && options.every((option) => option.statsEntryCount !== null);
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

      return matchesSearch && matchesCount;
    })
    .sort((left, right) => {
      if (left.statsEntryCount === null || right.statsEntryCount === null) {
        if (left.statsEntryCount === right.statsEntryCount) {
          return left.label.localeCompare(right.label);
        }
        return left.statsEntryCount === null ? 1 : -1;
      }

      const difference = left.statsEntryCount - right.statsEntryCount;
      if (difference === 0) return left.label.localeCompare(right.label);
      return sortAscending ? difference : -difference;
    });
  const selectedOption = options.find((option) => String(option.id) === selectedValue);
  const selectedIsFilteredOut =
    selectedOption !== undefined &&
    !matchingOptions.some((option) => String(option.id) === selectedValue);

  const preventSearchSubmit = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  return (
    <div className="grid w-full min-w-0 gap-3">
      <label htmlFor={`${id}-search`} className="app-muted space-y-1 text-sm">
        <span className="block">Search {label.toLocaleLowerCase()}</span>
        <input
          id={`${id}-search`}
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={preventSearchSubmit}
          placeholder="Name or study ID"
          disabled={disabled}
          className="app-input h-9 w-full rounded-md px-3 text-sm outline-none disabled:cursor-not-allowed disabled:opacity-60"
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label htmlFor={`${id}-stats-filter`} className="app-muted space-y-1 text-sm">
          <span className="block">Filter by logged stats</span>
          <select
            id={`${id}-stats-filter`}
            value={minimumEntries}
            onChange={(event) => setMinimumEntries(event.target.value)}
            disabled={disabled || !statsAvailable}
            className="app-input h-9 w-full rounded-md px-2 text-sm outline-none disabled:cursor-not-allowed disabled:opacity-60"
          >
            {ENTRY_FILTERS.map((filter) => (
              <option key={filter.value} value={filter.value}>
                {filter.label}
              </option>
            ))}
          </select>
        </label>

        <div className="app-muted space-y-1 text-sm">
          <span className="block">Sort by stats entries</span>
          <button
            type="button"
            onClick={() => setSortAscending((ascending) => !ascending)}
            disabled={!statsAvailable}
            aria-label={`Sort studies by logged entries, ${sortAscending ? "fewest first" : "most first"}. Activate to reverse.`}
            className="app-button h-9 w-full rounded-lg px-3 text-left text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50"
          >
            {sortAscending ? "Fewest to most (click to reverse)" : "Most to fewest (click to reverse)"}
          </button>
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor={`${id}-study`} className="app-muted block text-sm">
          {label}
        </label>
        <p className="app-muted text-xs">
          Select a study below. Scroll through the results or expand the list to see more at once.
        </p>
        <select
          id={`${id}-study`}
          name={name}
          value={selectedValue}
          onChange={(event) => setSelectedValue(event.target.value)}
          disabled={disabled || options.length === 0}
          size={isExpanded ? 14 : 6}
          className={className}
          style={{ height: isExpanded ? "22rem" : "11rem" }}
        >
          {selectedIsFilteredOut && selectedOption ? (
            <option value={selectedValue}>
              Current selection · {selectedOption.label}
              {selectedOption.statsEntryCount === null
                ? " · stats unavailable"
                : ` · ${selectedOption.statsEntryCount.toLocaleString()} entries`}
            </option>
          ) : null}
          {options.length === 0 ? <option value="">No studies available</option> : null}
          {matchingOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
              {option.statsEntryCount === null
                ? " · stats unavailable"
                : ` · ${option.statsEntryCount.toLocaleString()} entries`}
            </option>
          ))}
          {matchingOptions.length === 0 && !selectedIsFilteredOut && options.length > 0 ? (
            <option value="" disabled>
              No matching studies
            </option>
          ) : null}
        </select>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setIsExpanded((expanded) => !expanded)}
            aria-expanded={isExpanded}
            className="app-button rounded-lg px-3 py-1.5 text-xs font-semibold transition"
          >
            {isExpanded ? "Show fewer studies" : "Show more studies"}
          </button>
          <p className="app-muted text-xs" aria-live="polite">
            {matchingOptions.length.toLocaleString()} matching studies; the list shows up to{" "}
            {isExpanded ? 14 : 6} at a time.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="app-muted text-xs">
          {statsAvailable
            ? "Entry counts combine votes and caption-navigation events."
            : "Apply the study stats SQL migration to enable entry filters and count sorting."}
        </p>
      </div>
    </div>
  );
}
