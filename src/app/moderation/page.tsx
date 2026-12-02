'use client'

import Image from 'next/image'
import { useEffect, useMemo, useState } from 'react'
import {
  fetchCaptionReportsAction,
  reviewCaptionReportAction,
} from '@/app/actions/captions/caption-reports'

type Report = {
  id: number
  captionId: string
  reason: string
  details: string | null
  status: string
  createdAt: string
  caption: string
  imageUrl: string
}

export default function ModerationPage() {
  const [reports, setReports] = useState<Report[]>([])
  const [filter, setFilter] = useState('pending')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [workingId, setWorkingId] = useState<number | null>(null)
  const [accessDenied, setAccessDenied] = useState(false)

  useEffect(() => {
    fetchCaptionReportsAction()
      .then((result) => {
        setAccessDenied(result.accessDenied)
        setReports(result.reports as Report[])
      })
      .catch((reason) =>
        setError(reason instanceof Error ? reason.message : 'Reports could not be loaded.')
      )
      .finally(() => setLoading(false))
  }, [])

  const visible = useMemo(
    () => reports.filter((report) => filter === 'all' || report.status === filter),
    [reports, filter]
  )

  const review = async (id: number, status: 'dismissed' | 'removed') => {
    setWorkingId(id)
    try {
      await reviewCaptionReportAction(id, status)
      setReports((items) => items.map((item) => (item.id === id ? { ...item, status } : item)))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Report could not be reviewed.')
    } finally {
      setWorkingId(null)
    }
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.22em] text-primary">
            Admin tools
          </p>
          <h1 className="text-4xl font-black tracking-tight">Moderation Queue</h1>
          <p className="mt-2 text-muted-foreground">
            Review community reports without exposing reporter identities.
          </p>
        </div>
        <select
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          className="border bg-background px-4 py-3"
        >
          <option value="pending">Pending</option>
          <option value="dismissed">Dismissed</option>
          <option value="removed">Removed</option>
          <option value="all">All reports</option>
        </select>
      </div>
      {loading && <p className="py-16 text-center text-muted-foreground">Loading reports…</p>}
      {!loading && accessDenied && (
        <div className="border p-10 text-center">
          <h2 className="text-2xl font-bold">Moderator access required</h2>
          <p className="mt-3 text-muted-foreground">
            Your account can submit reports, but it has not been granted permission to review other
            users&apos; reports.
          </p>
        </div>
      )}
      {error && <div className="mb-6 border border-red-500/40 p-5 text-red-500">{error}</div>}
      {!loading && !error && !accessDenied && visible.length === 0 && (
        <div className="border p-12 text-center text-muted-foreground">
          No {filter === 'all' ? '' : filter} reports.
        </div>
      )}
      <div className="grid gap-5">
        {visible.map((report) => (
          <article
            key={report.id}
            className="grid overflow-hidden border bg-card sm:grid-cols-[220px_1fr]"
          >
            <div className="relative min-h-56 bg-black">
              <Image
                src={report.imageUrl}
                alt="Reported meme"
                fill
                className="object-contain"
                unoptimized
              />
            </div>
            <div className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-bold uppercase tracking-widest text-red-500">
                  {report.reason}
                </span>
                <span className="text-xs uppercase tracking-widest text-muted-foreground">
                  {report.status}
                </span>
              </div>
              <p className="mt-4 text-lg font-semibold">{report.caption}</p>
              {report.details && (
                <p className="mt-3 border-l-2 border-primary pl-3 text-sm text-muted-foreground">
                  {report.details}
                </p>
              )}
              <p className="mt-4 text-xs text-muted-foreground">
                Reported {new Date(report.createdAt).toLocaleString()}
              </p>
              {report.status === 'pending' && (
                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => review(report.id, 'dismissed')}
                    disabled={workingId === report.id}
                    className="border px-4 py-3 font-bold hover:bg-muted disabled:opacity-50"
                  >
                    DISMISS REPORT
                  </button>
                  <button
                    type="button"
                    onClick={() => review(report.id, 'removed')}
                    disabled={workingId === report.id}
                    className="bg-red-500 px-4 py-3 font-bold text-white disabled:opacity-50"
                  >
                    REMOVE MEME
                  </button>
                </div>
              )}
            </div>
          </article>
        ))}
      </div>
    </main>
  )
}
