'use server'

import { createClient } from '@/utils/supabase/server'

export type CreatorInsightPost = {
  id: string
  content: string
  createdAt: string
  likes: number
  dislikes: number
  comments: number
  score: number
}

export type CreatorInsights = {
  posts: number
  likes: number
  dislikes: number
  comments: number
  bestPost: CreatorInsightPost | null
  recentPosts: CreatorInsightPost[]
}

export async function fetchCreatorInsightsAction(): Promise<CreatorInsights> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || user.is_anonymous) throw new Error('Please sign in to view creator insights.')

  const { data: captions, error: captionsError } = await supabase
    .from('captions')
    .select('id, content, created_datetime_utc')
    .eq('profile_id', user.id)
    .eq('is_public', true)
    .order('created_datetime_utc', { ascending: false })
  if (captionsError) throw new Error(`Creator posts could not be loaded: ${captionsError.message}`)
  if (!captions?.length) {
    return { posts: 0, likes: 0, dislikes: 0, comments: 0, bestPost: null, recentPosts: [] }
  }

  const captionIds = captions.map((caption) => caption.id)
  const [{ data: votes, error: votesError }, { data: comments, error: commentsError }] =
    await Promise.all([
      supabase.from('caption_votes').select('caption_id, vote_value').in('caption_id', captionIds),
      (supabase as any).from('caption_comments').select('caption_id').in('caption_id', captionIds),
    ])
  if (votesError) throw new Error(`Creator votes could not be loaded: ${votesError.message}`)
  if (commentsError) throw new Error(`Creator comments could not be loaded: ${commentsError.message}`)

  const metrics = new Map<string, { likes: number; dislikes: number; comments: number }>()
  for (const id of captionIds) metrics.set(id, { likes: 0, dislikes: 0, comments: 0 })
  for (const vote of votes || []) {
    const item = metrics.get(vote.caption_id)
    if (!item) continue
    if (vote.vote_value === 1) item.likes += 1
    if (vote.vote_value === -1) item.dislikes += 1
  }
  for (const comment of comments || []) {
    const item = metrics.get(comment.caption_id)
    if (item) item.comments += 1
  }

  const posts: CreatorInsightPost[] = captions.map((caption) => {
    const item = metrics.get(caption.id) || { likes: 0, dislikes: 0, comments: 0 }
    return {
      id: caption.id,
      content: caption.content || 'Untitled meme',
      createdAt: caption.created_datetime_utc,
      likes: item.likes,
      dislikes: item.dislikes,
      comments: item.comments,
      score: item.likes - item.dislikes,
    }
  })
  const bestPost = [...posts].sort(
    (a, b) => b.score - a.score || b.comments - a.comments || b.likes - a.likes
  )[0]

  return {
    posts: posts.length,
    likes: posts.reduce((total, post) => total + post.likes, 0),
    dislikes: posts.reduce((total, post) => total + post.dislikes, 0),
    comments: posts.reduce((total, post) => total + post.comments, 0),
    bestPost,
    recentPosts: posts.slice(0, 5),
  }
}
