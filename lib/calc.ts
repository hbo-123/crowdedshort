// Pure calculation, validation and scoring engine. No imports, so it can be
// unit-tested directly with Node's built-in TypeScript type stripping.

export type FieldKey =
  | 'company'
  | 'ticker'
  | 'currency'
  | 'price'
  | 'priceDate'
  | 'priceSource'
  | 'sharesShort'
  | 'siDate'
  | 'shortPctDirect'
  | 'shortPctBasis'
  | 'sharesOutstanding'
  | 'sharesOutstandingDate'
  | 'freeFloat'
  | 'adv'
  | 'borrowFee'
  | 'borrowDate'
  | 'utilisation'
  | 'borrowLocated'
  | 'momentum'
  | 'catalystType'
  | 'catalystDate'
  | 'catalystBinary'
  | 'positionShares'
  | 'nav'
  | 'maxLossMode'
  | 'maxLoss'
  | 'stressMove'
  | 'maxExitDays'
  | 'participation'
  | 'holdingDays'
  | 'txCosts'
  | 'targetDownside'

export type Values = Record<FieldKey, string>

export const EMPTY_VALUES: Values = {
  company: '',
  ticker: '',
  currency: 'USD',
  price: '',
  priceDate: '',
  priceSource: '',
  sharesShort: '',
  siDate: '',
  shortPctDirect: '',
  shortPctBasis: 'outstanding',
  sharesOutstanding: '',
  sharesOutstandingDate: '',
  freeFloat: '',
  adv: '',
  borrowFee: '',
  borrowDate: '',
  utilisation: '',
  borrowLocated: '',
  momentum: '',
  catalystType: '',
  catalystDate: '',
  catalystBinary: '',
  positionShares: '',
  nav: '',
  maxLossMode: 'currency',
  maxLoss: '',
  stressMove: '',
  maxExitDays: '',
  participation: '',
  holdingDays: '',
  txCosts: '',
  targetDownside: '',
}

type Rule = { min?: number; max?: number; gt?: number }

export const NUMERIC_RULES: Partial<Record<FieldKey, Rule>> = {
  price: { gt: 0 },
  sharesShort: { min: 0 },
  shortPctDirect: { min: 0, max: 500 },
  sharesOutstanding: { gt: 0 },
  freeFloat: { gt: 0 },
  adv: { gt: 0 },
  borrowFee: { min: 0, max: 1000 },
  utilisation: { min: 0, max: 100 },
  momentum: { gt: -100, max: 10000 },
  positionShares: { gt: 0 },
  nav: { gt: 0 },
  maxLoss: { gt: 0 },
  stressMove: { gt: 0, max: 1000 },
  maxExitDays: { gt: 0, max: 3650 },
  participation: { gt: 0, max: 100 },
  holdingDays: { min: 0, max: 3650 },
  txCosts: { min: 0, max: 100 },
  targetDownside: { gt: 0, max: 100 },
}

export const DATE_FIELDS: FieldKey[] = ['priceDate', 'siDate', 'sharesOutstandingDate', 'borrowDate', 'catalystDate']

export const STRESS_MOVES = [10, 25, 50, 100]

export const STALE_DAYS = { shortInterest: 30, price: 5, borrow: 3 }

export function parseNumber(raw: string): number | null | 'invalid' {
  const s = raw.trim().replace(/,/g, '').replace(/%$/, '')
  if (s === '') return null
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return 'invalid'
  const n = Number(s)
  return Number.isFinite(n) ? n : 'invalid'
}

export function parseDate(raw: string): Date | null | 'invalid' {
  const s = raw.trim()
  if (s === '') return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return 'invalid'
  const d = new Date(`${s}T00:00:00Z`)
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) return 'invalid'
  return d
}

export function daysBetween(from: Date, to: Date) {
  return Math.round((to.getTime() - from.getTime()) / 86_400_000)
}

export function todayUtc(now = new Date()) {
  return new Date(`${now.toISOString().slice(0, 10)}T00:00:00Z`)
}

// ---------- Scoring bands ----------

type Band = { upTo: number | null; points: number; label: string }

export const CROWDING_BANDS: Band[] = [
  { upTo: 3, points: 2, label: '< 3%' },
  { upTo: 5, points: 6, label: '3–5%' },
  { upTo: 10, points: 12, label: '5–10%' },
  { upTo: 15, points: 18, label: '10–15%' },
  { upTo: 20, points: 22, label: '15–20%' },
  { upTo: null, points: 25, label: '> 20%' },
]
export const COVER_BANDS: Band[] = [
  { upTo: 1, points: 2, label: '< 1 day' },
  { upTo: 2, points: 5, label: '1–2 days' },
  { upTo: 3, points: 9, label: '2–3 days' },
  { upTo: 5, points: 13, label: '3–5 days' },
  { upTo: 8, points: 17, label: '5–8 days' },
  { upTo: null, points: 20, label: '> 8 days' },
]
export const BORROW_BANDS: Band[] = [
  { upTo: 0.5, points: 1, label: '< 0.5%' },
  { upTo: 2, points: 4, label: '0.5–2%' },
  { upTo: 5, points: 8, label: '2–5%' },
  { upTo: 10, points: 12, label: '5–10%' },
  { upTo: 25, points: 16, label: '10–25%' },
  { upTo: null, points: 20, label: '> 25%' },
]
export const EXIT_BANDS: Band[] = [
  { upTo: 0.5, points: 2, label: '< 0.5 days' },
  { upTo: 1, points: 5, label: '0.5–1 day' },
  { upTo: 2, points: 8, label: '1–2 days' },
  { upTo: 5, points: 12, label: '2–5 days' },
  { upTo: null, points: 15, label: '> 5 days' },
]

// Lower bound inclusive: a value equal to a threshold falls in the higher band.
function bandFor(bands: Band[], x: number) {
  for (const b of bands) if (b.upTo === null || x < b.upTo) return b
  return bands[bands.length - 1]
}

export function momentumBand(changePct: number): { points: number; label: string } {
  if (changePct < -10) return { points: 1, label: 'down > 10%' }
  if (changePct <= 0) return { points: 3, label: 'down 10% to flat' }
  if (changePct <= 10) return { points: 5, label: 'up 0–10%' }
  if (changePct <= 25) return { points: 8, label: 'up 10–25%' }
  return { points: 10, label: 'up > 25%' }
}

export function catalystBand(days: number | null): { points: number; label: string } {
  if (days === null || days > 60) return { points: 2, label: 'none or > 60 days' }
  if (days >= 31) return { points: 4, label: '31–60 days' }
  if (days >= 15) return { points: 6, label: '15–30 days' }
  if (days >= 8) return { points: 8, label: '8–14 days' }
  return { points: 10, label: 'within 7 days' }
}

export const OVERALL_BANDS = [
  { min: 85, label: 'Extreme', tone: 'red' },
  { min: 70, label: 'High', tone: 'red' },
  { min: 50, label: 'Elevated', tone: 'amber' },
  { min: 30, label: 'Moderate', tone: 'amber' },
  { min: 0, label: 'Low', tone: 'green' },
] as const

export type Tone = 'red' | 'amber' | 'green'

export function overallBand(score: number) {
  return OVERALL_BANDS.find((b) => score >= b.min) ?? OVERALL_BANDS[OVERALL_BANDS.length - 1]
}

export type ComponentId = 'crowding' | 'cover' | 'borrow' | 'exit' | 'momentum' | 'catalyst'

export const COMPONENT_META: Record<ComponentId, { name: string; max: number; minPoints: number }> = {
  crowding: { name: 'Crowding', max: 25, minPoints: 2 },
  cover: { name: 'Days to cover', max: 20, minPoints: 2 },
  borrow: { name: 'Borrow fee', max: 20, minPoints: 1 },
  exit: { name: 'Exit liquidity', max: 15, minPoints: 2 },
  momentum: { name: 'Momentum', max: 10, minPoints: 1 },
  catalyst: { name: 'Catalyst proximity', max: 10, minPoints: 2 },
}

export const COMPONENT_IDS = Object.keys(COMPONENT_META) as ComponentId[]

export type Weights = Record<ComponentId, number>

export const DEFAULT_WEIGHTS: Weights = {
  crowding: 25,
  cover: 20,
  borrow: 20,
  exit: 15,
  momentum: 10,
  catalyst: 10,
}

export interface ScoreComponent {
  id: ComponentId
  name: string
  max: number
  weight: number
  points: number | null
  inputText: string | null
  bandLabel: string | null
  missing: FieldKey[]
  /** Contribution to the 0–100 score after weighting. */
  contribution: number | null
}

export interface Flag {
  id: string
  tone: Tone
  title: string
  detail: string
}

export interface StressRow {
  move: number
  priceLoss: number
  priceLossPctNav: number | null
  totalLoss: number
  totalLossPctNav: number | null
}

export interface Analysis {
  valid: boolean
  errors: Partial<Record<FieldKey, string>>
  warnings: string[]
  flags: Flag[]
  crowding: { pct: number | null; basis: 'float' | 'shares outstanding' | null; method: 'computed' | 'direct' | null }
  daysToCover: number | null
  position: {
    value: number
    pctNav: number | null
    pctDenom: number | null
    basis: 'float' | 'shares outstanding' | null
  } | null
  daysToExit: number | null
  borrow: { cost: number; pctPosition: number; perMonth: number } | null
  breakEvenPct: number | null
  stress: StressRow[] | null
  userStress: StressRow | null
  maxLossCcy: number | null
  caps: {
    lossCap: number | null
    liquidityCap: number | null
    recommended: number | null
    binding: 'loss' | 'liquidity' | 'both' | null
    shares: number | null
    pctNav: number | null
    pctDenom: number | null
    basis: 'float' | 'shares outstanding' | null
    missing: FieldKey[]
  }
  target: { gain: number; ratio: number | null } | null
  catalyst: { days: number | null; type: string; binary: boolean | null; past: boolean }
  score: {
    components: ScoreComponent[]
    min: number | null
    max: number | null
    exact: number | null
    completeness: number
    missing: FieldKey[]
  }
  drivers: string[]
  missingBySection: { position: FieldKey[]; sizing: FieldKey[]; borrow: FieldKey[] }
}

const fmtPct = (n: number, d = 1) => `${n.toFixed(d)}%`

export function analyse(values: Values, weights: Weights = DEFAULT_WEIGHTS, now = new Date()): Analysis {
  const errors: Partial<Record<FieldKey, string>> = {}
  const warnings: string[] = []
  const num: Partial<Record<FieldKey, number>> = {}
  const dates: Partial<Record<FieldKey, Date>> = {}

  for (const [key, rule] of Object.entries(NUMERIC_RULES) as [FieldKey, Rule][]) {
    const p = parseNumber(values[key] ?? '')
    if (p === null) continue
    if (p === 'invalid') {
      errors[key] = 'Enter a number, e.g. 12.5'
      continue
    }
    if (rule.gt !== undefined && !(p > rule.gt)) {
      errors[key] = `Must be greater than ${rule.gt}`
      continue
    }
    if (rule.min !== undefined && p < rule.min) {
      errors[key] = `Must be at least ${rule.min}`
      continue
    }
    if (rule.max !== undefined && p > rule.max) {
      errors[key] = `Must be at most ${rule.max}`
      continue
    }
    num[key] = p
  }

  for (const key of DATE_FIELDS) {
    const d = parseDate(values[key] ?? '')
    if (d === 'invalid') errors[key] = 'Use the format YYYY-MM-DD'
    else if (d) dates[key] = d
  }

  const today = todayUtc(now)
  for (const key of ['priceDate', 'siDate', 'sharesOutstandingDate', 'borrowDate'] as FieldKey[]) {
    const d = dates[key]
    if (d && daysBetween(today, d) > 1) errors[key] = 'This date is in the future'
  }

  if (values.maxLossMode === 'pct' && num.maxLoss !== undefined && num.maxLoss > 100) {
    errors.maxLoss = 'As % of NAV this must be at most 100'
  }
  if (num.freeFloat !== undefined && num.sharesOutstanding !== undefined && num.freeFloat > num.sharesOutstanding) {
    errors.freeFloat = 'Free float cannot exceed shares outstanding'
  }
  if (values.catalystType.trim() && values.catalystType !== 'none' && !values.catalystDate.trim()) {
    // Not an error: missing date is treated as missing data, reported below.
  }

  const valid = Object.keys(errors).length === 0

  // ----- Crowding -----
  const denomIsFloat = num.freeFloat !== undefined
  const denominator = denomIsFloat ? num.freeFloat : num.sharesOutstanding
  const denomBasis: 'float' | 'shares outstanding' | null = denomIsFloat
    ? 'float'
    : num.sharesOutstanding !== undefined
      ? 'shares outstanding'
      : null

  let crowding: Analysis['crowding'] = { pct: null, basis: null, method: null }
  if (num.sharesShort !== undefined && denominator !== undefined) {
    crowding = { pct: (num.sharesShort / denominator) * 100, basis: denomBasis, method: 'computed' }
  } else if (num.shortPctDirect !== undefined) {
    crowding = {
      pct: num.shortPctDirect,
      basis: values.shortPctBasis === 'float' ? 'float' : 'shares outstanding',
      method: 'direct',
    }
  }
  if (crowding.pct !== null && crowding.pct > 100) {
    warnings.push(`Short interest is ${fmtPct(crowding.pct)} of ${crowding.basis}. Above 100% is possible (re-hypothecated shares) but check the inputs.`)
  }

  const daysToCover = num.sharesShort !== undefined && num.adv !== undefined ? num.sharesShort / num.adv : null

  // ----- Position -----
  const posValue = num.positionShares !== undefined && num.price !== undefined ? num.positionShares * num.price : null
  const position: Analysis['position'] =
    posValue === null
      ? null
      : {
          value: posValue,
          pctNav: num.nav !== undefined ? (posValue / num.nav) * 100 : null,
          pctDenom: denominator !== undefined && num.positionShares !== undefined ? (num.positionShares / denominator) * 100 : null,
          basis: denomBasis,
        }

  const participation = num.participation !== undefined ? num.participation / 100 : undefined
  const daysToExit =
    num.positionShares !== undefined && participation !== undefined && num.adv !== undefined
      ? num.positionShares / (participation * num.adv)
      : null

  const borrowFee = num.borrowFee !== undefined ? num.borrowFee / 100 : undefined
  const borrow: Analysis['borrow'] =
    posValue !== null && borrowFee !== undefined && num.holdingDays !== undefined
      ? {
          cost: (posValue * borrowFee * num.holdingDays) / 365,
          pctPosition: ((borrowFee * num.holdingDays) / 365) * 100,
          perMonth: (posValue * borrowFee * 30.4167) / 365,
        }
      : null

  const breakEvenPct =
    borrowFee !== undefined && num.holdingDays !== undefined && num.txCosts !== undefined
      ? ((borrowFee * num.holdingDays) / 365) * 100 + num.txCosts
      : null

  const nav = num.nav
  const makeStress = (move: number): StressRow | null => {
    if (posValue === null) return null
    const priceLoss = posValue * (move / 100)
    const totalLoss = priceLoss + (borrow?.cost ?? 0)
    return {
      move,
      priceLoss,
      priceLossPctNav: nav !== undefined ? (priceLoss / nav) * 100 : null,
      totalLoss,
      totalLossPctNav: nav !== undefined ? (totalLoss / nav) * 100 : null,
    }
  }
  const stress = posValue === null ? null : STRESS_MOVES.map((m) => makeStress(m) as StressRow)
  const userStress = num.stressMove !== undefined ? makeStress(num.stressMove) : null

  // ----- Sizing caps -----
  let maxLossCcy: number | null = null
  if (num.maxLoss !== undefined) {
    if (values.maxLossMode === 'pct') maxLossCcy = nav !== undefined ? (nav * num.maxLoss) / 100 : null
    else maxLossCcy = num.maxLoss
  }
  const lossCap = maxLossCcy !== null && num.stressMove !== undefined ? maxLossCcy / (num.stressMove / 100) : null
  const liquidityCap =
    participation !== undefined && num.adv !== undefined && num.maxExitDays !== undefined && num.price !== undefined
      ? participation * num.adv * num.maxExitDays * num.price
      : null
  const capMissing: FieldKey[] = []
  if (lossCap === null) {
    if (num.maxLoss === undefined) capMissing.push('maxLoss')
    if (values.maxLossMode === 'pct' && nav === undefined) capMissing.push('nav')
    if (num.stressMove === undefined) capMissing.push('stressMove')
  }
  if (liquidityCap === null) {
    for (const k of ['participation', 'adv', 'maxExitDays', 'price'] as FieldKey[]) if (num[k] === undefined) capMissing.push(k)
  }
  let recommended: number | null = null
  let binding: Analysis['caps']['binding'] = null
  if (lossCap !== null && liquidityCap !== null) {
    recommended = Math.min(lossCap, liquidityCap)
    binding = Math.abs(lossCap - liquidityCap) < 1e-6 * Math.max(lossCap, 1) ? 'both' : lossCap < liquidityCap ? 'loss' : 'liquidity'
  }
  const caps: Analysis['caps'] = {
    lossCap,
    liquidityCap,
    recommended,
    binding,
    shares: recommended !== null && num.price !== undefined ? recommended / num.price : null,
    pctNav: recommended !== null && nav !== undefined ? (recommended / nav) * 100 : null,
    pctDenom:
      recommended !== null && num.price !== undefined && denominator !== undefined
        ? (recommended / num.price / denominator) * 100
        : null,
    basis: denomBasis,
    missing: [...new Set(capMissing)],
  }

  let target: Analysis['target'] = null
  if (num.targetDownside !== undefined && posValue !== null && borrow && num.txCosts !== undefined) {
    const gain = posValue * (num.targetDownside / 100) - borrow.cost - posValue * (num.txCosts / 100)
    target = { gain, ratio: userStress && userStress.totalLoss > 0 ? gain / userStress.totalLoss : null }
  }

  // ----- Catalyst -----
  const catType = values.catalystType.trim()
  const hasCatalyst = catType !== '' && catType !== 'none'
  const catDays = hasCatalyst && dates.catalystDate ? daysBetween(today, dates.catalystDate) : null
  const catalyst: Analysis['catalyst'] = {
    days: catDays,
    type: catType,
    binary: values.catalystBinary === 'yes' ? true : values.catalystBinary === 'no' ? false : null,
    past: catDays !== null && catDays < 0,
  }

  // ----- Score components -----
  const comps: ScoreComponent[] = []
  const push = (
    id: ComponentId,
    points: number | null,
    inputText: string | null,
    bandLabel: string | null,
    missing: FieldKey[],
  ) => {
    const meta = COMPONENT_META[id]
    comps.push({
      id,
      name: meta.name,
      max: meta.max,
      weight: Math.max(0, weights[id] ?? 0),
      points,
      inputText,
      bandLabel,
      missing,
      contribution: null,
    })
  }

  if (crowding.pct !== null) {
    const b = bandFor(CROWDING_BANDS, crowding.pct)
    push('crowding', b.points, `${fmtPct(crowding.pct)} of ${crowding.basis}`, b.label, [])
  } else {
    const miss: FieldKey[] = []
    if (num.sharesShort === undefined) miss.push('sharesShort')
    if (denominator === undefined) miss.push('sharesOutstanding')
    push('crowding', null, null, null, miss)
  }

  if (daysToCover !== null) {
    const b = bandFor(COVER_BANDS, daysToCover)
    push('cover', b.points, `${daysToCover.toFixed(2)} days`, b.label, [])
  } else {
    const miss: FieldKey[] = []
    if (num.sharesShort === undefined) miss.push('sharesShort')
    if (num.adv === undefined) miss.push('adv')
    push('cover', null, null, null, miss)
  }

  if (num.borrowFee !== undefined) {
    const b = bandFor(BORROW_BANDS, num.borrowFee)
    push('borrow', b.points, `${fmtPct(num.borrowFee, 2)} a year`, b.label, [])
  } else push('borrow', null, null, null, ['borrowFee'])

  if (daysToExit !== null) {
    const b = bandFor(EXIT_BANDS, daysToExit)
    push('exit', b.points, `${daysToExit.toFixed(2)} days at ${num.participation}% of ADV`, b.label, [])
  } else {
    const miss: FieldKey[] = []
    if (num.positionShares === undefined) miss.push('positionShares')
    if (num.participation === undefined) miss.push('participation')
    if (num.adv === undefined) miss.push('adv')
    push('exit', null, null, null, miss)
  }

  if (num.momentum !== undefined) {
    const b = momentumBand(num.momentum)
    push('momentum', b.points, `${num.momentum > 0 ? '+' : ''}${fmtPct(num.momentum)} over one month`, b.label, [])
  } else push('momentum', null, null, null, ['momentum'])

  if (catType === 'none') {
    const b = catalystBand(null)
    push('catalyst', b.points, 'No catalyst', b.label, [])
  } else if (hasCatalyst && catalyst.binary === false) {
    const b = catalystBand(null)
    push('catalyst', b.points, `${catType} (not binary)`, b.label, [])
  } else if (hasCatalyst && catDays !== null && catalyst.binary === true) {
    const b = catalystBand(catDays < 0 ? null : catDays)
    push('catalyst', b.points, catDays < 0 ? `${catType} has passed` : `${catType} in ${catDays} days`, b.label, [])
  } else {
    const miss: FieldKey[] = []
    if (!catType) miss.push('catalystType')
    if (hasCatalyst && !dates.catalystDate) miss.push('catalystDate')
    if (catalyst.binary === null) miss.push('catalystBinary')
    push('catalyst', null, null, null, miss)
  }

  const totalWeight = comps.reduce((s, c) => s + c.weight, 0)
  let lo = 0
  let hi = 0
  let knownWeight = 0
  for (const c of comps) {
    const meta = COMPONENT_META[c.id]
    if (totalWeight <= 0) continue
    if (c.points !== null) {
      c.contribution = ((c.points / c.max) * c.weight * 100) / totalWeight
      lo += c.contribution
      hi += c.contribution
      knownWeight += c.weight
    } else {
      lo += ((meta.minPoints / c.max) * c.weight * 100) / totalWeight
      hi += (c.weight * 100) / totalWeight
    }
  }
  const scoreMissing = [...new Set(comps.flatMap((c) => c.missing))]
  const complete = scoreMissing.length === 0
  const score: Analysis['score'] = {
    components: comps,
    min: totalWeight > 0 ? lo : null,
    max: totalWeight > 0 ? hi : null,
    exact: totalWeight > 0 && complete ? lo : null,
    completeness: totalWeight > 0 ? (knownWeight / totalWeight) * 100 : 0,
    missing: scoreMissing,
  }

  // ----- Drivers -----
  const driverText: Record<ComponentId, (c: ScoreComponent) => string> = {
    crowding: (c) => `Crowded positioning: short interest is ${c.inputText}, so many holders may need to buy back at once.`,
    cover: (c) => `Slow to cover: it would take about ${c.inputText} of average volume for all shorts to buy back.`,
    borrow: (c) => `Expensive borrow at ${c.inputText}; high fees usually mean lendable supply is tight and could be recalled.`,
    exit: (c) => `Your own exit is slow: roughly ${c.inputText}.`,
    momentum: (c) => `Price momentum is against the short: ${c.inputText}.`,
    catalyst: (c) => `Binary catalyst close by: ${c.inputText}.`,
  }
  const drivers = comps
    .filter((c) => c.points !== null && c.contribution !== null && c.weight > 0)
    .sort((a, b) => (b.points! / b.max) * b.weight - (a.points! / a.max) * a.weight)
    .slice(0, 3)
    .map((c) => driverText[c.id](c))

  // ----- Flags -----
  const flags: Flag[] = []
  if (dates.siDate) {
    const age = daysBetween(dates.siDate, today)
    if (age > STALE_DAYS.shortInterest) {
      flags.push({
        id: 'stale-si',
        tone: 'amber',
        title: 'Stale short interest',
        detail: `Short-interest settlement date is ${age} days old. A newer FINRA release is probably available.`,
      })
    }
  } else if (num.sharesShort !== undefined || num.shortPctDirect !== undefined) {
    flags.push({
      id: 'undated-si',
      tone: 'amber',
      title: 'Undated short interest',
      detail: 'Short interest has no settlement date, so its age cannot be checked.',
    })
  }
  if (dates.priceDate) {
    const age = daysBetween(dates.priceDate, today)
    if (age > STALE_DAYS.price) {
      flags.push({ id: 'stale-price', tone: 'amber', title: 'Stale price', detail: `Price is ${age} days old.` })
    }
  }
  if (num.borrowFee !== undefined && dates.borrowDate) {
    const age = daysBetween(dates.borrowDate, today)
    if (age > STALE_DAYS.borrow) {
      flags.push({
        id: 'stale-borrow',
        tone: 'amber',
        title: 'Stale borrow data',
        detail: `Borrow fee is ${age} days old. Borrow rates can change daily.`,
      })
    }
  } else if (num.borrowFee !== undefined && !dates.borrowDate) {
    flags.push({
      id: 'undated-borrow',
      tone: 'amber',
      title: 'Undated borrow fee',
      detail: 'Add the date of the borrow quote so its age can be checked.',
    })
  }
  if (values.borrowLocated !== 'yes') {
    flags.push({
      id: 'unconfirmed-borrow',
      tone: 'red',
      title: 'Borrow not confirmed',
      detail:
        values.borrowLocated === 'no'
          ? 'Borrow has not been located. You cannot short without a locate.'
          : 'Borrow locate status is unknown. Confirm a locate with your prime broker.',
    })
  }
  if (num.utilisation !== undefined && num.utilisation > 90) {
    flags.push({
      id: 'utilisation',
      tone: 'red',
      title: 'Utilisation above 90%',
      detail: `Borrow utilisation is ${fmtPct(num.utilisation)}. Little lendable supply is left and recall risk is high.`,
    })
  }
  if (catalyst.past) {
    flags.push({
      id: 'catalyst-past',
      tone: 'amber',
      title: 'Catalyst date has passed',
      detail: 'The catalyst date is in the past, so it is scored as no upcoming catalyst. Update it if there is a new one.',
    })
  }

  const missingBySection = {
    position: (['price', 'positionShares', 'nav'] as FieldKey[]).filter((k) => num[k] === undefined),
    sizing: caps.missing,
    borrow: (['borrowFee', 'holdingDays', 'txCosts'] as FieldKey[]).filter((k) => num[k] === undefined),
  }

  return {
    valid,
    errors,
    warnings,
    flags,
    crowding,
    daysToCover,
    position,
    daysToExit,
    borrow,
    breakEvenPct,
    stress,
    userStress,
    maxLossCcy,
    caps,
    target,
    catalyst,
    score,
    drivers,
    missingBySection,
  }
}
