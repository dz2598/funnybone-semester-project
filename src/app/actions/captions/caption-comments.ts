'use server'

import { createClient } from '@/utils/supabase/server'

export type CaptionComment = {
  id: number
  captionId: string
  userId: string
  parentId: number | null
  content: string
  createdAt: string
  authorName: string
  isOwner: boolean
}

function displayName(profile: { first_name?: string | null; last_name?: string | null } | null) {
  const name = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ').trim()
  return name || 'Crackd user'
}

export async function fetchCaptionCommentsAction(captionId: string): Promise<CaptionComment[]> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const { data, error } = await (supabase as any)
    .from('caption_comments')
    .select('id, caption_id, user_id, parent_id, content, created_at, profiles!caption_comments_user_id_fkey(first_name, last_name)')
    .eq('caption_id', captionId)
    .order('created_at', { ascending: true })
  if (error) throw new Error(`Comments could not be loaded: ${error.message}`)
  return (data || []).map((comment: any) => ({
    id: comment.id,
    captionId: comment.caption_id,
    userId: comment.user_id,
    parentId: comment.parent_id,
    content: comment.content,
    createdAt: comment.created_at,
    authorName: displayName(Array.isArray(comment.profiles) ? comment.profiles[0] : comment.profiles),
    isOwner: user?.id === comment.user_id,
  }))
}

export async function createCaptionCommentAction(
  captionId: string,
  content: string,
  parentId?: number | null
) {
  const trimmed = content.trim()
  if (!trimmed || trimmed.length > 500) throw new Error('Comments must contain 1–500 characters.')
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || user.is_anonymous) throw new Error('Please sign in to comment.')
  const { data, error } = await (supabase as any)
    .from('caption_comments')
    .insert({ caption_id: captionId, user_id: user.id, parent_id: parentId ?? null, content: trimmed })
    .select('id')
    .single()
  if (error) throw new Error(`Comment could not be posted: ${error.message}`)
  return { id: data.id as number }
}

export async function deleteCaptionCommentAction(commentId: number) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || user.is_anonymous) throw new Error('Please sign in to delete a comment.')
  const { error } = await (supabase as any)
    .from('caption_comments')
    .delete()
    .eq('id', commentId)
    .eq('user_id', user.id)
  if (error) throw new Error(`Comment could not be deleted: ${error.message}`)
  return { deleted: true }
}
