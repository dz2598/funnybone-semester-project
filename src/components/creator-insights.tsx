'use client'

import { useEffect, useState } from 'react'
import { BarChart3, MessageCircle, Sparkles, ThumbsDown, ThumbsUp } from 'lucide-react'
import {
  fetchCreatorInsightsAction,
  type CreatorInsights,
} from '@/app/actions/profile/fetch-creator-insights-action'

const emptyInsights: CreatorInsights = {
  posts: 0,
  likes: 0,
  dislikes: 0,
  comments: 0,
  bestPost: null,
  recentPosts: [],
}

export function CreatorInsightsPanel() {
  const [insights, setInsights] = useState<CreatorInsights>(emptyInsights)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    fetchCreatorInsightsAction()
      .then(setInsights)
      .catch((reason) => setError(reason instanceof Error ? reason.message : 'Insights unavailable.'))
      .finally(() => setLoading(false))
  }, [])

  const stats = [
    { label: 'Posts', value: insights.posts, icon: Sparkles },
    { label: 'Likes', value: insights.likes, icon: ThumbsUp },
    { label: 'Dislikes', value: insights.dislikes, icon: ThumbsDown },
    { label: 'Comments', value: insights.comments, icon: MessageCircle },
  ]

  return (
    <section className="mb-8 rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="mb-5 flex items-center gap-3">
        <div className="rounded-xl bg-primary/10 p-2 text-primary"><BarChart3 className="h-5 w-5" /></div>
        <div>
          <h2 className="text-lg font-semibold">Creator Insights</h2>
          <p className="text-sm text-muted-foreground">See how your public memes are performing.</p>
        </div>
      </div>

      {loading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Loading your insights…</p>
      ) : error ? (
        <p className="rounded-xl bg-destructive/10 p-4 text-sm text-destructive">{error}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {stats.map(({ label, value, icon: Icon }) => (
              <div key={label} className="rounded-xl border border-border bg-background p-4">
                <Icon className="mb-3 h-4 w-4 text-primary" />
                <p className="text-2xl font-bold">{value}</p>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
              </div>
            ))}
          </div>

          {insights.bestPost ? (
            <div className="mt-5 rounded-xl border border-primary/30 bg-primary/5 p-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-widest text-primary">Best-performing meme</p>
              <p className="font-medium">{insights.bestPost.content}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {insights.bestPost.likes} likes · {insights.bestPost.dislikes} dislikes · {insights.bestPost.comments} comments
              </p>
            </div>
          ) : (
            <div className="mt-5 rounded-xl border border-dashed border-border p-6 text-center">
              <p className="font-medium">No public posts yet</p>
              <p className="text-sm text-muted-foreground">Publish a meme to start tracking its performance.</p>
            </div>
          )}

          {insights.recentPosts.length > 0 && (
            <div className="mt-5">
              <h3 className="mb-3 text-sm font-semibold">Recent post performance</h3>
              <div className="space-y-2">
                {insights.recentPosts.map((post) => (
                  <div key={post.id} className="flex items-center justify-between gap-4 rounded-xl border border-border px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{post.content}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(new Date(post.createdAt))}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
                      <span>👍 {post.likes}</span><span>👎 {post.dislikes}</span><span>💬 {post.comments}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  )
}
