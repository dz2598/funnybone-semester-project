"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  fetchMemeCaptionDraftAction,
  saveMemeCaptionDraftAction,
  deleteMemeCaptionDraftAction,
} from "@/app/actions/captions/meme-caption-drafts";

type Props = {
  memeId: number;
  imageUrl: string;
  originalCaption: string;
  initialDraftCaption?: string | null;
};

function wrapCaption(context: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && context.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

async function createRemixedImage(imageUrl: string, caption: string) {
  const response = await fetch(imageUrl);
  if (!response.ok) throw new Error("Image could not be loaded.");
  const bitmap = await createImageBitmap(await response.blob());
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Image editor is unavailable.");

  const width = Math.max(bitmap.width, 720);
  const scale = width / bitmap.width;
  const imageHeight = Math.round(bitmap.height * scale);
  const fontSize = Math.max(28, Math.round(width * 0.045));
  const horizontalPadding = Math.round(width * 0.06);
  context.font = `700 ${fontSize}px Arial, Helvetica, sans-serif`;
  const lines = wrapCaption(context, caption, width - horizontalPadding * 2);
  const lineHeight = Math.round(fontSize * 1.28);
  const captionHeight = Math.max(
    Math.round(width * 0.16),
    lines.length * lineHeight + Math.round(width * 0.1)
  );

  canvas.width = width;
  canvas.height = imageHeight + captionHeight;
  context.fillStyle = "#050505";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, width, imageHeight);
  context.fillStyle = "#ffffff";
  context.font = `700 ${fontSize}px Arial, Helvetica, sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  const firstLineY = imageHeight + (captionHeight - lines.length * lineHeight) / 2 + lineHeight / 2;
  lines.forEach((line, index) => {
    context.fillText(line, width / 2, firstLineY + index * lineHeight);
  });
  bitmap.close();

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Image could not be created."));
    }, "image/png");
  });
}

export function TemporaryCaptionEditor({
  memeId,
  imageUrl,
  originalCaption,
  initialDraftCaption,
}: Props) {
  const [open, setOpen] = useState(false);
  const [draftCaption, setDraftCaption] = useState(initialDraftCaption || originalCaption);
  const [savedCaption, setSavedCaption] = useState(initialDraftCaption || originalCaption);
  const [hasSavedDraft, setHasSavedDraft] = useState(Boolean(initialDraftCaption));
  const [working, setWorking] = useState(false);
  const [status, setStatus] = useState("");
  const isDirty = draftCaption.trim() !== savedCaption.trim();
  const needsSaving = !hasSavedDraft || isDirty;

  useEffect(() => {
    if (!open || !isDirty) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [open, isDirty]);

  function requestClose() {
    if (isDirty && !window.confirm("Discard your unsaved caption changes?")) return;
    setOpen(false);
  }

  async function openEditor() {
    const initialCaption = initialDraftCaption || originalCaption;
    setDraftCaption(initialCaption);
    setSavedCaption(initialCaption);
    setHasSavedDraft(Boolean(initialDraftCaption));
    setStatus("");
    setOpen(true);
    try {
      const savedDraft = await fetchMemeCaptionDraftAction(memeId);
      if (savedDraft) {
        setDraftCaption(savedDraft);
        setSavedCaption(savedDraft);
        setHasSavedDraft(true);
      }
    } catch {
      // The editor remains useful for copying and downloading while signed out.
    }
  }

  async function saveDraft(showStatus = true) {
    try {
      const saved = await saveMemeCaptionDraftAction(memeId, draftCaption);
      setDraftCaption(saved.caption);
      setSavedCaption(saved.caption);
      setHasSavedDraft(true);
      if (showStatus) setStatus("Draft saved privately in My Memes.");
      return true;
    } catch (error) {
      if (showStatus) {
        setStatus(error instanceof Error ? error.message : "Draft could not be saved.");
      }
      return false;
    }
  }

  function resetToOriginal() {
    setDraftCaption(originalCaption);
    setStatus("Restored in the editor. Save to keep this version.");
  }

  async function deleteDraft() {
    if (!window.confirm("Delete this private draft? The original meme will not change.")) return;
    setWorking(true);
    try {
      await deleteMemeCaptionDraftAction(memeId);
      setDraftCaption(originalCaption);
      setSavedCaption(originalCaption);
      setHasSavedDraft(false);
      setStatus("Private draft deleted. Original meme unchanged.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Draft could not be deleted.");
    } finally {
      setWorking(false);
    }
  }

  async function copyText() {
    await navigator.clipboard.writeText(draftCaption.trim());
    const saved = await saveDraft(false);
    setStatus(saved ? "Caption copied and draft saved." : "Caption copied. Original post unchanged.");
  }

  async function copyImage() {
    setWorking(true);
    setStatus("");
    try {
      const blob = await createRemixedImage(imageUrl, draftCaption);
      if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
        throw new Error("Image copy is not supported by this browser.");
      }
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      await saveDraft(false);
      setStatus("Remixed image copied. Original post unchanged.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Image could not be copied.");
    } finally {
      setWorking(false);
    }
  }

  async function downloadImage() {
    setWorking(true);
    setStatus("");
    try {
      const blob = await createRemixedImage(imageUrl, draftCaption);
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `crackd-${memeId}-draft.png`;
      link.click();
      URL.revokeObjectURL(objectUrl);
      await saveDraft(false);
      setStatus("PNG downloaded and draft saved. Original post unchanged.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Image could not be downloaded.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={openEditor}
        className="mt-5 rounded-lg border border-primary/40 px-5 py-2.5 text-sm font-semibold
                   tracking-[0.08em] text-primary transition-colors hover:bg-primary/10"
      >
        EDIT TEMPORARY CAPTION
      </button>

      {open && createPortal(
        <div
          className="fixed inset-0 z-[80] overflow-y-auto bg-black/85 p-4 backdrop-blur-sm"
          onMouseDown={requestClose}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby={`draft-title-${memeId}`}
            className="mx-auto my-4 w-full max-w-6xl border border-primary/40 bg-background shadow-2xl"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header className="flex items-start justify-between border-b border-primary/25 p-5">
              <div>
                <p className="text-xs tracking-[0.2em] text-primary">[ PRIVATE_DRAFT ]</p>
                <h2 id={`draft-title-${memeId}`} className="mt-2 text-2xl font-semibold">
                  TEMPORARY CAPTION EDITOR
                </h2>
              </div>
              <button type="button" onClick={requestClose} className="text-muted-foreground hover:text-foreground">
                CLOSE ×
              </button>
            </header>

            <div className="grid gap-6 p-5 md:grid-cols-[1.2fr_0.8fr]">
              <figure className="overflow-hidden border border-primary/25 bg-black">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imageUrl} alt="Draft preview" className="max-h-[58vh] w-full object-contain" />
                <figcaption className="border-t border-white/20 p-5 text-center text-lg font-bold text-white">
                  {draftCaption || "Your caption will appear here."}
                </figcaption>
              </figure>

              <div className="flex flex-col gap-4">
                <div className="border border-primary/20 bg-primary/5 p-4">
                  <p className="text-xs tracking-[0.16em] text-muted-foreground">
                    ORIGINAL CAPTION
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-foreground">
                    {originalCaption || "No original caption."}
                  </p>
                </div>
                <label htmlFor={`draft-caption-${memeId}`} className="text-xs tracking-[0.16em] text-primary">
                  MY DRAFT
                </label>
                <textarea
                  id={`draft-caption-${memeId}`}
                  value={draftCaption}
                  onChange={(event) => setDraftCaption(event.target.value)}
                  maxLength={500}
                  rows={7}
                  className="min-h-40 resize-y border border-primary/30 bg-background p-4 text-foreground outline-none focus:border-primary"
                />
                <p className="text-sm leading-relaxed text-muted-foreground">
                  This private draft stays linked to the original meme. Saving, copying, or downloading it will not change the published post.
                </p>
                <div className="flex items-center justify-between gap-3 text-xs tracking-[0.12em]">
                  <span className={isDirty ? "text-amber-400" : "text-emerald-400"}>
                    {isDirty ? "UNSAVED CHANGES" : hasSavedDraft ? "DRAFT SAVED" : "NO SAVED DRAFT"}
                  </span>
                  <button
                    type="button"
                    onClick={resetToOriginal}
                    disabled={working || draftCaption === originalCaption}
                    className="text-primary hover:underline disabled:opacity-40"
                  >
                    RESET TO ORIGINAL
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <button type="button" onClick={() => saveDraft()} disabled={working || !draftCaption.trim() || !needsSaving} className="rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-50">
                    {isDirty ? "SAVE CHANGES" : hasSavedDraft ? "SAVED" : "SAVE DRAFT"}
                  </button>
                  <button type="button" onClick={copyText} disabled={!draftCaption.trim()} className="rounded-lg border border-primary/35 px-4 py-3 font-semibold hover:bg-primary/10 disabled:opacity-50">
                    COPY TEXT
                  </button>
                  <button type="button" onClick={copyImage} disabled={working || !draftCaption.trim()} className="rounded-lg border border-primary/35 px-4 py-3 font-semibold hover:bg-primary/10 disabled:opacity-50">
                    COPY IMAGE
                  </button>
                  <button type="button" onClick={downloadImage} disabled={working || !draftCaption.trim()} className="rounded-lg border border-primary/35 px-4 py-3 font-semibold hover:bg-primary/10 disabled:opacity-50">
                    DOWNLOAD PNG
                  </button>
                  {hasSavedDraft ? (
                    <button
                      type="button"
                      onClick={deleteDraft}
                      disabled={working}
                      className="rounded-lg border border-red-500/40 px-4 py-3 font-semibold text-red-400 hover:bg-red-500/10 disabled:opacity-50 sm:col-span-2"
                    >
                      DELETE DRAFT
                    </button>
                  ) : null}
                </div>
                {status && <p className="text-sm text-primary">{status}</p>}
              </div>
            </div>
          </section>
        </div>,
        document.body
      )}
    </>
  );
}
