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
    .select('content, updated_at')
    .eq('user_id', user.id)
    .eq('caption_id', captionId)
    .maybeSingle()

  if (error) throw new Error(`Could not load this draft: ${error.message}`)
  return data
    ? { content: data.content, updatedAt: data.updated_at }
    : null
}

export async function saveCaptionDraftAction(captionId: string, content: string) {
  const trimmedContent = content.trim()
  if (!captionId) throw new Error('This caption cannot be saved as a draft.')
  if (!trimmedContent || trimmedContent.length > 500) {
    throw new Error('Draft captions must contain 1–500 characters.')
  }

  const { supabase, user } = await requireUser()
  const updatedAt = new Date().toISOString()
  const { error } = await supabase.from('caption_drafts').upsert(
    {
      user_id: user.id,
      caption_id: captionId,
      content: trimmedContent,
      updated_at: updatedAt,
    },
    { onConflict: 'user_id,caption_id' }
  )

  if (error) throw new Error(`Draft could not be saved: ${error.message}`)
  return { content: trimmedContent, updatedAt }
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

export async function fetchCaptionDraftsAction() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || user.is_anonymous) return { authRequired: true, drafts: [] }
  const { data: drafts, error: draftsError } = await supabase
    .from('caption_drafts')
    .select('caption_id, content, updated_at')
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false })

  if (draftsError) throw new Error(`Could not load drafts: ${draftsError.message}`)
  if (!drafts?.length) return { authRequired: false, drafts: [] }

  const captionIds = drafts.map((draft) => draft.caption_id)
  const { data: captions, error: captionsError } = await supabase
    .from('captions')
    .select('id, content, image_id, images ( url )')
    .in('id', captionIds)

  if (captionsError) throw new Error(`Could not load draft memes: ${captionsError.message}`)
  const captionsById = new Map((captions || []).map((caption: any) => [caption.id, caption]))

  const items = drafts.map((draft) => {
    const caption: any = captionsById.get(draft.caption_id)
    const image = Array.isArray(caption?.images) ? caption.images[0] : caption?.images
    return {
      captionId: draft.caption_id,
      content: draft.content,
      updatedAt: draft.updated_at,
      originalContent: caption?.content || '',
      imageUrl: image?.url || '/placeholder.svg',
    }
  })
  return { authRequired: false, drafts: items }
}
