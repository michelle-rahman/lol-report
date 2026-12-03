import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/src/types/supabase";

/** Checks whether any study has an event with a usable vote-time measurement. */
export async function hasRecordedStudyVoteTiming(
  supabase: SupabaseClient<Database>,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("study_caption_vote_events")
    .select("id")
    .not("study_caption_mapping_id", "is", null)
    .not("time_to_vote_ms", "is", null)
    .gte("time_to_vote_ms", 0)
    .limit(1);

  if (error) {
    throw new Error(`Unable to check global vote timing availability: ${error.message}`);
  }

  return (data?.length ?? 0) > 0;
}
