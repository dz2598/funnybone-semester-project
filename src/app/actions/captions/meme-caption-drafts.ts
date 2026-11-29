"use server";

import { createAuthClient } from "@/utils/supabase/auth-server";

async function requireUser() {
  const supabase = await createAuthClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || user.is_anonymous) {
    throw new Error("Please sign in to save a private draft.");
  }

  return { supabase, user };
}

export async function fetchMemeCaptionDraftAction(memeId: number) {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("meme_caption_drafts")
    .select("caption")
    .eq("user_id", user.id)
    .eq("meme_id", memeId)
    .maybeSingle();

  if (error) throw new Error(`Could not load this draft: ${error.message}`);
  return data?.caption ?? null;
}

export async function saveMemeCaptionDraftAction(memeId: number, caption: string) {
  const trimmedCaption = caption.trim();
  if (!Number.isSafeInteger(memeId) || memeId <= 0) {
    throw new Error("This meme cannot be saved as a draft.");
  }
  if (!trimmedCaption || trimmedCaption.length > 500) {
    throw new Error("Draft captions must contain 1–500 characters.");
  }

  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("meme_caption_drafts").upsert(
    {
      user_id: user.id,
      meme_id: memeId,
      caption: trimmedCaption,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,meme_id" }
  );

  if (error) throw new Error(`Draft could not be saved: ${error.message}`);
  return { caption: trimmedCaption };
}

export async function deleteMemeCaptionDraftAction(memeId: number) {
  if (!Number.isSafeInteger(memeId) || memeId <= 0) {
    throw new Error("This draft cannot be deleted.");
  }

  const { supabase, user } = await requireUser();
  const { error } = await supabase
    .from("meme_caption_drafts")
    .delete()
    .eq("user_id", user.id)
    .eq("meme_id", memeId);

  if (error) throw new Error(`Draft could not be deleted: ${error.message}`);
  return { deleted: true };
}
