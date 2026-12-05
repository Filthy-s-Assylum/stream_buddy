import Link from "next/link"
import { Activity, ArrowUpRight, Bot, Clock3, Database, FileSearch, Radio, Settings2, ShieldCheck, Sparkles, Workflow } from "lucide-react"

const jobs = [
  { icon: FileSearch, title: "Metadata ingestion", detail: "Reads only permitted public pages and records attribution", state: "Defined" },
  { icon: Radio, title: "Source verification", detail: "Checks configured HTTP(S) and HLS source availability", state: "Defined" },
  { icon: Sparkles, title: "AI enrichment", detail: "Embeddings, summaries, tags, and mood labels", state: "Optional" },
]

export default function WorkersPage() {
  return (
    <div className="min-h-screen bg-bg px-4 pb-16 pt-24 text-text sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-col gap-6 border-b border-border pb-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-3 flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-accent">
              <Workflow size={14} aria-hidden="true" /> Operations / workers
            </p>
            <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">Worker control room</h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-text-muted sm:text-base">
              A clear view of ingestion, source checks, and metadata enrichment.
            </p>
          </div>
          <Link href="/workers/settings" className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-md border border-border bg-surface px-4 text-sm font-medium transition hover:border-accent/60 hover:bg-surface-2 sm:self-auto">
            <Settings2 size={17} aria-hidden="true" /> Source settings <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </header>

        <section aria-labelledby="worker-status" className="mt-8">
          <div className="mb-4 flex items-center gap-2">
            <Activity size={17} className="text-accent" aria-hidden="true" />
            <h2 id="worker-status" className="text-lg font-semibold">Service status</h2>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <article className="rounded-lg border border-border bg-surface p-5 md:col-span-2">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="rounded-md border border-border bg-surface-2 p-2.5 text-accent"><Bot size={21} aria-hidden="true" /></div>
                  <div>
                    <h3 className="font-semibold">FlameTV ingestion worker</h3>
                    <p className="mt-1 text-sm text-text-muted">FastAPI · metadata and AI jobs</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 text-xs font-medium text-amber-200">
                  <span className="size-1.5 rounded-full bg-amber-300" aria-hidden="true" /> Endpoint not configured
                </span>
              </div>
              <p className="mt-5 max-w-2xl text-sm leading-relaxed text-text-muted">
                The worker API is not connected to this dashboard yet. Live health, job activity, and database status will appear here once a worker endpoint is configured.
              </p>
              <div className="mt-5 flex items-center gap-2 border-t border-border pt-4 text-xs text-text-muted">
                <Clock3 size={14} aria-hidden="true" /> No live heartbeat received
              </div>
            </article>
            <article className="rounded-lg border border-border bg-surface p-5">
              <div className="flex items-center gap-2 text-text-muted"><Database size={16} aria-hidden="true" /><span className="text-xs font-medium uppercase tracking-wider">Data handling</span></div>
              <p className="mt-4 text-lg font-semibold">Metadata only</p>
              <p className="mt-2 text-sm leading-relaxed text-text-muted">Source links, license labels, and attribution are tracked. Media files are not stored by this worker.</p>
              <div className="mt-4 flex items-center gap-2 text-xs text-accent"><ShieldCheck size={14} aria-hidden="true" /> Respect source terms</div>
            </article>
          </div>
        </section>

        <section aria-labelledby="job-types" className="mt-10">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-text-muted">Worker capabilities</p>
              <h2 id="job-types" className="mt-1 text-lg font-semibold">Available job types</h2>
            </div>
            <span className="text-xs text-text-muted">Live queue data unavailable</span>
          </div>
          <div className="grid gap-3 lg:grid-cols-3">
            {jobs.map(({ icon: Icon, title, detail, state }) => (
              <article key={title} className="flex min-h-36 flex-col justify-between rounded-lg border border-border bg-surface p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="rounded-md bg-surface-2 p-2 text-accent"><Icon size={18} aria-hidden="true" /></span>
                  <span className="rounded border border-border px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-text-muted">{state}</span>
                </div>
                <div className="mt-5">
                  <h3 className="font-medium">{title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-text-muted">{detail}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <aside className="mt-8 flex flex-col gap-4 rounded-lg border border-border bg-surface px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 text-accent"><Settings2 size={17} aria-hidden="true" /></div>
            <div><h2 className="text-sm font-semibold">Tune metadata sources</h2><p className="mt-1 text-sm text-text-muted">Choose permitted source categories and review how records are rendered.</p></div>
          </div>
          <Link href="/workers/settings" className="inline-flex min-h-10 shrink-0 items-center gap-2 text-sm font-medium text-accent hover:underline">Open settings <ArrowUpRight size={15} aria-hidden="true" /></Link>
        </aside>
      </div>
    </div>
  )
}
