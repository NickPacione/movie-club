-- Each movie's accent colour, picked from its poster (filled in by Admin → Fetch from TMDB)
alter table public.movies add column if not exists accent_color text;
