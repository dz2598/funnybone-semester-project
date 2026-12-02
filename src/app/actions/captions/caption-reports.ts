'use server'

import { createClient } from '@/utils/supabase/server'

const reportReasons = ['harassment', 'hate', 'sexual', 'violence', 'spam', 'other'] as const
const reportStatuses = ['pending', 'dismissed', 'removed'] as const

async function requireUser() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || user.is_anonymous) throw new Error('Please sign in to report this meme.')
  return { supabase, user }
}

async function requireModerator() {
  const { supabase, user } = await requireUser()
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('is_superadmin, is_matrix_admin')
    .eq('id', user.id)
    .single()
  if (error || (!profile?.is_superadmin && !profile?.is_matrix_admin)) {
    throw new Error('Moderator access is required.')
  }
  return { supabase, user }
}

export async function createCaptionReportAction(
  captionId: string,
  reason: string,
  details: string
) {
  if (!reportReasons.includes(reason as (typeof reportReasons)[number])) {
    throw new Error('Choose a valid report reason.')
  }
  const cleanDetails = details.trim()
  if (cleanDetails.length > 500) throw new Error('Report details must be 500 characters or fewer.')
  const { supabase, user } = await requireUser()
  const { error } = await supabase.from('caption_reports').insert({
    user_id: user.id,
    caption_id: captionId,
    reason,
    details: cleanDetails || null,
  })
  if (error?.code === '23505') throw new Error('You already reported this meme.')
  if (error) throw new Error(`Report could not be submitted: ${error.message}`)
  return { reported: true }
}

export async function fetchReportedCaptionIdsAction() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || user.is_anonymous) return []
  const { data, error } = await supabase
    .from('caption_reports')
    .select('caption_id')
    .eq('user_id', user.id)
  if (error) return []
  return (data || []).map((item) => item.caption_id as string)
}

export async function checkModeratorStatusAction() {
  try {
    await requireModerator()
    return true
  } catch {
    return false
  }
}

export async function fetchCaptionReportsAction() {
  const isModerator = await checkModeratorStatusAction()
  if (!isModerator) return { accessDenied: true, reports: [] }
  const { supabase } = await requireModerator()
  const { data, error } = await supabase
    .from('caption_reports')
    .select('id, caption_id, reason, details, status, created_at, captions(content, images(url))')
    .order('created_at', { ascending: false })
  if (error) throw new Error(`Reports could not be loaded: ${error.message}`)
  const reports = (data || []).map((item: any) => {
    const caption = Array.isArray(item.captions) ? item.captions[0] : item.captions
    const image = Array.isArray(caption?.images) ? caption.images[0] : caption?.images
    return {
      id: item.id as number,
      captionId: item.caption_id as string,
      reason: item.reason as string,
      details: item.details as string | null,
      status: item.status as string,
      createdAt: item.created_at as string,
      caption: caption?.content || '',
      imageUrl: image?.url || '/placeholder.svg',
    }
  })
  return { accessDenied: false, reports }
}

export async function reviewCaptionReportAction(reportId: number, status: string) {
  if (!reportStatuses.includes(status as (typeof reportStatuses)[number]) || status === 'pending') {
    throw new Error('Choose a valid moderation decision.')
  }
  const { supabase, user } = await requireModerator()
  const { data: report, error: reportError } = await supabase
    .from('caption_reports')
    .select('caption_id')
    .eq('id', reportId)
    .single()
  if (reportError) throw new Error(`Report could not be reviewed: ${reportError.message}`)
  const reviewedAt = new Date().toISOString()
  const { error } = await supabase
    .from('caption_reports')
    .update({ status, reviewed_by: user.id, reviewed_at: reviewedAt, updated_at: reviewedAt })
    .eq('id', reportId)
  if (error) throw new Error(`Report could not be reviewed: ${error.message}`)
  if (status === 'removed') {
    const { error: captionError } = await supabase
      .from('captions')
      .update({ is_public: false })
      .eq('id', report.caption_id)
    if (captionError) throw new Error(`Meme could not be removed: ${captionError.message}`)
  }
  return { status, reviewedAt }
}
