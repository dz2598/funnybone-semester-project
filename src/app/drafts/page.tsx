'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { Search, Star } from 'lucide-react'
import { fetchCaptionDraftsAction } from '@/app/actions/captions/caption-drafts'

type Draft = {
  draftId: number
  captionId: string
  name: string
  content: string
  updatedAt: string
  status: 'editing' | 'ready' | 'archived'
  tags: string[]
  isPreferred: boolean
  lastUsedAt: string | null
  originalContent: string
  imageUrl: string
}

function savedLabel(value: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000))
  if (seconds < 60) return 'Saved just now'
  if (seconds < 3600) return `Saved ${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `Saved ${Math.floor(seconds / 3600)}h ago`
  return `Saved ${Math.floor(seconds / 86400)}d ago`
}

export default function DraftsPage() {
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [tagFilter, setTagFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [authRequired, setAuthRequired] = useState(false)

  useEffect(() => {
    fetchCaptionDraftsAction()
      .then((result) => {
        setAuthRequired(result.authRequired)
        setDrafts(result.drafts as Draft[])
      })
      .catch((reason) =>
        setError(reason instanceof Error ? reason.message : 'Please sign in to view drafts.')
      )
      .finally(() => setLoading(false))
  }, [])

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return drafts.filter((draft) => {
      const matchesSearch =
        !term ||
        `${draft.name} ${draft.content} ${draft.originalContent} ${draft.tags.join(' ')}`
          .toLowerCase()
          .includes(term)
      const matchesStatus = statusFilter === 'all' || draft.status === statusFilter
      const matchesTag = tagFilter === 'all' || draft.tags.includes(tagFilter)
      return matchesSearch && matchesStatus && matchesTag
    })
  }, [drafts, query, statusFilter, tagFilter])

  const tags = useMemo(
    () => Array.from(new Set(drafts.flatMap((draft) => draft.tags))).sort(),
    [drafts]
  )
  const counts = useMemo(
    () => ({
      editing: drafts.filter((draft) => draft.status === 'editing').length,
      ready: drafts.filter((draft) => draft.status === 'ready').length,
      archived: drafts.filter((draft) => draft.status === 'archived').length,
    }),
    [drafts]
  )

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.22em] text-primary">
            Private workspace
          </p>
          <h1 className="text-4xl font-black tracking-tight">
            Your Drafts <span className="text-primary">{drafts.length}</span>
          </h1>
          <p className="mt-2 text-muted-foreground">
            Temporary captions saved with their original memes.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:min-w-80">
          <label className="flex items-center gap-2 border bg-background px-3 py-2">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search drafts or tags"
              className="w-full bg-transparent text-sm outline-none"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="border bg-background px-3 py-2 text-sm outline-none"
            >
              <option value="all">All statuses</option>
              <option value="editing">Editing</option>
              <option value="ready">Ready to use</option>
              <option value="archived">Archived</option>
            </select>
            <select
              value={tagFilter}
              onChange={(event) => setTagFilter(event.target.value)}
              className="border bg-background px-3 py-2 text-sm outline-none"
            >
              <option value="all">All tags</option>
              {tags.map((tag) => (
                <option key={tag} value={tag}>
                  #{tag}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {!loading && !authRequired && drafts.length > 0 && (
        <div className="mb-8 grid grid-cols-3 gap-3 text-center">
          <button
            type="button"
            onClick={() => setStatusFilter('editing')}
            className="border p-4 hover:border-primary"
          >
            <strong className="block text-2xl">{counts.editing}</strong>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">Editing</span>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('ready')}
            className="border p-4 hover:border-primary"
          >
            <strong className="block text-2xl">{counts.ready}</strong>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">Ready</span>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('archived')}
            className="border p-4 hover:border-primary"
          >
            <strong className="block text-2xl">{counts.archived}</strong>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
              Archived
            </span>
          </button>
        </div>
      )}

      {loading && <p className="py-16 text-center text-muted-foreground">Loading drafts…</p>}
      {(error || authRequired) && (
        <div className="border p-8 text-center">
          <p className="mb-4">{error || 'Sign in to view your private drafts.'}</p>
          <Link href="/login" className="font-bold text-primary underline">
            Sign in
          </Link>
        </div>
      )}
      {!loading && !error && !authRequired && filtered.length === 0 && (
        <div className="border p-12 text-center text-muted-foreground">
          {drafts.length
            ? 'No drafts match that search.'
            : 'No saved drafts yet. Edit a meme caption to start one.'}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {filtered.map((draft) => (
          <Link
            key={draft.draftId}
            href={`/caption/${draft.captionId}?edit=1&draft=${draft.draftId}`}
            className="group grid overflow-hidden border bg-card sm:grid-cols-[180px_1fr]"
          >
            <div className="relative min-h-48 bg-black">
              <Image
                src={draft.imageUrl}
                alt="Meme draft"
                fill
                className="object-contain"
                unoptimized
              />
            </div>
            <div className="flex min-w-0 flex-col p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-bold uppercase tracking-widest text-primary">
                  {draft.name}
                </p>
                {draft.isPreferred && (
                  <span className="flex items-center gap-1 text-xs font-bold text-amber-500">
                    <Star className="h-3.5 w-3.5 fill-current" /> Preferred
                  </span>
                )}
              </div>
              <p className="mt-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">
                {draft.status === 'ready' ? 'Ready to use' : draft.status}
              </p>
              <p className="mt-2 line-clamp-3 font-semibold">{draft.content}</p>
              {draft.tags.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {draft.tags.map((tag) => (
                    <span key={tag} className="bg-primary/10 px-2 py-1 text-xs text-primary">
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
              <p className="mt-5 text-xs font-bold uppercase tracking-widest text-muted-foreground">
                Original Caption
              </p>
              <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                {draft.originalContent}
              </p>
              <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-5 text-xs text-muted-foreground">
                <span>{savedLabel(draft.updatedAt)}</span>
                {draft.lastUsedAt && (
                  <span>Last used {savedLabel(draft.lastUsedAt).replace('Saved ', '')}</span>
                )}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </main>
  )
}
