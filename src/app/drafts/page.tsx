"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { fetchCaptionDraftsAction } from "@/app/actions/captions/caption-drafts";

type Draft = {
  draftId: number;
  captionId: string;
  name: string;
  content: string;
  updatedAt: string;
  originalContent: string;
  imageUrl: string;
};

function savedLabel(value: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "Saved just now";
  if (seconds < 3600) return `Saved ${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `Saved ${Math.floor(seconds / 3600)}h ago`;
  return `Saved ${Math.floor(seconds / 86400)}d ago`;
}

export default function DraftsPage() {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [authRequired, setAuthRequired] = useState(false);

  useEffect(() => {
    fetchCaptionDraftsAction()
      .then((result) => {
        setAuthRequired(result.authRequired);
        setDrafts(result.drafts as Draft[]);
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : "Please sign in to view drafts."))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return drafts;
    return drafts.filter((draft) =>
      `${draft.content} ${draft.originalContent}`.toLowerCase().includes(term)
    );
  }, [drafts, query]);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.22em] text-primary">Private workspace</p>
          <h1 className="text-4xl font-black tracking-tight">Your Drafts <span className="text-primary">{drafts.length}</span></h1>
          <p className="mt-2 text-muted-foreground">Temporary captions saved with their original memes.</p>
        </div>
        <label className="flex min-w-72 items-center gap-2 border bg-background px-3 py-2">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search drafts"
            className="w-full bg-transparent text-sm outline-none"
          />
        </label>
      </div>

      {loading && <p className="py-16 text-center text-muted-foreground">Loading drafts…</p>}
      {(error || authRequired) && (
        <div className="border p-8 text-center">
          <p className="mb-4">{error || "Sign in to view your private drafts."}</p>
          <Link href="/login" className="font-bold text-primary underline">Sign in</Link>
        </div>
      )}
      {!loading && !error && !authRequired && filtered.length === 0 && (
        <div className="border p-12 text-center text-muted-foreground">
          {drafts.length ? "No drafts match that search." : "No saved drafts yet. Edit a meme caption to start one."}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {filtered.map((draft) => (
          <Link
            key={draft.draftId}
            href={`/top-100/all-time?caption=${draft.captionId}`}
            className="group grid overflow-hidden border bg-card sm:grid-cols-[180px_1fr]"
          >
            <div className="relative min-h-48 bg-black">
              <Image src={draft.imageUrl} alt="Meme draft" fill className="object-contain" unoptimized />
            </div>
            <div className="flex min-w-0 flex-col p-5">
              <p className="text-xs font-bold uppercase tracking-widest text-primary">{draft.name}</p>
              <p className="mt-2 line-clamp-3 font-semibold">{draft.content}</p>
              <p className="mt-5 text-xs font-bold uppercase tracking-widest text-muted-foreground">Original Caption</p>
              <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{draft.originalContent}</p>
              <p className="mt-auto pt-5 text-xs text-muted-foreground">{savedLabel(draft.updatedAt)}</p>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
