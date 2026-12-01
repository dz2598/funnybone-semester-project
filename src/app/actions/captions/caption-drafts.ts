'use server'

import { createClient } from '@/utils/supabase/server'

async function requireUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || user.is_anonymous) throw new Error('Please sign in to save a private draft.')
  return { supabase, user }
}

function cleanName(value?: string) {
  const name = value?.trim() || 'Draft 1'
  if (name.length > 60) throw new Error('Draft names must be 60 characters or fewer.')
  return name
}

export async function fetchCaptionDraftAction(captionId: string) {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from('caption_drafts')
    .select('id, name, content, updated_at')
    .eq('user_id', user.id)
    .eq('caption_id', captionId)
    .order('updated_at', { ascending: false })
  if (error) throw new Error(`Could not load drafts: ${error.message}`)
  return (data || []).map((item: any) => ({ id: item.id as number, name: item.name as string, content: item.content as string, updatedAt: item.updated_at as string }))
}

export async function saveCaptionDraftAction(captionId: string, content: string, draftId?: number | null, name?: string) {
  const trimmedContent = content.trim()
  if (!captionId) throw new Error('This caption cannot be saved as a draft.')
  if (!trimmedContent || trimmedContent.length > 500) throw new Error('Draft captions must contain 1–500 characters.')
  const { supabase, user } = await requireUser()
  const updatedAt = new Date().toISOString()
  const query = draftId
    ? supabase.from('caption_drafts').update({ content: trimmedContent, updated_at: updatedAt }).eq('id', draftId).eq('user_id', user.id).eq('caption_id', captionId)
    : supabase.from('caption_drafts').insert({ user_id: user.id, caption_id: captionId, name: cleanName(name), content: trimmedContent, updated_at: updatedAt })
  const { data, error } = await query.select('id, name, content, updated_at').single()
  if (error) {
    if (error.code === '23505') throw new Error('A draft with this name already exists for this meme.')
    throw new Error(`Draft could not be saved: ${error.message}`)
  }
  return { id: data.id, name: data.name, content: data.content, updatedAt: data.updated_at }
}

export async function renameCaptionDraftAction(draftId: number, name: string) {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase.from('caption_drafts').update({ name: cleanName(name), updated_at: new Date().toISOString() }).eq('id', draftId).eq('user_id', user.id).select('id, name, updated_at').single()
  if (error) {
    if (error.code === '23505') throw new Error('A draft with this name already exists for this meme.')
    throw new Error(`Draft could not be renamed: ${error.message}`)
  }
  return { id: data.id, name: data.name, updatedAt: data.updated_at }
}

export async function deleteCaptionDraftAction(draftId: number) {
  const { supabase, user } = await requireUser()
  const { error } = await supabase.from('caption_drafts').delete().eq('id', draftId).eq('user_id', user.id)
  if (error) throw new Error(`Draft could not be deleted: ${error.message}`)
  return { deleted: true }
}

export async function fetchCaptionDraftsAction() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || user.is_anonymous) return { authRequired: true, drafts: [] }
  const { data: drafts, error: draftsError } = await supabase.from('caption_drafts').select('id, caption_id, name, content, updated_at').eq('user_id', user.id).order('updated_at', { ascending: false })
  if (draftsError) throw new Error(`Could not load drafts: ${draftsError.message}`)
  if (!drafts?.length) return { authRequired: false, drafts: [] }
  const captionIds = Array.from(new Set(drafts.map((item: any) => item.caption_id)))
  const { data: captions, error: captionsError } = await supabase.from('captions').select('id, content, image_id, images ( url )').in('id', captionIds)
  if (captionsError) throw new Error(`Could not load draft memes: ${captionsError.message}`)
  const captionsById = new Map((captions || []).map((caption: any) => [caption.id, caption]))
  const items = drafts.map((item: any) => {
    const caption: any = captionsById.get(item.caption_id)
    const image = Array.isArray(caption?.images) ? caption.images[0] : caption?.images
    return { draftId: item.id, captionId: item.caption_id, name: item.name, content: item.content, updatedAt: item.updated_at, originalContent: caption?.content || '', imageUrl: image?.url || '/placeholder.svg' }
  })
  return { authRequired: false, drafts: items }
}
