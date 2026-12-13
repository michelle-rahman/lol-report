import type { SearchableStudyOption } from "@/components/searchable-study-select";

export function buildStudySearchOptions<T extends {
  id: number;
  start_datetime_utc?: string | null;
  end_datetime_utc?: string | null;
}>(
  studies: readonly T[],
  statsEntryCounts: ReadonlyMap<number, number> | null,
  getLabel: (study: T) => string,
): SearchableStudyOption[] {
  return studies.map((study) => ({
    id: study.id,
    label: getLabel(study),
    statsEntryCount: statsEntryCounts?.get(study.id) ?? (statsEntryCounts ? 0 : null),
    startDateTimeUtc: study.start_datetime_utc ?? null,
    endDateTimeUtc: study.end_datetime_utc ?? null,
  }));
}
