import type { FieldKey } from '@/lib/calc'

export type FieldKind = 'number' | 'date' | 'text' | 'select'

export interface FieldMeta {
  label: string
  unit?: string
  kind: FieldKind
  options?: { value: string; label: string }[]
  help?: string
  placeholder?: string
}

export const FIELD_META: Record<FieldKey, FieldMeta> = {
  company: { label: 'Company', kind: 'text', placeholder: 'Company name' },
  ticker: { label: 'Ticker', kind: 'text', placeholder: 'e.g. AAPL' },
  currency: {
    label: 'Currency',
    kind: 'select',
    options: ['USD', 'GBP', 'EUR', 'CHF', 'JPY', 'CAD', 'AUD', 'SEK', 'NOK', 'DKK', 'HKD'].map((c) => ({ value: c, label: c })),
  },
  price: { label: 'Current price', unit: '{ccy}', kind: 'number', placeholder: '0.00' },
  priceDate: { label: 'Price date', kind: 'date' },
  priceSource: { label: 'Price source', kind: 'text', placeholder: 'e.g. Bloomberg close' },
  sharesShort: { label: 'Shares sold short', unit: 'shares', kind: 'number', help: 'Total short interest in the stock, not your position.' },
  siDate: { label: 'Short-interest settlement date', kind: 'date' },
  shortPctDirect: {
    label: 'Short interest % (if shares short unknown)',
    unit: '%',
    kind: 'number',
    help: 'Only used when shares sold short or the denominator is missing.',
  },
  shortPctBasis: {
    label: 'That % is of',
    kind: 'select',
    options: [
      { value: 'outstanding', label: 'Shares outstanding' },
      { value: 'float', label: 'Free float' },
    ],
  },
  sharesOutstanding: { label: 'Shares outstanding', unit: 'shares', kind: 'number', help: 'Not the same as free float.' },
  sharesOutstandingDate: { label: 'Shares outstanding as of', kind: 'date' },
  freeFloat: {
    label: 'Free float (optional)',
    unit: 'shares',
    kind: 'number',
    help: 'If entered, crowding uses float instead of shares outstanding.',
  },
  adv: { label: 'Average daily volume', unit: 'shares/day', kind: 'number' },
  borrowFee: { label: 'Annual borrow fee', unit: '% p.a.', kind: 'number', help: 'From your prime broker or stock-loan data.' },
  borrowDate: { label: 'Borrow fee as of', kind: 'date' },
  utilisation: { label: 'Borrow utilisation (optional)', unit: '%', kind: 'number' },
  borrowLocated: {
    label: 'Borrow located?',
    kind: 'select',
    options: [
      { value: '', label: 'Unknown' },
      { value: 'yes', label: 'Yes' },
      { value: 'no', label: 'No' },
    ],
  },
  momentum: { label: 'One-month price change', unit: '%', kind: 'number', placeholder: 'e.g. -4.5' },
  catalystType: {
    label: 'Next catalyst',
    kind: 'select',
    options: [
      { value: '', label: 'Not entered' },
      { value: 'none', label: 'No known catalyst' },
      { value: 'Earnings', label: 'Earnings' },
      { value: 'Regulatory decision', label: 'Regulatory decision' },
      { value: 'Trial readout', label: 'Trial readout' },
      { value: 'Index change', label: 'Index change' },
      { value: 'Corporate action', label: 'Corporate action / M&A' },
      { value: 'Lock-up expiry', label: 'Lock-up expiry' },
      { value: 'Other', label: 'Other event' },
    ],
  },
  catalystDate: { label: 'Catalyst date', kind: 'date' },
  catalystBinary: {
    label: 'Binary outcome?',
    kind: 'select',
    options: [
      { value: '', label: 'Not entered' },
      { value: 'yes', label: 'Yes, binary' },
      { value: 'no', label: 'No' },
    ],
  },
  positionShares: { label: 'Shares short in my position', unit: 'shares', kind: 'number' },
  nav: { label: 'Portfolio NAV', unit: '{ccy}', kind: 'number' },
  maxLossMode: {
    label: 'Loss budget expressed as',
    kind: 'select',
    options: [
      { value: 'currency', label: 'Currency amount' },
      { value: 'pct', label: '% of NAV' },
    ],
  },
  maxLoss: { label: 'Maximum acceptable loss', unit: '{lossUnit}', kind: 'number' },
  stressMove: { label: 'Stress move to protect against', unit: '% price rise', kind: 'number', placeholder: 'e.g. 50' },
  maxExitDays: { label: 'Maximum exit days', unit: 'trading days', kind: 'number' },
  participation: { label: 'Max participation when exiting', unit: '% of ADV', kind: 'number', placeholder: 'e.g. 20' },
  holdingDays: { label: 'Expected holding period', unit: 'days', kind: 'number' },
  txCosts: { label: 'Transaction costs', unit: '% round trip', kind: 'number' },
  targetDownside: { label: 'Target downside (optional)', unit: '%', kind: 'number' },
}

export const FIELD_GROUPS: { id: string; title: string; description?: string; fields: FieldKey[] }[] = [
  {
    id: 'security',
    title: 'Security',
    fields: ['company', 'ticker', 'currency', 'price', 'priceDate', 'priceSource'],
  },
  {
    id: 'positioning',
    title: 'Short interest and shares',
    description: 'Market-wide positioning. Crowding uses free float when entered, otherwise shares outstanding.',
    fields: ['sharesShort', 'siDate', 'sharesOutstanding', 'sharesOutstandingDate', 'freeFloat', 'adv', 'shortPctDirect', 'shortPctBasis'],
  },
  {
    id: 'borrow',
    title: 'Borrow',
    fields: ['borrowFee', 'borrowDate', 'utilisation', 'borrowLocated'],
  },
  {
    id: 'momentum',
    title: 'Momentum and catalyst',
    fields: ['momentum', 'catalystType', 'catalystDate', 'catalystBinary'],
  },
  {
    id: 'position',
    title: 'My position and limits',
    description: 'Your own book and risk limits. These are never fetched.',
    fields: ['positionShares', 'nav', 'maxLossMode', 'maxLoss', 'stressMove', 'maxExitDays', 'participation', 'holdingDays', 'txCosts', 'targetDownside'],
  },
]

export function unitFor(key: FieldKey, currency: string, lossMode: string) {
  const u = FIELD_META[key].unit
  if (!u) return undefined
  return u.replace('{ccy}', currency || 'currency').replace('{lossUnit}', lossMode === 'pct' ? '% of NAV' : currency || 'currency')
}
