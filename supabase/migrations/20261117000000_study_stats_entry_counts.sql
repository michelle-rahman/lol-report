create or replace function public.get_study_stats_entry_counts()
returns table (study_id integer, stats_entry_count bigint)
language sql
stable
security invoker
set search_path = public, pg_temp
as $function$
  with logged_events as (
    select mappings.study_id, count(*)::bigint as entry_count
    from public.study_caption_vote_events as votes
    join public.study_caption_mappings as mappings
      on mappings.id = votes.study_caption_mapping_id
    group by mappings.study_id

    union all

    select mappings.study_id, count(*)::bigint as entry_count
    from public.study_caption_navigation_events as navigation
    join public.study_caption_mappings as mappings
      on mappings.id = navigation.study_caption_mapping_id
    group by mappings.study_id
  )
  select studies.id, coalesce(sum(logged_events.entry_count), 0)::bigint
  from public.studies
  left join logged_events on logged_events.study_id = studies.id
  where exists (
    select 1
    from public.profiles
    where profiles.id = auth.uid()
      and profiles.is_superadmin is true
  )
  group by studies.id;
$function$;

revoke all on function public.get_study_stats_entry_counts() from public;
grant execute on function public.get_study_stats_entry_counts() to authenticated;
