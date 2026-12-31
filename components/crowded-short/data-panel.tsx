'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, CircleSlash, Loader2, RefreshCw, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { FieldKey } from '@/lib/calc'
import { DEMO_CASES } from '@/lib/demo'
import { FIELD_META } from '@/lib/fields'
import { shortSource, type Conflict, type IncomingField } from '@/lib/form-state'
import { fmtDate } from '@/lib/format'
import { cn } from '@/lib/utils'

export type Mode = 'auto' | 'manual' | 'demo'

export interface StatusRow {
  id: string
  label: string
  state: 'ok' | 'failed' | 'not-fetched'
  source: string
  asOf: string | null
  message: string
}

export interface FetchState {
  status: 'idle' | 'loading' | 'done' | 'error'
  error?: string
  ticker?: string
  fetchedAt?: string
  rows: StatusRow[]
}

const AV_STORAGE_KEY = 'crowded-short.alphaVantageKey'

interface DataPanelProps {
  mode: Mode
  onModeChange: (m: Mode) => void
  fetchState: FetchState
  onFetch: (ticker: string, apiKey: string) => void
  conflicts: Conflict[]
  onResolve: (accept: Set<FieldKey>) => void
  demoId: string | null
  onDemo: (id: string) => void
}

const MODES: { id: Mode; label: string }[] = [
  { id: 'auto', label: 'Auto (US)' },
  { id: 'manual', label: 'Manual' },
  { id: 'demo', label: 'Demo' },
]

export function DataPanel(props: DataPanelProps) {
  const { mode, onModeChange } = props
  return (
    <section aria-labelledby="data-heading" className="flex flex-col gap-4 rounded-lg border bg-card p-4 md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="data-heading" className="text-base font-semibold">
          Data source
        </h2>
        <div role="radiogroup" aria-label="Input mode" className="flex rounded-md border bg-input/40 p-0.5">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={mode === m.id}
              onClick={() => onModeChange(m.id)}
              className={cn(
                'rounded px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary',
                mode === m.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      {mode === 'auto' ? <AutoMode {...props} /> : null}
      {mode === 'manual' ? (
        <p className="text-sm leading-relaxed text-muted-foreground">
          Enter every value yourself below. Use this for UK, European and other non-US stocks: there is no reliable free
          automated source for their short interest or borrow, so the tool will not guess. Set the currency to match your
          figures.
        </p>
      ) : null}
      {mode === 'demo' ? <DemoMode demoId={props.demoId} onDemo={props.onDemo} /> : null}
    </section>
  )
}

function AutoMode({ fetchState, onFetch, conflicts, onResolve }: DataPanelProps) {
  const [ticker, setTicker] = useState(fetchState.ticker ?? '')
  const [apiKey, setApiKey] = useState('')
  const [remember, setRemember] = useState(false)

  useEffect(() => {
    const saved = window.localStorage.getItem(AV_STORAGE_KEY)
    if (saved) {
      setApiKey(saved)
      setRemember(true)
    }
  }, [])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (remember && apiKey.trim()) window.localStorage.setItem(AV_STORAGE_KEY, apiKey.trim())
    else window.localStorage.removeItem(AV_STORAGE_KEY)
    onFetch(ticker, apiKey.trim())
  }

  const loading = fetchState.status === 'loading'
  const isRefresh = fetchState.ticker && fetchState.ticker === ticker.trim().toUpperCase()

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm leading-relaxed text-muted-foreground">
        Pulls US short interest and volume from FINRA and shares outstanding from SEC EDGAR, both free and keyless. Price,
        momentum and earnings date need your own free Alpha Vantage key. Borrow fee is always entered by you.
      </p>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="auto-ticker" className="text-sm font-medium">
            US ticker
          </label>
          <div className="flex gap-2">
            <input
              id="auto-ticker"
              value={ticker}
              onChange={(e) => setTicker(e.target.value.toUpperCase())}
              placeholder="e.g. AAPL"
              autoComplete="off"
              spellCheck={false}
              maxLength={10}
              className="h-10 min-w-0 flex-1 rounded-md border bg-input/40 px-3 font-mono text-sm uppercase outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
            />
            <Button type="submit" disabled={loading || !ticker.trim()} className="h-10">
              {loading ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : isRefresh ? (
                <RefreshCw className="size-4" aria-hidden="true" />
              ) : null}
              {isRefresh ? 'Refresh' : 'Fetch data'}
            </Button>
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="auto-key" className="text-sm font-medium">
            Alpha Vantage API key <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <input
            id="auto-key"
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            autoComplete="off"
            placeholder="Leave blank to enter price yourself"
            className="h-10 rounded-md border bg-input/40 px-3 font-mono text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
          />
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="size-4 accent-[var(--primary)]"
            />
            Remember the key in this browser only. It is sent with each lookup and never stored on the server.
          </label>
        </div>
      </form>

      {fetchState.status === 'error' && fetchState.error ? (
        <p role="alert" className="rounded-md border border-risk-high/40 bg-risk-high/10 p-3 text-sm text-foreground">
          {fetchState.error}
        </p>
      ) : null}

      {conflicts.length ? <ConflictReview conflicts={conflicts} onResolve={onResolve} /> : null}

      {fetchState.rows.length ? (
        <div aria-live="polite" className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold">Fetch status for {fetchState.ticker}</h3>
            {fetchState.fetchedAt ? (
              <span className="text-xs text-muted-foreground">
                {new Date(fetchState.fetchedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
              </span>
            ) : null}
          </div>
          <ul className="flex flex-col divide-y rounded-md border">
            {fetchState.rows.map((r) => (
              <li key={r.id} className="flex gap-3 p-3 text-sm">
                {r.state === 'ok' ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-risk-low" aria-label="Loaded" />
                ) : r.state === 'failed' ? (
                  <XCircle className="mt-0.5 size-4 shrink-0 text-risk-high" aria-label="Failed" />
                ) : (
                  <CircleSlash className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label="Not fetched" />
                )}
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-medium">
                    {r.label}
                    {r.asOf ? <span className="font-normal text-muted-foreground"> · as of {fmtDate(r.asOf)}</span> : null}
                  </span>
                  <span className="text-xs leading-relaxed text-muted-foreground">
                    {r.source ? `${shortSource(r.source)}: ` : ''}
                    {r.message}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

function ConflictReview({ conflicts, onResolve }: { conflicts: Conflict[]; onResolve: (a: Set<FieldKey>) => void }) {
  const [accept, setAccept] = useState<Set<FieldKey>>(new Set())
  const toggle = (k: FieldKey, use: boolean) =>
    setAccept((prev) => {
      const next = new Set(prev)
      if (use) next.add(k)
      else next.delete(k)
      return next
    })

  return (
    <div role="region" aria-label="Review changed values" className="flex flex-col gap-3 rounded-md border border-risk-mid/50 bg-risk-mid/10 p-3">
      <div className="flex gap-2">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-risk-mid" aria-hidden="true" />
        <p className="text-sm leading-relaxed">
          The fetch returned values that differ from ones you entered. Your values are kept until you choose otherwise.
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {conflicts.map((c) => (
          <li key={c.key} className="flex flex-col gap-1.5 rounded-md bg-card p-2.5">
            <span className="text-sm font-medium">{FIELD_META[c.key].label}</span>
            <div className="grid grid-cols-2 gap-2 text-sm" role="radiogroup" aria-label={FIELD_META[c.key].label}>
              <label className="flex items-start gap-2">
                <input type="radio" name={`c-${c.key}`} checked={!accept.has(c.key)} onChange={() => toggle(c.key, false)} className="mt-1 accent-[var(--primary)]" />
                <span className="flex flex-col">
                  <span className="text-xs text-muted-foreground">Keep yours</span>
                  <span className="font-mono">{c.current}</span>
                </span>
              </label>
              <label className="flex items-start gap-2">
                <input type="radio" name={`c-${c.key}`} checked={accept.has(c.key)} onChange={() => toggle(c.key, true)} className="mt-1 accent-[var(--primary)]" />
                <span className="flex flex-col">
                  <span className="text-xs text-muted-foreground">
                    Use {shortSource(c.incoming.source)}
                    {c.incoming.asOf ? ` (${fmtDate(c.incoming.asOf)})` : ''}
                  </span>
                  <span className="font-mono">{c.incoming.value}</span>
                </span>
              </label>
            </div>
          </li>
        ))}
      </ul>
      <Button type="button" variant="secondary" onClick={() => onResolve(accept)} className="self-start">
        Apply choices
      </Button>
    </div>
  )
}

function DemoMode({ demoId, onDemo }: { demoId: string | null; onDemo: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm leading-relaxed text-muted-foreground">
        Fictional companies with invented numbers, to show how the score and sizing behave. Nothing here is real market data.
      </p>
      <ul className="flex flex-col gap-2">
        {DEMO_CASES.map((d) => (
          <li key={d.id}>
            <button
              type="button"
              onClick={() => onDemo(d.id)}
              aria-pressed={demoId === d.id}
              className={cn(
                'flex w-full flex-col gap-0.5 rounded-md border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-primary',
                demoId === d.id ? 'border-primary bg-primary/10' : 'hover:bg-secondary',
              )}
            >
              <span className="text-sm font-medium">{d.label}</span>
              <span className="text-xs leading-relaxed text-muted-foreground">{d.summary}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function buildStatusRows(
  shortData: { fields?: Record<string, IncomingField>; sources?: { id: string; name: string; ok: boolean; asOf: string | null; message: string }[] } | null,
  market: { fields?: Record<string, IncomingField>; error?: string } | null,
  hadKey: boolean,
): StatusRow[] {
  const rows: StatusRow[] = []
  const add = (id: string, label: string, f: IncomingField | undefined, fallbackSource: string) => {
    if (f && f.value !== null) rows.push({ id, label, state: 'ok', source: f.source, asOf: f.asOf, message: f.note ?? 'Loaded.' })
    else rows.push({ id, label, state: 'failed', source: f?.source ?? fallbackSource, asOf: null, message: f?.error ?? 'Not returned.' })
  }
  if (shortData?.fields) {
    add('si', 'Shares short and average daily volume', shortData.fields.sharesShort, 'FINRA')
    add('so', 'Shares outstanding', shortData.fields.sharesOutstanding, 'SEC EDGAR')
  }
  if (hadKey) {
    if (market?.fields) {
      add('px', 'Price', market.fields.price, 'Alpha Vantage')
      add('mom', 'One-month momentum', market.fields.momentum, 'Alpha Vantage')
      add('earn', 'Next earnings date', market.fields.catalystDate, 'Alpha Vantage')
    } else {
      rows.push({ id: 'px', label: 'Price, momentum and earnings date', state: 'failed', source: 'Alpha Vantage', asOf: null, message: market?.error ?? 'Request failed.' })
    }
  } else {
    rows.push({
      id: 'px',
      label: 'Price, momentum and earnings date',
      state: 'not-fetched',
      source: '',
      asOf: null,
      message: 'No reliable keyless source. Enter them below, or add an Alpha Vantage key and refresh.',
    })
  }
  rows.push({
    id: 'borrow',
    label: 'Borrow fee and availability',
    state: 'not-fetched',
    source: '',
    asOf: null,
    message: 'No free source reachable from this server. Use your prime broker quote.',
  })
  return rows
}
