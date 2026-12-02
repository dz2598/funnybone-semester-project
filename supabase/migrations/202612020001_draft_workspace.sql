alter table public.caption_drafts
  add column if not exists status text not null default 'editing',
  add column if not exists tags text[] not null default '{}',
  add column if not exists is_preferred boolean not null default false,
  add column if not exists last_used_at timestamptz;

alter table public.caption_drafts
  drop constraint if exists caption_drafts_status_check;

alter table public.caption_drafts
  add constraint caption_drafts_status_check
  check (status in ('editing', 'ready', 'archived')) not valid;

alter table public.caption_drafts
  validate constraint caption_drafts_status_check;

create unique index if not exists caption_drafts_one_preferred_per_meme
  on public.caption_drafts (user_id, caption_id)
  where is_preferred;
