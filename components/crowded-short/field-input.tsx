'use client'

import type { FieldKey } from '@/lib/calc'
import { FIELD_META, unitFor } from '@/lib/fields'
import { shortSource, type FieldState } from '@/lib/form-state'
import { fmtDate } from '@/lib/format'
import { cn } from '@/lib/utils'

const controlClass =
  'h-10 w-full min-w-0 rounded-md border bg-input/40 px-3 font-mono text-sm tabular-nums text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 aria-invalid:border-risk-high aria-invalid:ring-risk-high/20'

export function OriginBadge({ state }: { state: FieldState }) {
  if (state.origin === 'empty') return null
  if (state.origin === 'auto') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-sm bg-primary/15 px-1.5 py-0.5 text-[11px] font-medium leading-none text-primary"
        title={state.note ?? state.source}
      >
        Auto · {shortSource(state.source)}
        {state.asOf ? ` · ${fmtDate(state.asOf)}` : ''}
      </span>
    )
  }
  if (state.origin === 'edited') {
    return (
      <span
        className="inline-flex items-center rounded-sm bg-risk-mid/15 px-1.5 py-0.5 text-[11px] font-medium leading-none text-risk-mid"
        title={`Fetched value was ${state.autoValue ?? '—'} (${shortSource(state.source)})`}
      >
        Edited
      </span>
    )
  }
  if (state.origin === 'demo') {
    return (
      <span className="inline-flex items-center rounded-sm bg-secondary px-1.5 py-0.5 text-[11px] font-medium leading-none text-muted-foreground">
        Demo · fictional
      </span>
    )
  }
  return (
    <span className="inline-flex items-center rounded-sm bg-secondary px-1.5 py-0.5 text-[11px] font-medium leading-none text-secondary-foreground">
      Manual
    </span>
  )
}

interface FieldInputProps {
  fieldKey: FieldKey
  state: FieldState
  error?: string
  currency: string
  lossMode: string
  onChange: (key: FieldKey, value: string) => void
  idPrefix?: string
}

export function FieldInput({ fieldKey, state, error, currency, lossMode, onChange, idPrefix = 'field' }: FieldInputProps) {
  const meta = FIELD_META[fieldKey]
  const id = `${idPrefix}-${fieldKey}`
  const unit = unitFor(fieldKey, currency, lossMode)
  const describedBy = [error ? `${id}-error` : null, meta.help || state.note ? `${id}-help` : null].filter(Boolean).join(' ')

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <label htmlFor={id} className="text-sm font-medium text-foreground">
          {meta.label}
          {unit ? <span className="ml-1 font-normal text-muted-foreground">({unit})</span> : null}
        </label>
        <OriginBadge state={state} />
      </div>
      {meta.kind === 'select' ? (
        <select
          id={id}
          value={state.value}
          onChange={(e) => onChange(fieldKey, e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={cn(controlClass, 'font-sans')}
        >
          {meta.options?.map((o) => (
            <option key={o.value} value={o.value} className="bg-card text-foreground">
              {o.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          id={id}
          type={meta.kind === 'date' ? 'date' : 'text'}
          inputMode={meta.kind === 'number' ? 'decimal' : undefined}
          autoComplete="off"
          spellCheck={false}
          value={state.value}
          placeholder={meta.placeholder}
          onChange={(e) => onChange(fieldKey, e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={cn(controlClass, meta.kind === 'text' && 'font-sans', meta.kind === 'date' && '[color-scheme:dark]')}
        />
      )}
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-risk-high">
          {error}
        </p>
      ) : null}
      {!error && (state.note || meta.help) ? (
        <p id={`${id}-help`} className="text-xs leading-relaxed text-muted-foreground">
          {state.origin === 'auto' || state.origin === 'edited' ? state.note ?? meta.help : meta.help}
        </p>
      ) : null}
    </div>
  )
}
