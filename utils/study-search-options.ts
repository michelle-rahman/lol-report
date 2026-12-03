import type { SearchableStudyOption } from "@/components/searchable-study-select";

export function buildStudySearchOptions<T extends { id: number }>(
  studies: readonly T[],
  statsEntryCounts: ReadonlyMap<number, number> | null,
  getLabel: (study: T) => string,
): SearchableStudyOption[] {
  return studies.map((study) => ({
    id: study.id,
    label: getLabel(study),
    statsEntryCount: statsEntryCounts?.get(study.id) ?? (statsEntryCounts ? 0 : null),
  }));
}
