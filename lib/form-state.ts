import { EMPTY_VALUES, type FieldKey, type Values } from '@/lib/calc'

export type Origin = 'empty' | 'auto' | 'manual' | 'edited' | 'demo'

export interface FieldState {
  value: string
  origin: Origin
  source?: string
  asOf?: string | null
  note?: string
  /** The last automatically fetched value, kept when the user edits it. */
  autoValue?: string
}

export type FormState = Record<FieldKey, FieldState>

export interface IncomingField {
  value: string | null
  source: string
  asOf: string | null
  error?: string
  note?: string
}

export interface Conflict {
  key: FieldKey
  current: string
  incoming: IncomingField
}

const KEYS = Object.keys(EMPTY_VALUES) as FieldKey[]

export function isFieldKey(k: string): k is FieldKey {
  return (KEYS as string[]).includes(k)
}

export function emptyForm(): FormState {
  return Object.fromEntries(KEYS.map((k) => [k, { value: EMPTY_VALUES[k], origin: 'empty' }])) as FormState
}

export function formFromValues(values: Values, origin: Origin): FormState {
  return Object.fromEntries(
    KEYS.map((k) => [k, { value: values[k], origin: values[k] === EMPTY_VALUES[k] ? 'empty' : origin }]),
  ) as FormState
}

export function valuesOf(form: FormState): Values {
  return Object.fromEntries(KEYS.map((k) => [k, form[k].value])) as Values
}

export function editField(form: FormState, key: FieldKey, value: string): FormState {
  const cur = form[key]
  let next: FieldState
  if (cur.origin === 'auto' || cur.origin === 'edited') {
    const autoValue = cur.autoValue ?? cur.value
    next =
      value === autoValue
        ? { ...cur, value, origin: 'auto', autoValue: undefined }
        : { ...cur, value, origin: 'edited', autoValue }
  } else {
    next = { value, origin: value.trim() === '' ? 'empty' : 'manual' }
  }
  return { ...form, [key]: next }
}

/** Clears values that came from a previous ticker or demo, keeping manual entries. */
export function clearFetched(form: FormState): FormState {
  const next = { ...form }
  for (const k of KEYS) {
    const o = form[k].origin
    if (o === 'auto' || o === 'edited' || o === 'demo') next[k] = { value: EMPTY_VALUES[k], origin: 'empty' }
  }
  return next
}

export function mergeAuto(
  form: FormState,
  incoming: Partial<Record<FieldKey, IncomingField>>,
): { next: FormState; conflicts: Conflict[] } {
  const next = { ...form }
  const conflicts: Conflict[] = []
  for (const [k, inc] of Object.entries(incoming) as [FieldKey, IncomingField][]) {
    if (!inc || inc.value === null || inc.value === undefined) continue
    const cur = form[k]
    const userOwned = (cur.origin === 'edited' || cur.origin === 'manual') && cur.value.trim() !== ''
    if (userOwned && cur.value !== inc.value) {
      conflicts.push({ key: k, current: cur.value, incoming: inc })
      if (cur.origin === 'edited') next[k] = { ...cur, autoValue: inc.value, source: inc.source, asOf: inc.asOf, note: inc.note }
      continue
    }
    next[k] = { value: inc.value, origin: 'auto', source: inc.source, asOf: inc.asOf, note: inc.note }
  }
  return { next, conflicts }
}

export function resolveConflicts(form: FormState, conflicts: Conflict[], accept: Set<FieldKey>): FormState {
  const next = { ...form }
  for (const c of conflicts) {
    if (!accept.has(c.key)) continue
    next[c.key] = {
      value: c.incoming.value ?? '',
      origin: 'auto',
      source: c.incoming.source,
      asOf: c.incoming.asOf,
      note: c.incoming.note,
    }
  }
  return next
}

export function shortSource(source?: string) {
  if (!source) return ''
  if (source.startsWith('FINRA')) return 'FINRA'
  if (source.startsWith('SEC')) return 'SEC EDGAR'
  if (source.startsWith('Alpha Vantage')) return 'Alpha Vantage'
  return source
}
