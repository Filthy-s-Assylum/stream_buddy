"use client"

import Link from "next/link"
import { useState } from "react"
import { ArrowLeft, Check, CircleAlert, ExternalLink, Globe2, RotateCcw, Save, ShieldCheck } from "lucide-react"

type SourceOption = { id: string; label: string; description: string; href: string; enabled: boolean }

const initialSources: SourceOption[] = [
  { id: "internet-archive", label: "Internet Archive metadata", description: "Catalog records for archived media. Verify rights and access conditions on each item.", href: "https://archive.org/developers/metadata.html", enabled: true },
  { id: "loc", label: "Library of Congress APIs", description: "Public catalog and digital-collection metadata. Rights vary by item; check the record.", href: "https://www.loc.gov/apis/", enabled: true },
  { id: "wikimedia", label: "Wikimedia Commons", description: "Media records with per-file license and attribution information.", href: "https://commons.wikimedia.org/wiki/Commons:API", enabled: true },
]

export default function WorkerSettingsPage() {
  const [sources, setSources] = useState(initialSources)
  const [saved, setSaved] = useState(false)
  const [crawlStatus, setCrawlStatus] = useState<string | null>(null)
  async function triggerCrawl() {
    setCrawlStatus("Starting…")
    try {
      const base = process.env.NEXT_PUBLIC_WORKER_URL || "http://localhost:8000"
      const res = await fetch(`${base}/ingest/crawl`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ domain: "example.com", max_pages: 25 }) })
      setCrawlStatus(res.ok ? "Crawl queued" : `Failed (${res.status})`)
    } catch (e) {
      setCrawlStatus("Error reaching worker")
    }
  }

  function toggleSource(id: string) {
    setSources((current) => current.map((source) => source.id === id ? { ...source, enabled: !source.enabled } : source))
    setSaved(false)
  }

  function resetSettings() {
    setSources(initialSources)
    setSaved(false)
  }

  return (
    <div className="min-h-screen bg-bg px-4 pb-16 pt-24 text-text sm:px-6">
      <div className="mx-auto max-w-4xl">
        <Link href="/workers" className="mb-6 inline-flex min-h-10 items-center gap-2 text-sm text-text-muted transition hover:text-text"><ArrowLeft size={16} aria-hidden="true" /> Worker control room</Link>
        <header className="border-b border-border pb-7">
          <p className="mb-3 flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-accent"><Globe2 size={14} aria-hidden="true" /> Configuration / metadata sources</p>
          <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">Source settings</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-text-muted sm:text-base">Choose the source categories you want the worker configuration to include. Rights and attribution remain visible with every record.</p>
        </header>

        <section aria-labelledby="permitted-sources" className="mt-8">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div><h2 id="permitted-sources" className="text-lg font-semibold">Permitted source categories</h2><p className="mt-1 text-sm text-text-muted">Select sources that publish or authorize their metadata.</p></div>
            <span className="font-mono text-xs text-text-muted">{sources.filter((source) => source.enabled).length} enabled</span>
          </div>
          <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {sources.map((source) => (
              <div key={source.id} className="flex items-center justify-between gap-5 px-4 py-4 sm:px-5">
                <div className="min-w-0"><h3 className="text-sm font-medium">{source.label}</h3><p className="mt-1 max-w-2xl text-sm leading-relaxed text-text-muted">{source.description}</p></div>
                <button type="button" role="switch" aria-checked={source.enabled} aria-label={`Enable ${source.label}`} onClick={() => toggleSource(source.id)} className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg ${source.enabled ? "border-accent bg-accent" : "border-border bg-surface-2"}`}>
                  <span className={`size-5 rounded-full bg-text shadow transition-transform ${source.enabled ? "translate-x-6" : "translate-x-1"}`} />
                </button>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="catalog-sources" className="mt-8 rounded-lg border border-border bg-surface">
          <div className="border-b border-border px-4 py-4 sm:px-5">
            <h2 id="catalog-sources" className="font-semibold">Public catalog sources</h2>
            <p className="mt-2 text-sm leading-relaxed text-text-muted">These are real metadata catalog references, not streaming providers. Review the rights and terms on each item before displaying or using its metadata.</p>
          </div>
          <ul className="divide-y divide-border">
            {sources.map((source) => (
              <li key={source.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="min-w-0"><h3 className="text-sm font-medium">{source.label}</h3><p className="mt-1 text-sm leading-relaxed text-text-muted">{source.description}</p></div>
                <a href={source.href} target="_blank" rel="noreferrer" className="inline-flex min-h-10 shrink-0 items-center gap-2 text-sm font-medium text-accent hover:underline">Documentation <ExternalLink size={14} aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span></a>
              </li>
            ))}
          </ul>
          <p className="border-t border-border px-4 py-3 text-xs leading-relaxed text-text-muted sm:px-5">This dashboard does not fetch media, resolve playback links, or stream content. Selecting a catalog only changes this page&apos;s local settings until a worker endpoint is connected.</p>
        </section>

        <div className="mt-6 flex items-start gap-3 rounded-md border border-border bg-surface px-4 py-3 text-sm leading-relaxed text-text-muted"><ShieldCheck size={17} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" /><p>Only administrators can access these controls. Disabling a source here affects this page’s settings state only; it will not alter a running worker until a worker configuration endpoint is connected.</p></div>

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button type="button" onClick={resetSettings} className="inline-flex min-h-11 items-center justify-center gap-2 self-start text-sm text-text-muted transition hover:text-text"><RotateCcw size={15} aria-hidden="true" /> Reset choices</button>
          <div className="flex items-center gap-3">
            {saved && <span role="status" className="inline-flex items-center gap-1.5 text-sm text-accent"><Check size={15} aria-hidden="true" /> Saved for this page session</span>}
            <button type="button" onClick={triggerCrawl} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-border px-4 text-sm font-semibold text-text transition hover:bg-surface-2">Trigger crawl</button>
            {crawlStatus && <span className="text-sm text-text-muted">{crawlStatus}</span>}
            <button type="button" onClick={() => setSaved(true)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-white transition hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"><Save size={16} aria-hidden="true" /> Apply choices</button>
          </div>
        </div>
        <p className="mt-3 flex items-center justify-end gap-1.5 text-xs text-text-muted"><CircleAlert size={13} aria-hidden="true" /> Settings are not persisted or sent to a worker yet.</p>
      </div>
    </div>
  )
}
