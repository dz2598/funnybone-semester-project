'use client'

import { useState } from 'react'
import { Flag } from 'lucide-react'
import { createCaptionReportAction } from '@/app/actions/captions/caption-reports'
import { LoginPromptModal } from '@/components/ui/login-prompt-modal'

export function ReportCaptionButton({
  captionId,
  onReported,
}: {
  captionId: string
  onReported: () => void
}) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('spam')
  const [details, setDetails] = useState('')
  const [status, setStatus] = useState('')
  const [working, setWorking] = useState(false)
  const [showLogin, setShowLogin] = useState(false)

  const submit = async () => {
    setWorking(true)
    setStatus('')
    try {
      await createCaptionReportAction(captionId, reason, details)
      setOpen(false)
      onReported()
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Report could not be submitted.'
      if (message.includes('sign in')) {
        setOpen(false)
        setShowLogin(true)
      } else {
        setStatus(message)
      }
    } finally {
      setWorking(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 flex items-center gap-2 text-sm text-muted-foreground hover:text-red-500"
      >
        <Flag className="h-4 w-4" /> Report meme
      </button>
      {open && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 p-4"
          onMouseDown={() => setOpen(false)}
        >
          <section
            className="w-full max-w-md border bg-background p-6 shadow-2xl"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-red-500">
                  Safety report
                </p>
                <h2 className="mt-2 text-2xl font-bold">Why are you reporting this meme?</h2>
              </div>
              <button type="button" onClick={() => setOpen(false)}>
                Close ×
              </button>
            </div>
            <select
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              className="mt-6 w-full border bg-background p-3"
            >
              <option value="harassment">Harassment or bullying</option>
              <option value="hate">Hate speech</option>
              <option value="sexual">Sexual content</option>
              <option value="violence">Violence or threats</option>
              <option value="spam">Spam or misleading</option>
              <option value="other">Other</option>
            </select>
            <textarea
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              maxLength={500}
              rows={4}
              placeholder="Optional details"
              className="mt-3 w-full resize-y border bg-background p-3"
            />
            <p className="mt-2 text-sm text-muted-foreground">
              After reporting, this meme will be hidden from your feed.
            </p>
            {status && <p className="mt-3 text-sm text-red-500">{status}</p>}
            <button
              type="button"
              onClick={submit}
              disabled={working}
              className="mt-5 w-full bg-red-500 px-4 py-3 font-bold text-white disabled:opacity-50"
            >
              {working ? 'SUBMITTING…' : 'SUBMIT REPORT'}
            </button>
          </section>
        </div>
      )}
      <LoginPromptModal
        open={showLogin}
        onOpenChange={setShowLogin}
        onProceed={() => {
          sessionStorage.setItem('crackd-return-to', window.location.href)
          window.location.assign('/login')
        }}
      />
    </>
  )
}
