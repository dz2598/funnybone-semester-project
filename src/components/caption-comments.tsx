'use client'

import { useEffect, useMemo, useState } from 'react'
import { MessageCircle, Reply, Send, Trash2, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import {
  createCaptionCommentAction,
  deleteCaptionCommentAction,
  fetchCaptionCommentsAction,
  type CaptionComment,
} from '@/app/actions/captions/caption-comments'
import { checkAuthStatusAction } from '@/app/actions/auth/check-auth-status'
import { useToast } from '@/hooks/use-toast'

export function CaptionComments({
  captionId,
  onCountChange,
}: {
  captionId: string
  onCountChange?: (count: number) => void
}) {
  const [comments, setComments] = useState<CaptionComment[]>([])
  const [content, setContent] = useState('')
  const [replyTo, setReplyTo] = useState<CaptionComment | null>(null)
  const [loading, setLoading] = useState(true)
  const [posting, setPosting] = useState(false)
  const { toast } = useToast()
  const router = useRouter()

  const loadComments = async () => {
    try {
      setLoading(true)
      const next = await fetchCaptionCommentsAction(captionId)
      setComments(next)
      onCountChange?.(next.length)
    } catch (error) {
      toast({ title: 'Could not load comments', description: error instanceof Error ? error.message : 'Try again.' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadComments()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [captionId])

  const roots = useMemo(() => comments.filter((comment) => comment.parentId === null), [comments])
  const replies = (id: number) => comments.filter((comment) => comment.parentId === id)

  const rememberAndLogin = () => {
    const returnTo = new URL(window.location.href)
    returnTo.searchParams.set('caption', captionId)
    sessionStorage.setItem('crackd-return-to', returnTo.href)
    router.push('/login')
  }

  const submit = async () => {
    if (!content.trim() || posting) return
    const auth = await checkAuthStatusAction()
    if (!auth.isAuthenticated || auth.isAnonymous) {
      rememberAndLogin()
      return
    }
    try {
      setPosting(true)
      await createCaptionCommentAction(captionId, content, replyTo?.id)
      setContent('')
      setReplyTo(null)
      await loadComments()
    } catch (error) {
      toast({ title: 'Comment not posted', description: error instanceof Error ? error.message : 'Try again.', variant: 'destructive' })
    } finally {
      setPosting(false)
    }
  }

  const remove = async (commentId: number) => {
    try {
      await deleteCaptionCommentAction(commentId)
      await loadComments()
    } catch (error) {
      toast({ title: 'Comment not deleted', description: error instanceof Error ? error.message : 'Try again.', variant: 'destructive' })
    }
  }

  const row = (comment: CaptionComment, isReply = false) => (
    <div key={comment.id} className={isReply ? 'ml-8 border-l border-border pl-4' : ''}>
      <div className="rounded-xl border border-border bg-background/70 p-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-foreground">{comment.authorName}</p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-foreground/90">{comment.content}</p>
          </div>
          {comment.isOwner && (
            <button onClick={() => remove(comment.id)} className="text-muted-foreground hover:text-destructive" aria-label="Delete comment">
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
        {!isReply && (
          <button onClick={() => setReplyTo(comment)} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            <Reply className="h-3.5 w-3.5" /> Reply
          </button>
        )}
      </div>
    </div>
  )

  return (
    <section className="mt-4 w-full rounded-2xl border border-border bg-background p-4 text-foreground">
      <div className="mb-4 flex items-center gap-2">
        <MessageCircle className="h-5 w-5 text-primary" />
        <h3 className="font-semibold">Comments</h3>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{comments.length}</span>
      </div>
      <div className="mb-4 space-y-2">
        {replyTo && (
          <div className="flex items-center justify-between rounded-lg bg-muted px-3 py-2 text-xs">
            <span>Replying to {replyTo.authorName}</span>
            <button onClick={() => setReplyTo(null)} aria-label="Cancel reply"><X className="h-4 w-4" /></button>
          </div>
        )}
        <div className="flex gap-2">
          <textarea
            value={content}
            onChange={(event) => setContent(event.target.value.slice(0, 500))}
            placeholder={replyTo ? 'Write a reply…' : 'Join the conversation…'}
            className="min-h-20 flex-1 resize-none rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/40"
          />
          <button
            onClick={submit}
            disabled={!content.trim() || posting}
            className="self-end rounded-xl bg-primary p-3 text-primary-foreground disabled:opacity-50"
            aria-label="Post comment"
          >
            <Send className="h-5 w-5" />
          </button>
        </div>
        <p className="text-right text-xs text-muted-foreground">{content.length}/500</p>
      </div>
      {loading ? (
        <p className="py-5 text-center text-sm text-muted-foreground">Loading comments…</p>
      ) : roots.length === 0 ? (
        <div className="py-6 text-center">
          <p className="font-medium">No comments yet</p>
          <p className="text-sm text-muted-foreground">Be the first to start the conversation.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {roots.map((comment) => (
            <div key={comment.id} className="space-y-2">
              {row(comment)}
              {replies(comment.id).map((reply) => row(reply, true))}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
