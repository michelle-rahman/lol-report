import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/src/types/supabase";

export type StudyStatsEntryCount = {
  study_id: number;
  stats_entry_count: number;
};

export async function getStudyStatsEntryCounts(
  supabase: SupabaseClient<Database>,
): Promise<Map<number, number> | null> {
  const { data, error } = await supabase.rpc("get_study_stats_entry_counts");

  if (error) {
    if (
      error.code === "PGRST202" ||
      error.code === "42883" ||
      error.message.toLowerCase().includes("get_study_stats_entry_counts")
    ) {
      return null;
    }

    throw new Error(`Unable to load study stats entry counts: ${error.message}`);
  }

  return new Map(
    (data ?? []).map((row) => [row.study_id, Number(row.stats_entry_count)]),
  );
}
