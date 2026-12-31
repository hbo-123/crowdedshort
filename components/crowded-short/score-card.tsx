'use client'

import { AlertTriangle, OctagonAlert } from 'lucide-react'
import { Slider } from '@/components/ui/slider'
import {
  COMPONENT_IDS,
  COMPONENT_META,
  DEFAULT_WEIGHTS,
  overallBand,
  type Analysis,
  type ComponentId,
  type FieldKey,
  type Tone,
  type Weights,
} from '@/lib/calc'
import { FIELD_META } from '@/lib/fields'
import { fmtNum } from '@/lib/format'
import { cn } from '@/lib/utils'

export const toneText: Record<Tone, string> = {
  red: 'text-risk-high',
  amber: 'text-risk-mid',
  green: 'text-risk-low',
}
export const toneBg: Record<Tone, string> = {
  red: 'bg-risk-high',
  amber: 'bg-risk-mid',
  green: 'bg-risk-low',
}

function BandChip({ score }: { score: number }) {
  const b = overallBand(score)
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm font-semibold', toneText[b.tone])}>
      <span className={cn('size-2 rounded-full', toneBg[b.tone])} aria-hidden="true" />
      {b.label}
    </span>
  )
}

interface ScoreCardProps {
  analysis: Analysis
  renderField: (key: FieldKey) => React.ReactNode
}

export function ScoreCard({ analysis, renderField }: ScoreCardProps) {
  const { score } = analysis
  const exact = score.exact
  const lo = score.min
  const hi = score.max

  return (
    <section aria-labelledby="score-heading" className="flex flex-col gap-5 rounded-lg border bg-card p-5 md:p-6">
      <div className="flex flex-col gap-1">
        <h2 id="score-heading" className="text-sm font-medium uppercase tracking-wider text-muted-foreground">
          Squeeze and crowding risk
        </h2>
        {exact !== null ? (
          <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
            <p className="font-mono text-6xl font-semibold leading-none tabular-nums md:text-7xl">
              {Math.round(exact)}
              <span className="text-2xl text-muted-foreground">/100</span>
            </p>
            <BandChip score={exact} />
          </div>
        ) : lo !== null && hi !== null ? (
          <div className="flex flex-col gap-2">
            <p className="font-mono text-5xl font-semibold leading-none tabular-nums md:text-6xl">
              {Math.round(lo)}–{Math.round(hi)}
              <span className="text-2xl text-muted-foreground">/100</span>
            </p>
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              Somewhere between <BandChip score={lo} /> and <BandChip score={hi} />
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Set at least one component weight above zero to calculate a score.</p>
        )}
      </div>

      <ScoreBar analysis={analysis} />

      <div className="flex items-center gap-3 text-sm">
        <span className="text-muted-foreground">Data completeness</span>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
          <div className="h-full rounded-full bg-primary" style={{ width: `${score.completeness}%` }} />
        </div>
        <span className="font-mono tabular-nums">{fmtNum(score.completeness)}%</span>
      </div>

      {score.missing.length ? (
        <div className="flex flex-col gap-3 rounded-md border border-dashed p-4">
          <p className="text-sm leading-relaxed">
            <span className="font-medium">Shown as a range because {score.missing.length === 1 ? 'one input is' : 'these inputs are'} missing.</span>{' '}
            <span className="text-muted-foreground">Fill {score.missing.length === 1 ? 'it' : 'them'} in to get a single score.</span>
          </p>
          <div className="grid gap-4 sm:grid-cols-2">{score.missing.map((k) => <div key={k}>{renderField(k)}</div>)}</div>
        </div>
      ) : null}

      {analysis.drivers.length ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Main drivers</h3>
          <ul className="flex flex-col gap-2 text-sm leading-relaxed">
            {analysis.drivers.map((d) => (
              <li key={d} className="flex gap-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                {d}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}

function ScoreBar({ analysis }: { analysis: Analysis }) {
  const { min, max, exact } = analysis.score
  if (min === null || max === null) return null
  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative h-3 overflow-hidden rounded-full" aria-hidden="true">
        <div className="absolute inset-0 flex">
          <div className="h-full bg-risk-low/70" style={{ width: '30%' }} />
          <div className="h-full bg-risk-mid/50" style={{ width: '20%' }} />
          <div className="h-full bg-risk-mid/80" style={{ width: '20%' }} />
          <div className="h-full bg-risk-high/70" style={{ width: '15%' }} />
          <div className="h-full bg-risk-high" style={{ width: '15%' }} />
        </div>
        {exact === null ? (
          <div
            className="absolute inset-y-0 rounded-full border-2 border-foreground bg-foreground/20"
            style={{ left: `${min}%`, width: `${Math.max(max - min, 1)}%` }}
          />
        ) : (
          <div className="absolute inset-y-0 w-1 -translate-x-1/2 rounded-full bg-foreground" style={{ left: `${exact}%` }} />
        )}
      </div>
      <div className="flex justify-between font-mono text-[11px] text-muted-foreground">
        <span>0 Low</span>
        <span>30</span>
        <span>50</span>
        <span>70</span>
        <span>85</span>
        <span>100</span>
      </div>
    </div>
  )
}

export function FlagsList({ analysis }: { analysis: Analysis }) {
  if (!analysis.flags.length && !analysis.warnings.length) return null
  return (
    <section aria-labelledby="flags-heading" className="flex flex-col gap-3">
      <h2 id="flags-heading" className="text-base font-semibold">
        Warnings
      </h2>
      <ul className="grid gap-2 sm:grid-cols-2">
        {analysis.flags.map((f) => (
          <li
            key={f.id}
            className={cn(
              'flex gap-3 rounded-md border p-3',
              f.tone === 'red' ? 'border-risk-high/50 bg-risk-high/10' : 'border-risk-mid/40 bg-risk-mid/10',
            )}
          >
            {f.tone === 'red' ? (
              <OctagonAlert className="mt-0.5 size-4 shrink-0 text-risk-high" aria-hidden="true" />
            ) : (
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-risk-mid" aria-hidden="true" />
            )}
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold">{f.title}</span>
              <span className="text-xs leading-relaxed text-muted-foreground">{f.detail}</span>
            </div>
          </li>
        ))}
        {analysis.warnings.map((w) => (
          <li key={w} className="flex gap-3 rounded-md border border-risk-mid/40 bg-risk-mid/10 p-3 text-xs leading-relaxed">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-risk-mid" aria-hidden="true" />
            {w}
          </li>
        ))}
      </ul>
    </section>
  )
}

interface BreakdownProps {
  analysis: Analysis
  weights: Weights
  onWeightsChange: (w: Weights) => void
}

export function ScoreBreakdown({ analysis, weights, onWeightsChange }: BreakdownProps) {
  const isDefault = COMPONENT_IDS.every((id) => weights[id] === DEFAULT_WEIGHTS[id])
  const byId = Object.fromEntries(analysis.score.components.map((c) => [c.id, c])) as Record<ComponentId, (typeof analysis.score.components)[number]>
  const totalWeight = COMPONENT_IDS.reduce((s, id) => s + weights[id], 0)

  return (
    <section aria-labelledby="breakdown-heading" className="flex flex-col gap-4 rounded-lg border bg-card p-5 md:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="breakdown-heading" className="text-base font-semibold">
          Score breakdown
        </h2>
        <button
          type="button"
          disabled={isDefault}
          onClick={() => onWeightsChange(DEFAULT_WEIGHTS)}
          className="text-sm text-primary underline-offset-4 hover:underline disabled:text-muted-foreground disabled:no-underline"
        >
          Reset weights
        </button>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        Each component is scored against fixed bands, then weighted. Weights are rescaled so the total is always out of 100.
      </p>
      <ul className="flex flex-col divide-y">
        {COMPONENT_IDS.map((id) => {
          const c = byId[id]
          const meta = COMPONENT_META[id]
          const share = totalWeight > 0 ? (weights[id] / totalWeight) * 100 : 0
          return (
            <li key={id} className="flex flex-col gap-2.5 py-4 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="text-sm font-medium">{meta.name}</span>
                <span className="font-mono text-sm tabular-nums">
                  {c.points !== null ? (
                    <>
                      {c.points}
                      <span className="text-muted-foreground">/{meta.max} pts</span>
                      <span className="ml-3 text-muted-foreground">→ {fmtNum(c.contribution, 1)}</span>
                    </>
                  ) : (
                    <span className="text-risk-mid">missing</span>
                  )}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: c.points !== null ? `${(c.points / meta.max) * 100}%` : '0%' }}
                />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {c.points !== null
                  ? `${c.inputText} · band ${c.bandLabel}`
                  : `Needs: ${c.missing.map((k) => FIELD_META[k].label).join(', ')}`}
              </p>
              <div className="flex items-center gap-3">
                <label htmlFor={`w-${id}`} className="w-14 shrink-0 text-xs text-muted-foreground">
                  Weight
                </label>
                <Slider
                  id={`w-${id}`}
                  min={0}
                  max={50}
                  step={1}
                  value={[weights[id]]}
                  onValueChange={(v) => onWeightsChange({ ...weights, [id]: (Array.isArray(v) ? v[0] : v) ?? 0 })}
                  aria-label={`${meta.name} weight`}
                  className="flex-1"
                />
                <span className="w-24 shrink-0 text-right font-mono text-xs tabular-nums text-muted-foreground">
                  {weights[id]} ({fmtNum(share, 0)}%)
                </span>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
