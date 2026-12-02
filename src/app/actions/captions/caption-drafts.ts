'use server'

import { createClient } from '@/utils/supabase/server'

async function requireUser() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || user.is_anonymous) throw new Error('Please sign in to save a private draft.')
  return { supabase, user }
}

function cleanName(value?: string) {
  const name = value?.trim() || 'Draft 1'
  if (name.length > 60) throw new Error('Draft names must be 60 characters or fewer.')
  return name
}

const draftStatuses = ['editing', 'ready', 'archived'] as const
type DraftStatus = (typeof draftStatuses)[number]

function cleanStatus(value: string): DraftStatus {
  if (!draftStatuses.includes(value as DraftStatus)) throw new Error('Choose a valid draft status.')
  return value as DraftStatus
}

function cleanTags(values: string[]) {
  const tags = Array.from(
    new Set(values.map((value) => value.trim().toLowerCase()).filter(Boolean))
  )
  if (tags.length > 8) throw new Error('Use no more than 8 tags per draft.')
  if (tags.some((tag) => tag.length > 24)) throw new Error('Tags must be 24 characters or fewer.')
  return tags
}

export async function fetchCaptionDraftAction(captionId: string) {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from('caption_drafts')
    .select('id, name, content, updated_at, status, tags, is_preferred, last_used_at')
    .eq('user_id', user.id)
    .eq('caption_id', captionId)
    .order('updated_at', { ascending: false })
  if (error) throw new Error(`Could not load drafts: ${error.message}`)
  return (data || []).map((item: any) => ({
    id: item.id as number,
    name: item.name as string,
    content: item.content as string,
    updatedAt: item.updated_at as string,
    status: item.status as DraftStatus,
    tags: (item.tags || []) as string[],
    isPreferred: item.is_preferred as boolean,
    lastUsedAt: item.last_used_at as string | null,
  }))
}

export async function saveCaptionDraftAction(
  captionId: string,
  content: string,
  draftId?: number | null,
  name?: string
) {
  const trimmedContent = content.trim()
  if (!captionId) throw new Error('This caption cannot be saved as a draft.')
  if (!trimmedContent || trimmedContent.length > 500)
    throw new Error('Draft captions must contain 1–500 characters.')
  const { supabase, user } = await requireUser()
  const updatedAt = new Date().toISOString()
  const query = draftId
    ? supabase
        .from('caption_drafts')
        .update({ content: trimmedContent, updated_at: updatedAt })
        .eq('id', draftId)
        .eq('user_id', user.id)
        .eq('caption_id', captionId)
    : supabase
        .from('caption_drafts')
        .insert({
          user_id: user.id,
          caption_id: captionId,
          name: cleanName(name),
          content: trimmedContent,
          updated_at: updatedAt,
        })
  const { data, error } = await query
    .select('id, name, content, updated_at, status, tags, is_preferred, last_used_at')
    .single()
  if (error) {
    if (error.code === '23505')
      throw new Error('A draft with this name already exists for this meme.')
    throw new Error(`Draft could not be saved: ${error.message}`)
  }
  return {
    id: data.id,
    name: data.name,
    content: data.content,
    updatedAt: data.updated_at,
    status: data.status as DraftStatus,
    tags: (data.tags || []) as string[],
    isPreferred: data.is_preferred,
    lastUsedAt: data.last_used_at,
  }
}

export async function organizeCaptionDraftAction(
  draftId: number,
  status: string,
  tags: string[],
  isPreferred: boolean
) {
  const { supabase, user } = await requireUser()
  const nextStatus = cleanStatus(status)
  const nextTags = cleanTags(tags)
  if (isPreferred) {
    const { data: selected, error: selectedError } = await supabase
      .from('caption_drafts')
      .select('caption_id')
      .eq('id', draftId)
      .eq('user_id', user.id)
      .single()
    if (selectedError) throw new Error(`Draft could not be organized: ${selectedError.message}`)
    const { error: resetError } = await supabase
      .from('caption_drafts')
      .update({ is_preferred: false })
      .eq('user_id', user.id)
      .eq('caption_id', selected.caption_id)
    if (resetError) throw new Error(`Draft could not be organized: ${resetError.message}`)
  }
  const updatedAt = new Date().toISOString()
  const { data, error } = await supabase
    .from('caption_drafts')
    .update({
      status: nextStatus,
      tags: nextTags,
      is_preferred: isPreferred,
      updated_at: updatedAt,
    })
    .eq('id', draftId)
    .eq('user_id', user.id)
    .select('id, status, tags, is_preferred, updated_at')
    .single()
  if (error) throw new Error(`Draft could not be organized: ${error.message}`)
  return {
    id: data.id,
    status: data.status as DraftStatus,
    tags: (data.tags || []) as string[],
    isPreferred: data.is_preferred,
    updatedAt: data.updated_at,
  }
}

export async function markCaptionDraftUsedAction(draftId: number) {
  const { supabase, user } = await requireUser()
  const lastUsedAt = new Date().toISOString()
  const { error } = await supabase
    .from('caption_drafts')
    .update({ last_used_at: lastUsedAt })
    .eq('id', draftId)
    .eq('user_id', user.id)
  if (error) throw new Error(`Draft usage could not be recorded: ${error.message}`)
  return { lastUsedAt }
}

export async function renameCaptionDraftAction(draftId: number, name: string) {
  const { supabase, user } = await requireUser()
  const { data, error } = await supabase
    .from('caption_drafts')
    .update({ name: cleanName(name), updated_at: new Date().toISOString() })
    .eq('id', draftId)
    .eq('user_id', user.id)
    .select('id, name, updated_at')
    .single()
  if (error) {
    if (error.code === '23505')
      throw new Error('A draft with this name already exists for this meme.')
    throw new Error(`Draft could not be renamed: ${error.message}`)
  }
  return { id: data.id, name: data.name, updatedAt: data.updated_at }
}

export async function deleteCaptionDraftAction(draftId: number) {
  const { supabase, user } = await requireUser()
  const { error } = await supabase
    .from('caption_drafts')
    .delete()
    .eq('id', draftId)
    .eq('user_id', user.id)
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
    .select('id, caption_id, name, content, updated_at, status, tags, is_preferred, last_used_at')
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false })
  if (draftsError) throw new Error(`Could not load drafts: ${draftsError.message}`)
  if (!drafts?.length) return { authRequired: false, drafts: [] }
  const captionIds = Array.from(new Set(drafts.map((item: any) => item.caption_id)))
  const { data: captions, error: captionsError } = await supabase
    .from('captions')
    .select('id, content, image_id, images ( url )')
    .in('id', captionIds)
  if (captionsError) throw new Error(`Could not load draft memes: ${captionsError.message}`)
  const captionsById = new Map((captions || []).map((caption: any) => [caption.id, caption]))
  const items = drafts.map((item: any) => {
    const caption: any = captionsById.get(item.caption_id)
    const image = Array.isArray(caption?.images) ? caption.images[0] : caption?.images
    return {
      draftId: item.id,
      captionId: item.caption_id,
      name: item.name,
      content: item.content,
      updatedAt: item.updated_at,
      status: item.status,
      tags: item.tags || [],
      isPreferred: item.is_preferred,
      lastUsedAt: item.last_used_at,
      originalContent: caption?.content || '',
      imageUrl: image?.url || '/placeholder.svg',
    }
  })
  return { authRequired: false, drafts: items }
}
