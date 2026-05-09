alter table public.matches replica identity full;

do $$
begin
  begin
    alter publication supabase_realtime add table public.matches;
  exception
    when duplicate_object then null;
    when undefined_object then null;
  end;
end;
$$;

