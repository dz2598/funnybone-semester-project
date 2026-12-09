'use server'

import { createClient } from '@/utils/supabase/server'

type Period = 'all' | 'year' | 'past30' | 'week'

export const fetchPopularCaptionsAction = async (limit = 100, period: Period = 'all') => {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  let hiddenCaptionIds: string[] = []
  if (user && !user.is_anonymous) {
    const { data: reports } = await supabase
      .from('caption_reports')
      .select('caption_id')
      .eq('user_id', user.id)
    hiddenCaptionIds = (reports || []).map((item: any) => item.caption_id as string)
  }

  // Build date filter based on period
  let query = supabase
    .from('captions')
    .select(
      `
      id,
      content,
      created_datetime_utc,
      image_id,
      like_count,
      images!inner (
        id,
        url,
        is_common_use,
        is_public
      )
    `
    )
    .eq('images.is_public', true)
    .eq('is_public', true)
    .order('like_count', { ascending: false })
    .eq('is_public', true)
    .order('created_datetime_utc', { ascending: false })
    .limit(limit)

  if (period !== 'all') {
    const now = new Date()
    const since = new Date(now)
    if (period === 'year') {
      since.setFullYear(now.getFullYear() - 1)
    } else if (period === 'past30') {
      since.setDate(now.getDate() - 30)
    } else if (period === 'week') {
      since.setDate(now.getDate() - 7)
    }
    query = query.gte('created_datetime_utc', since.toISOString())
  }

  const { data: captions, error } = await query

  if (error) {
    console.error('Error fetching popular captions:', error)
    throw new Error('Failed to fetch popular captions')
  }

  if (!captions) {
    return []
  }

  const captionIds = captions.map((caption) => caption.id)
  const commentCounts = new Map<string, number>()
  if (captionIds.length > 0) {
    const { data: comments, error: commentsError } = await (supabase as any)
      .from('caption_comments')
      .select('caption_id')
      .in('caption_id', captionIds)
    if (!commentsError) {
      for (const comment of comments || []) {
        commentCounts.set(comment.caption_id, (commentCounts.get(comment.caption_id) || 0) + 1)
      }
    }
  }

  type PopularCaptionRow = {
    id: string
    content: string | null
    image_id: string | null
    like_count: number | null
    created_datetime_utc: string
    images?: {
      url?: string | null
      is_common_use?: boolean | null
      is_public?: boolean | null
    } | null
  }

  // Map captions with like_count from database
  const captionsWithVotes = (captions as PopularCaptionRow[]).filter((caption) => !hiddenCaptionIds.includes(caption.id)).map((caption) => ({
    id: caption.id,
    content: caption.content ?? '',
    image_id: caption.image_id ?? '',
    image_url: caption.images?.url ?? '',
    like_count: caption.like_count || 0, // Use like_count column from database
    comment_count: commentCounts.get(caption.id) || 0,
    is_common_use: caption.images?.is_common_use ?? false,
    created_at: caption.created_datetime_utc,
  }))

  // Sort by vote count (like_count) descending, then by date
  captionsWithVotes.sort((a, b) => {
    if (b.like_count !== a.like_count) {
      return b.like_count - a.like_count
    }
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  })

  return captionsWithVotes
}
