-- Museum style: the gold Royal Palace (Premium and above) or the Modern White gallery.
alter table public.museum_settings
  add column if not exists theme text not null default 'modern' check (theme in ('palace', 'modern'));

-- Existing paid museums keep the palace they were built with.
update public.museum_settings s set theme = 'palace'
  from public.museums m where m.id = s.museum_id and m.plan in ('premium', 'luxury', 'custom');

-- The palace style is part of the Premium, Luxury and Custom packages only.
create or replace function public.enforce_theme_plan() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.theme = 'palace' and not exists (
    select 1 from public.museums m where m.id = new.museum_id and m.plan in ('premium', 'luxury', 'custom')
  ) then
    raise exception 'The Royal Palace style is included from the Premium Museum.';
  end if;
  return new;
end $$;

drop trigger if exists settings_theme_plan on public.museum_settings;
create trigger settings_theme_plan before insert or update of theme on public.museum_settings
  for each row execute function public.enforce_theme_plan();
