'use client'

import { useCallback, useMemo, useState } from 'react'
import { analyse, DEFAULT_WEIGHTS, type FieldKey, type Weights } from '@/lib/calc'
import { DEMO_CASES } from '@/lib/demo'
import { FIELD_GROUPS } from '@/lib/fields'
import {
  clearFetched,
  editField,
  emptyForm,
  formFromValues,
  isFieldKey,
  mergeAuto,
  resolveConflicts,
  valuesOf,
  type Conflict,
  type FormState,
  type IncomingField,
} from '@/lib/form-state'
import { buildStatusRows, DataPanel, type FetchState, type Mode } from './data-panel'
import { FieldInput } from './field-input'
import { BorrowCard, CatalystCard, SizingCard, StressCard } from './position-views'
import { FlagsList, ScoreBreakdown, ScoreCard } from './score-card'

const toNum = (s: string) => {
  const n = Number(s.replace(/,/g, ''))
  return s.trim() !== '' && Number.isFinite(n) ? n : null
}

function pickFields(raw: unknown): Partial<Record<FieldKey, IncomingField>> {
  const out: Partial<Record<FieldKey, IncomingField>> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [k, v] of Object.entries(raw as Record<string, IncomingField>)) if (isFieldKey(k)) out[k] = v
  return out
}

async function getJson(input: string, init?: RequestInit) {
  const res = await fetch(input, init)
  const body = await res.json().catch(() => null)
  return { ok: res.ok, status: res.status, body }
}

export function CrowdedShortApp() {
  const [mode, setMode] = useState<Mode>('auto')
  const [form, setForm] = useState<FormState>(emptyForm)
  const [weights, setWeights] = useState<Weights>(DEFAULT_WEIGHTS)
  const [fetchState, setFetchState] = useState<FetchState>({ status: 'idle', rows: [] })
  const [conflicts, setConflicts] = useState<Conflict[]>([])
  const [demoId, setDemoId] = useState<string | null>(null)

  const values = useMemo(() => valuesOf(form), [form])
  const analysis = useMemo(() => analyse(values, weights), [values, weights])

  const onChange = useCallback((key: FieldKey, value: string) => setForm((f) => editField(f, key, value)), [])

  const loadDemo = (id: string) => {
    const d = DEMO_CASES.find((c) => c.id === id)
    if (!d) return
    setDemoId(id)
    setConflicts([])
    setForm(formFromValues(d.build(new Date()), 'demo'))
  }

  const changeMode = (m: Mode) => {
    if (m === mode) return
    if (mode === 'demo') {
      setForm(emptyForm())
      setDemoId(null)
    }
    setMode(m)
    if (m === 'demo') loadDemo(demoId ?? DEMO_CASES[0].id)
  }

  const runFetch = async (rawTicker: string, apiKey: string) => {
    const ticker = rawTicker.trim().toUpperCase()
    if (!ticker) return
    const isRefresh = fetchState.ticker === ticker
    setFetchState((s) => ({ ...s, status: 'loading', error: undefined }))

    const [shortRes, marketRes] = await Promise.allSettled([
      getJson(`/api/short-data?ticker=${encodeURIComponent(ticker)}`),
      apiKey
        ? getJson('/api/market-data', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ticker, apiKey }),
          })
        : Promise.resolve(null),
    ])

    const shortBody = shortRes.status === 'fulfilled' ? shortRes.value.body : null
    if (shortRes.status === 'fulfilled' && shortRes.value.status === 400) {
      setFetchState({ status: 'error', error: shortBody?.error ?? 'Invalid ticker.', rows: [] })
      return
    }
    const market = marketRes.status === 'fulfilled' ? marketRes.value : null
    const marketBody = market
      ? market.ok
        ? market.body
        : { error: market.body?.error ?? `Request failed (HTTP ${market.status})` }
      : apiKey
        ? { error: 'Network error contacting the price source.' }
        : null

    const incoming = { ...pickFields(shortBody?.fields), ...pickFields(marketBody?.fields) }
    const anyLoaded = Object.values(incoming).some((f) => f && f.value !== null)

    let rows = buildStatusRows(shortBody, marketBody, Boolean(apiKey))
    if (!shortBody) {
      rows = [
        { id: 'net', label: 'Short interest and shares outstanding', state: 'failed', source: '', asOf: null, message: 'Could not reach the server. Check your connection and try again.' },
        ...rows,
      ]
    }

    setForm((prev) => {
      const base = isRefresh ? prev : clearFetched(prev)
      const withTicker = base.ticker.value === ticker ? base : editField(base, 'ticker', ticker)
      const { next, conflicts: found } = mergeAuto(withTicker, incoming)
      setConflicts(found)
      return next
    })

    setFetchState({
      status: 'done',
      ticker,
      fetchedAt: new Date().toISOString(),
      rows,
      error: anyLoaded ? undefined : `Nothing could be loaded for ${ticker}. Check the ticker is a US-listed stock, or switch to Manual.`,
    })
    if (!anyLoaded) setFetchState((s) => ({ ...s, status: 'error' }))
  }

  const currency = values.currency || 'USD'
  const renderField = (key: FieldKey, idPrefix = 'field') => (
    <FieldInput
      key={`${idPrefix}-${key}`}
      fieldKey={key}
      state={form[key]}
      error={analysis.errors[key]}
      currency={currency}
      lossMode={values.maxLossMode}
      onChange={onChange}
      idPrefix={idPrefix}
    />
  )

  const errorCount = Object.keys(analysis.errors).length

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]">
      <div className="flex flex-col gap-6">
        <DataPanel
          mode={mode}
          onModeChange={changeMode}
          fetchState={fetchState}
          onFetch={runFetch}
          conflicts={conflicts}
          onResolve={(accept) => {
            setForm((f) => resolveConflicts(f, conflicts, accept))
            setConflicts([])
          }}
          demoId={demoId}
          onDemo={loadDemo}
        />
        <form aria-label="Inputs" onSubmit={(e) => e.preventDefault()} className="flex flex-col gap-6">
          {FIELD_GROUPS.map((g) => (
            <fieldset key={g.id} className="flex flex-col gap-4 rounded-lg border bg-card p-4 md:p-5">
              <legend className="sr-only">{g.title}</legend>
              <div className="flex flex-col gap-1">
                <h2 aria-hidden="true" className="text-base font-semibold">
                  {g.title}
                </h2>
                {g.description ? <p className="text-xs leading-relaxed text-muted-foreground">{g.description}</p> : null}
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">{g.fields.map((k) => renderField(k))}</div>
            </fieldset>
          ))}
        </form>
      </div>

      <div className="flex min-w-0 flex-col gap-6" aria-live="polite">
        {!analysis.valid ? (
          <section role="alert" className="flex flex-col gap-2 rounded-lg border border-risk-high/50 bg-risk-high/10 p-5">
            <h2 className="font-semibold">
              {errorCount === 1 ? 'One input needs fixing' : `${errorCount} inputs need fixing`} before anything is calculated
            </h2>
            <p className="text-sm text-muted-foreground">Results are hidden so nothing is calculated from invalid data.</p>
          </section>
        ) : (
          <>
            <ScoreCard analysis={analysis} renderField={(k) => renderField(k, 'missing')} />
            <FlagsList analysis={analysis} />
            <SizingCard analysis={analysis} currency={currency} />
            <StressCard analysis={analysis} currency={currency} stressMove={toNum(values.stressMove)} />
            <div className="grid gap-6 xl:grid-cols-2">
              <BorrowCard
                analysis={analysis}
                currency={currency}
                holdingDays={values.holdingDays}
                targetDownside={toNum(values.targetDownside)}
              />
              <CatalystCard analysis={analysis} catalystDate={values.catalystDate} />
            </div>
            <ScoreBreakdown analysis={analysis} weights={weights} onWeightsChange={setWeights} />
          </>
        )}
      </div>
    </div>
  )
}
