'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  deleteCaptionDraftAction,
  fetchCaptionDraftAction,
  markCaptionDraftUsedAction,
  organizeCaptionDraftAction,
  renameCaptionDraftAction,
  saveCaptionDraftAction,
} from '@/app/actions/captions/caption-drafts'
import { checkAuthStatusAction } from '@/app/actions/auth/check-auth-status'
import { LoginPromptModal } from '@/components/ui/login-prompt-modal'

type Props = {
  captionId: string
  imageUrl: string
  originalCaption: string
  triggerClassName?: string
  initialOpen?: boolean
  initialDraftId?: number | null
}

function wrapCaption(context: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const words = text.trim().split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word
    if (line && context.measureText(candidate).width > maxWidth) {
      lines.push(line)
      line = word
    } else {
      line = candidate
    }
  }
  if (line) lines.push(line)
  return lines.length ? lines : ['']
}

type CaptionPlacement = 'above' | 'below'
type DraftStatus = 'editing' | 'ready' | 'archived'
type DraftVersion = {
  id: number
  name: string
  content: string
  updatedAt: string
  status: DraftStatus
  tags: string[]
  isPreferred: boolean
  lastUsedAt: string | null
}

function relativeSaveTime(value: string | null) {
  if (!value) return ''
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000))
  if (seconds < 10) return 'Saved just now'
  if (seconds < 60) return `Saved ${seconds}s ago`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `Saved ${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  return `Saved ${hours}h ago`
}

async function createDraftImage(imageUrl: string, caption: string, placement: CaptionPlacement) {
  const response = await fetch(imageUrl)
  if (!response.ok) throw new Error('Image could not be loaded.')
  const bitmap = await createImageBitmap(await response.blob())
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Image editor is unavailable.')

  const width = Math.max(bitmap.width, 720)
  const imageHeight = Math.round(bitmap.height * (width / bitmap.width))
  const fontSize = Math.max(28, Math.round(width * 0.045))
  const padding = Math.round(width * 0.06)
  context.font = `700 ${fontSize}px Arial, Helvetica, sans-serif`
  const lines = wrapCaption(context, caption, width - padding * 2)
  const lineHeight = Math.round(fontSize * 1.28)
  const captionHeight = Math.max(Math.round(width * 0.16), lines.length * lineHeight + 72)

  canvas.width = width
  canvas.height = imageHeight + captionHeight
  context.fillStyle = '#050505'
  context.fillRect(0, 0, canvas.width, canvas.height)
  const imageY = placement === 'above' ? captionHeight : 0
  const captionY = placement === 'above' ? 0 : imageHeight
  context.drawImage(bitmap, 0, imageY, width, imageHeight)
  context.fillStyle = '#fff'
  context.font = `700 ${fontSize}px Arial, Helvetica, sans-serif`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  const firstY = captionY + (captionHeight - lines.length * lineHeight) / 2 + lineHeight / 2
  lines.forEach((text, index) => context.fillText(text, width / 2, firstY + index * lineHeight))
  bitmap.close()

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Image could not be created.'))),
      'image/png'
    )
  })
}

export function TemporaryCaptionEditor({
  captionId,
  imageUrl,
  originalCaption,
  triggerClassName,
  initialOpen = false,
  initialDraftId = null,
}: Props) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(originalCaption)
  const [savedDraft, setSavedDraft] = useState(originalCaption)
  const [hasSavedDraft, setHasSavedDraft] = useState(false)
  const [working, setWorking] = useState(false)
  const [status, setStatus] = useState('')
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [showLoginPrompt, setShowLoginPrompt] = useState(false)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [versions, setVersions] = useState<DraftVersion[]>([])
  const [activeDraftId, setActiveDraftId] = useState<number | null>(null)
  const [activeDraftName, setActiveDraftName] = useState('Draft 1')
  const [draftStatus, setDraftStatus] = useState<DraftStatus>('editing')
  const [draftTags, setDraftTags] = useState<string[]>([])
  const [tagInput, setTagInput] = useState('')
  const [isPreferred, setIsPreferred] = useState(false)
  const [compareDraftId, setCompareDraftId] = useState<number | null>(null)
  const [, setClock] = useState(0)
  const [placement, setPlacement] = useState<CaptionPlacement>('below')
  const isDirty = draft.trim() !== savedDraft.trim()

  useEffect(() => {
    if (!open || !isDirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [open, isDirty])

  useEffect(() => {
    if (!open || !savedAt) return
    const interval = window.setInterval(() => setClock((value) => value + 1), 15000)
    return () => window.clearInterval(interval)
  }, [open, savedAt])

  const requestClose = () => {
    if (isDirty && !window.confirm('Discard your unsaved caption changes?')) return
    setOpen(false)
  }

  const openEditor = async () => {
    setDraft(originalCaption)
    setSavedDraft(originalCaption)
    setHasSavedDraft(false)
    setSavedAt(null)
    setVersions([])
    setActiveDraftId(null)
    setActiveDraftName('Draft 1')
    setDraftStatus('editing')
    setDraftTags([])
    setTagInput('')
    setIsPreferred(false)
    setCompareDraftId(null)
    setStatus('')
    setOpen(true)
    try {
      const auth = await checkAuthStatusAction()
      const signedIn = auth.isAuthenticated && !auth.isAnonymous
      setIsAuthenticated(signedIn)
      if (!signedIn) {
        setStatus('Sign in to save this private draft. Copy and download still work.')
        return
      }
      const existing = await fetchCaptionDraftAction(captionId)
      if (existing.length) {
        const current = existing.find((version) => version.id === initialDraftId) ?? existing[0]
        setVersions(existing)
        setActiveDraftId(current.id)
        setActiveDraftName(current.name)
        setDraft(current.content)
        setSavedDraft(current.content)
        setHasSavedDraft(true)
        setSavedAt(current.updatedAt)
        setDraftStatus(current.status)
        setDraftTags(current.tags)
        setIsPreferred(current.isPreferred)
        setCompareDraftId(existing[1]?.id ?? null)
      }
    } catch {
      setStatus('Draft could not be loaded. Copy and download still work.')
    }
  }

  useEffect(() => {
    if (initialOpen) void openEditor()
    // Open when the caption page finishes resolving its Drafts workspace query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOpen])

  const saveDraft = async (showStatus = true, options?: { asNew?: boolean; name?: string }) => {
    if (!isAuthenticated) {
      if (showStatus) {
        setOpen(false)
        setShowLoginPrompt(true)
      }
      return false
    }
    try {
      const saved = await saveCaptionDraftAction(
        captionId,
        draft,
        options?.asNew ? null : activeDraftId,
        options?.name || activeDraftName
      )
      const savedVersion = {
        id: saved.id,
        name: saved.name,
        content: saved.content,
        updatedAt: saved.updatedAt,
        status: saved.status,
        tags: saved.tags,
        isPreferred: saved.isPreferred,
        lastUsedAt: saved.lastUsedAt,
      }
      setVersions((items) => [savedVersion, ...items.filter((item) => item.id !== saved.id)])
      setActiveDraftId(saved.id)
      setActiveDraftName(saved.name)
      setDraft(saved.content)
      setSavedDraft(saved.content)
      setHasSavedDraft(true)
      setSavedAt(saved.updatedAt)
      setDraftStatus(saved.status)
      setDraftTags(saved.tags)
      setIsPreferred(saved.isPreferred)
      if (showStatus) setStatus('Private draft saved.')
      return true
    } catch (error) {
      if (showStatus)
        setStatus(error instanceof Error ? error.message : 'Draft could not be saved.')
      return false
    }
  }

  useEffect(() => {
    if (!open || !isAuthenticated || !isDirty || !draft.trim()) return
    const timeout = window.setTimeout(async () => {
      const saved = await saveDraft(false)
      if (saved) setStatus('Changes auto-saved.')
    }, 1500)
    return () => window.clearTimeout(timeout)
  }, [draft, isAuthenticated, isDirty, open])

  const selectVersion = (id: number) => {
    const version = versions.find((item) => item.id === id)
    if (!version) return
    if (isDirty && !window.confirm('Switch versions and discard unsaved changes?')) return
    setActiveDraftId(version.id)
    setActiveDraftName(version.name)
    setDraft(version.content)
    setSavedDraft(version.content)
    setSavedAt(version.updatedAt)
    setDraftStatus(version.status)
    setDraftTags(version.tags)
    setTagInput('')
    setIsPreferred(version.isPreferred)
    setHasSavedDraft(true)
    if (compareDraftId === id) {
      setCompareDraftId(versions.find((item) => item.id !== id)?.id ?? null)
    }
    setStatus('')
  }

  const saveAsNewVersion = async () => {
    const suggested = `Draft ${versions.length + 1}`
    const name = window.prompt('Name this new draft version:', suggested)?.trim()
    if (!name) return
    const saved = await saveDraft(false, { asNew: true, name })
    if (saved) setStatus(`Saved as ${name}.`)
  }

  const duplicateVersion = async () => {
    const name = window.prompt('Name the duplicated version:', `Copy of ${activeDraftName}`)?.trim()
    if (!name) return
    const saved = await saveDraft(false, { asNew: true, name })
    if (saved) setStatus(`Duplicated as ${name}.`)
  }

  const renameVersion = async () => {
    if (!activeDraftId) return
    const name = window.prompt('Rename this draft version:', activeDraftName)?.trim()
    if (!name || name === activeDraftName) return
    try {
      const renamed = await renameCaptionDraftAction(activeDraftId, name)
      setActiveDraftName(renamed.name)
      setSavedAt(renamed.updatedAt)
      setVersions((items) =>
        items.map((item) =>
          item.id === activeDraftId
            ? { ...item, name: renamed.name, updatedAt: renamed.updatedAt }
            : item
        )
      )
      setStatus(`Renamed to ${renamed.name}.`)
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Draft could not be renamed.')
    }
  }

  const saveOrganization = async (nextPreferred = isPreferred) => {
    if (!activeDraftId) {
      setStatus('Save this caption before organizing it.')
      return
    }
    setWorking(true)
    try {
      const organized = await organizeCaptionDraftAction(
        activeDraftId,
        draftStatus,
        draftTags,
        nextPreferred
      )
      setIsPreferred(organized.isPreferred)
      setSavedAt(organized.updatedAt)
      setVersions((items) =>
        items.map((item) => ({
          ...item,
          isPreferred: organized.isPreferred
            ? item.id === activeDraftId
            : item.id === activeDraftId
              ? false
              : item.isPreferred,
          ...(item.id === activeDraftId
            ? {
                status: organized.status,
                tags: organized.tags,
                updatedAt: organized.updatedAt,
              }
            : {}),
        }))
      )
      setStatus('Draft workspace details saved.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Draft organization could not be saved.')
    } finally {
      setWorking(false)
    }
  }

  const addTag = () => {
    const tag = tagInput.trim().toLowerCase().replace(/^#/, '')
    if (!tag || draftTags.includes(tag)) {
      setTagInput('')
      return
    }
    if (draftTags.length >= 8) {
      setStatus('Use no more than 8 tags per draft.')
      return
    }
    setDraftTags((items) => [...items, tag.slice(0, 24)])
    setTagInput('')
  }

  const recordUsage = async () => {
    if (!isAuthenticated || !activeDraftId) return false
    try {
      const used = await markCaptionDraftUsedAction(activeDraftId)
      setVersions((items) =>
        items.map((item) =>
          item.id === activeDraftId ? { ...item, lastUsedAt: used.lastUsedAt } : item
        )
      )
      return true
    } catch {
      return false
    }
  }

  const deleteDraft = async () => {
    if (!window.confirm('Delete this private draft? The original caption will not change.')) return
    setWorking(true)
    try {
      if (!activeDraftId) return
      await deleteCaptionDraftAction(activeDraftId)
      const remaining = versions.filter((item) => item.id !== activeDraftId)
      setVersions(remaining)
      if (compareDraftId === activeDraftId) {
        setCompareDraftId(remaining.find((item) => item.id !== remaining[0]?.id)?.id ?? null)
      }
      if (remaining.length) {
        const next = remaining[0]
        setActiveDraftId(next.id)
        setActiveDraftName(next.name)
        setDraft(next.content)
        setSavedDraft(next.content)
        setSavedAt(next.updatedAt)
        setDraftStatus(next.status)
        setDraftTags(next.tags)
        setIsPreferred(next.isPreferred)
        setHasSavedDraft(true)
      } else {
        setActiveDraftId(null)
        setActiveDraftName('Draft 1')
        setDraft(originalCaption)
        setSavedDraft(originalCaption)
        setHasSavedDraft(false)
        setSavedAt(null)
        setDraftStatus('editing')
        setDraftTags([])
        setIsPreferred(false)
      }
      setStatus('Draft version deleted. Original caption unchanged.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Draft could not be deleted.')
    } finally {
      setWorking(false)
    }
  }

  const copyText = async () => {
    await navigator.clipboard.writeText(draft.trim())
    const saved = isAuthenticated ? await saveDraft(false) : false
    await recordUsage()
    setStatus(saved ? 'Caption copied and draft saved.' : 'Caption copied.')
  }

  const makeImage = async (mode: 'copy' | 'download') => {
    setWorking(true)
    try {
      const blob = await createDraftImage(imageUrl, draft, placement)
      if (mode === 'copy') {
        if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
          throw new Error('Image copy is not supported by this browser.')
        }
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      } else {
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `crackd-${captionId}-draft.png`
        link.click()
        URL.revokeObjectURL(url)
      }
      const saved = isAuthenticated ? await saveDraft(false) : false
      await recordUsage()
      setStatus(
        `${mode === 'copy' ? 'Image copied' : 'PNG downloaded'}${saved ? ' and draft saved' : ''}.`
      )
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Image could not be created.')
    } finally {
      setWorking(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={openEditor}
        className={
          triggerClassName ||
          'mt-5 rounded-lg border border-primary/40 px-5 py-2.5 text-sm font-semibold hover:bg-primary/10'
        }
      >
        Edit / Temp
      </button>
      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] overflow-y-auto bg-black/85 p-4 backdrop-blur-sm"
            onMouseDown={requestClose}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby={`draft-title-${captionId}`}
              className="mx-auto my-4 w-full max-w-6xl border border-primary/40 bg-background shadow-2xl"
              onMouseDown={(event) => event.stopPropagation()}
            >
              <header className="flex items-start justify-between border-b border-primary/25 p-5">
                <div>
                  <p className="text-xs tracking-[0.2em] text-primary">PRIVATE DRAFT</p>
                  <h2 id={`draft-title-${captionId}`} className="mt-2 text-2xl font-semibold">
                    Temporary caption editor
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={requestClose}
                  className="text-muted-foreground hover:text-foreground"
                >
                  Close ×
                </button>
              </header>
              <div className="grid gap-6 p-5 md:grid-cols-[1.2fr_0.8fr]">
                <figure className="flex flex-col overflow-hidden border border-primary/25 bg-black">
                  {placement === 'above' && (
                    <figcaption className="border-b border-white/20 p-5 text-center text-lg font-bold text-white">
                      {draft || 'Your caption will appear here.'}
                    </figcaption>
                  )}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageUrl}
                    alt="Draft preview"
                    className="max-h-[58vh] w-full object-contain"
                  />
                  {placement === 'below' && (
                    <figcaption className="border-t border-white/20 p-5 text-center text-lg font-bold text-white">
                      {draft || 'Your caption will appear here.'}
                    </figcaption>
                  )}
                </figure>
                <div className="flex flex-col gap-4">
                  {isAuthenticated && (
                    <div className="border border-primary/25 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs tracking-[0.16em] text-primary">
                          DRAFT VERSIONS ({versions.length})
                        </p>
                        {activeDraftId && (
                          <button
                            type="button"
                            onClick={renameVersion}
                            className="text-xs font-semibold text-primary hover:underline"
                          >
                            RENAME
                          </button>
                        )}
                      </div>
                      {versions.length ? (
                        <select
                          value={activeDraftId || ''}
                          onChange={(event) => selectVersion(Number(event.target.value))}
                          className="mt-3 w-full border border-primary/30 bg-background px-3 py-2 font-semibold outline-none focus:border-primary"
                        >
                          {versions.map((version) => (
                            <option key={version.id} value={version.id}>
                              {version.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <p className="mt-2 text-sm text-muted-foreground">
                          Your first edit will become Draft 1.
                        </p>
                      )}
                      {versions.length > 1 && activeDraftId && (
                        <div className="mt-4 border-t border-primary/20 pt-4">
                          <label
                            htmlFor={`compare-${captionId}`}
                            className="text-xs tracking-[0.16em] text-muted-foreground"
                          >
                            COMPARE WITH
                          </label>
                          <select
                            id={`compare-${captionId}`}
                            value={compareDraftId || ''}
                            onChange={(event) =>
                              setCompareDraftId(
                                event.target.value ? Number(event.target.value) : null
                              )
                            }
                            className="mt-2 w-full border border-primary/30 bg-background px-3 py-2 outline-none focus:border-primary"
                          >
                            <option value="">Choose another version</option>
                            {versions
                              .filter((version) => version.id !== activeDraftId)
                              .map((version) => (
                                <option key={version.id} value={version.id}>
                                  {version.name}
                                </option>
                              ))}
                          </select>
                          {compareDraftId &&
                            (() => {
                              const comparison = versions.find(
                                (version) => version.id === compareDraftId
                              )
                              if (!comparison) return null
                              return (
                                <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                                  <div className="border border-primary/20 bg-primary/5 p-3">
                                    <p className="mb-2 text-xs font-semibold tracking-[0.12em] text-primary">
                                      {activeDraftName}
                                    </p>
                                    <p className="leading-relaxed">{draft}</p>
                                  </div>
                                  <div className="border border-primary/20 p-3">
                                    <p className="mb-2 text-xs font-semibold tracking-[0.12em] text-muted-foreground">
                                      {comparison.name}
                                    </p>
                                    <p className="leading-relaxed">{comparison.content}</p>
                                  </div>
                                </div>
                              )
                            })()}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="border border-primary/20 bg-primary/5 p-4">
                    <p className="text-xs tracking-[0.16em] text-muted-foreground">
                      ORIGINAL CAPTION
                    </p>
                    <p className="mt-2 text-sm leading-relaxed">{originalCaption}</p>
                  </div>
                  <label
                    htmlFor={`draft-${captionId}`}
                    className="text-xs tracking-[0.16em] text-primary"
                  >
                    MY DRAFT
                  </label>
                  <textarea
                    id={`draft-${captionId}`}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    maxLength={500}
                    rows={7}
                    className="min-h-40 resize-y border border-primary/30 bg-background p-4 outline-none focus:border-primary"
                  />
                  <p className="text-sm text-muted-foreground">
                    Saved privately with this original meme. The published caption will not change.
                  </p>
                  {isAuthenticated && (
                    <div className="border border-primary/25 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs tracking-[0.16em] text-primary">ORGANIZE DRAFT</p>
                        {activeDraftId && (
                          <button
                            type="button"
                            onClick={() => saveOrganization(!isPreferred)}
                            disabled={working}
                            className={`text-xs font-bold ${isPreferred ? 'text-amber-500' : 'text-muted-foreground hover:text-primary'}`}
                          >
                            {isPreferred ? '★ PREFERRED' : '☆ MARK PREFERRED'}
                          </button>
                        )}
                      </div>
                      <label
                        className="mt-3 block text-xs tracking-[0.12em] text-muted-foreground"
                        htmlFor={`status-${captionId}`}
                      >
                        STATUS
                      </label>
                      <select
                        id={`status-${captionId}`}
                        value={draftStatus}
                        onChange={(event) => setDraftStatus(event.target.value as DraftStatus)}
                        className="mt-2 w-full border border-primary/30 bg-background px-3 py-2 outline-none focus:border-primary"
                      >
                        <option value="editing">Editing</option>
                        <option value="ready">Ready to use</option>
                        <option value="archived">Archived</option>
                      </select>
                      <label
                        className="mt-3 block text-xs tracking-[0.12em] text-muted-foreground"
                        htmlFor={`tags-${captionId}`}
                      >
                        TAGS
                      </label>
                      <div className="mt-2 flex gap-2">
                        <input
                          id={`tags-${captionId}`}
                          value={tagInput}
                          onChange={(event) => setTagInput(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault()
                              addTag()
                            }
                          }}
                          maxLength={25}
                          placeholder="finals, reaction…"
                          className="min-w-0 flex-1 border border-primary/30 bg-background px-3 py-2 outline-none focus:border-primary"
                        />
                        <button
                          type="button"
                          onClick={addTag}
                          className="border border-primary/30 px-3 py-2 font-semibold hover:bg-primary/10"
                        >
                          ADD
                        </button>
                      </div>
                      {draftTags.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {draftTags.map((tag) => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() =>
                                setDraftTags((items) => items.filter((item) => item !== tag))
                              }
                              className="bg-primary/10 px-2 py-1 text-xs text-primary"
                            >
                              #{tag} ×
                            </button>
                          ))}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => saveOrganization()}
                        disabled={working || !activeDraftId}
                        className="mt-3 w-full border border-primary/35 px-4 py-2 text-sm font-semibold hover:bg-primary/10 disabled:opacity-40"
                      >
                        SAVE ORGANIZATION
                      </button>
                    </div>
                  )}
                  <fieldset
                    className="flex flex-wrap gap-2"
                    aria-label="Caption position in copied or downloaded image"
                  >
                    <legend className="mb-2 text-xs tracking-[0.16em] text-primary">
                      CAPTION POSITION
                    </legend>
                    {(['above', 'below'] as const).map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setPlacement(option)}
                        className={`rounded-lg border px-3 py-2 text-sm font-semibold ${placement === option ? 'border-primary bg-primary text-primary-foreground' : 'border-primary/30 hover:bg-primary/10'}`}
                      >
                        {option === 'above' ? 'ABOVE IMAGE' : 'BELOW IMAGE'}
                      </button>
                    ))}
                  </fieldset>
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className={isDirty ? 'text-amber-500' : 'text-emerald-500'}>
                      {isDirty
                        ? 'UNSAVED CHANGES'
                        : hasSavedDraft
                          ? relativeSaveTime(savedAt)
                          : 'NO SAVED DRAFT'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraft(originalCaption)}
                      disabled={working || draft === originalCaption}
                      className="text-primary hover:underline disabled:opacity-40"
                    >
                      RESET TO ORIGINAL
                    </button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => saveDraft()}
                      disabled={
                        working || !draft.trim() || (isAuthenticated && hasSavedDraft && !isDirty)
                      }
                      className="rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-50"
                    >
                      {!isAuthenticated
                        ? 'SIGN IN TO SAVE DRAFT'
                        : isDirty
                          ? 'SAVE CHANGES'
                          : hasSavedDraft
                            ? 'SAVED'
                            : 'SAVE DRAFT'}
                    </button>
                    <button
                      type="button"
                      onClick={copyText}
                      disabled={!draft.trim()}
                      className="rounded-lg border border-primary/35 px-4 py-3 font-semibold hover:bg-primary/10"
                    >
                      COPY TEXT
                    </button>
                    <button
                      type="button"
                      onClick={() => makeImage('copy')}
                      disabled={working || !draft.trim()}
                      className="rounded-lg border border-primary/35 px-4 py-3 font-semibold hover:bg-primary/10"
                    >
                      COPY IMAGE
                    </button>
                    <button
                      type="button"
                      onClick={() => makeImage('download')}
                      disabled={working || !draft.trim()}
                      className="rounded-lg border border-primary/35 px-4 py-3 font-semibold hover:bg-primary/10"
                    >
                      DOWNLOAD PNG
                    </button>
                    {isAuthenticated && (
                      <button
                        type="button"
                        onClick={saveAsNewVersion}
                        disabled={working || !draft.trim()}
                        className="rounded-lg border border-primary/35 px-4 py-3 font-semibold hover:bg-primary/10"
                      >
                        SAVE AS NEW VERSION
                      </button>
                    )}
                    {isAuthenticated && activeDraftId && (
                      <button
                        type="button"
                        onClick={duplicateVersion}
                        disabled={working || !draft.trim()}
                        className="rounded-lg border border-primary/35 px-4 py-3 font-semibold hover:bg-primary/10"
                      >
                        DUPLICATE VERSION
                      </button>
                    )}
                    {hasSavedDraft && (
                      <button
                        type="button"
                        onClick={deleteDraft}
                        disabled={working}
                        className="rounded-lg border border-red-500/40 px-4 py-3 font-semibold text-red-500 hover:bg-red-500/10 sm:col-span-2"
                      >
                        DELETE DRAFT
                      </button>
                    )}
                  </div>
                  {status && <p className="text-sm text-primary">{status}</p>}
                </div>
              </div>
            </section>
          </div>,
          document.body
        )}
      <LoginPromptModal
        open={showLoginPrompt}
        onOpenChange={setShowLoginPrompt}
        onProceed={() => {
          const returnTo = new URL(window.location.href)
          returnTo.searchParams.set('caption', captionId)
          sessionStorage.setItem('crackd-return-to', returnTo.href)
          window.location.assign('/login')
        }}
      />
    </>
  )
}
