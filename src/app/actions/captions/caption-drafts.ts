'use server'

import { createClient } from '@/utils/supabase/server'

async function requireUser() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user || user.is_anonymous) {
    throw new Error('Please sign in to save a private draft.')
  }

  return { supabase, user }
}

export async function fetchCaptionDraftAction(captionId: string) {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from('caption_drafts')
    .select('content')
    .eq('user_id', user.id)
    .eq('caption_id', captionId)
    .maybeSingle()

  if (error) throw new Error(`Could not load this draft: ${error.message}`)
  return data?.content ?? null
}

export async function saveCaptionDraftAction(captionId: string, content: string) {
  const trimmedContent = content.trim()
  if (!captionId) throw new Error('This caption cannot be saved as a draft.')
  if (!trimmedContent || trimmedContent.length > 500) {
    throw new Error('Draft captions must contain 1–500 characters.')
  }

  const { supabase, user } = await requireUser()
  const { error } = await supabase.from('caption_drafts').upsert(
    {
      user_id: user.id,
      caption_id: captionId,
      content: trimmedContent,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,caption_id' }
  )

  if (error) throw new Error(`Draft could not be saved: ${error.message}`)
  return { content: trimmedContent }
}

export async function deleteCaptionDraftAction(captionId: string) {
  const { supabase, user } = await requireUser()
  const { error } = await supabase
    .from('caption_drafts')
    .delete()
    .eq('user_id', user.id)
    .eq('caption_id', captionId)

  if (error) throw new Error(`Draft could not be deleted: ${error.message}`)
  return { deleted: true }
}
