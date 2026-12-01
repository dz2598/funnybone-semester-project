alter table public.caption_drafts add column if not exists name text not null default 'Draft 1';
alter table public.caption_drafts drop constraint if exists caption_drafts_user_id_caption_id_key;
alter table public.caption_drafts drop constraint if exists caption_drafts_user_id_caption_id_name_key;
alter table public.caption_drafts add constraint caption_drafts_user_id_caption_id_name_key unique (user_id, caption_id, name);
alter table public.caption_drafts drop constraint if exists caption_drafts_name_length_check;
alter table public.caption_drafts add constraint caption_drafts_name_length_check check (char_length(name) between 1 and 60) not valid;
alter table public.caption_drafts validate constraint caption_drafts_name_length_check;
