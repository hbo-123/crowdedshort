import { NextResponse, type NextRequest } from 'next/server'
import {
  errorMessage,
  getFinraShortInterest,
  getSecSharesOutstanding,
  type FieldResult,
  type SourceStatus,
} from '@/lib/server/sources'

const TICKER_RE = /^[A-Z][A-Z0-9]{0,5}([.-][A-Z0-9]{1,2})?$/

const FINRA = 'FINRA consolidated short interest'
const SEC = 'SEC EDGAR (XBRL company facts)'

export async function GET(req: NextRequest) {
  const raw = (req.nextUrl.searchParams.get('ticker') ?? '').trim().toUpperCase()
  if (!TICKER_RE.test(raw)) {
    return NextResponse.json(
      { error: 'Enter a US ticker of 1–6 letters, optionally with a class suffix such as BRK.B.' },
      { status: 400 },
    )
  }

  const fields: Record<string, FieldResult> = {}
  const sources: SourceStatus[] = []

  const [finra, sec] = await Promise.allSettled([getFinraShortInterest(raw), getSecSharesOutstanding(raw)])

  if (finra.status === 'fulfilled' && finra.value) {
    const r = finra.value
    const asOf = r.settlementDate
    fields.sharesShort = { value: String(r.currentShortPositionQuantity), source: FINRA, asOf }
    fields.adv = {
      value: String(r.averageDailyVolumeQuantity),
      source: FINRA,
      asOf,
      note: 'FINRA average daily volume for the settlement period',
    }
    fields.siDate = { value: asOf, source: FINRA, asOf }
    fields.finraDaysToCover = { value: String(r.daysToCoverQuantity), source: FINRA, asOf }
    fields.finraIssueName = { value: r.issueName, source: FINRA, asOf }
    sources.push({
      id: 'finra',
      name: FINRA,
      ok: true,
      asOf,
      message: `Shares short, average daily volume and settlement date for ${r.symbolCode}.`,
    })
  } else {
    const message =
      finra.status === 'rejected'
        ? errorMessage(finra.reason)
        : `No FINRA short-interest record for ${raw} in the last 100 days.`
    for (const k of ['sharesShort', 'adv', 'siDate']) fields[k] = { value: null, source: FINRA, asOf: null, error: message }
    sources.push({ id: 'finra', name: FINRA, ok: false, asOf: null, message })
  }

  if (sec.status === 'fulfilled' && !sec.value.notFound && sec.value.shares !== null) {
    const s = sec.value
    fields.sharesOutstanding = {
      value: String(s.shares),
      source: SEC,
      asOf: s.asOf ?? null,
      note:
        `Shares outstanding from ${s.form} filed ${s.filed}` +
        (s.classes && s.classes > 1 ? `; ${s.classes} share classes summed` : '') +
        '. This is not free float, and for multi-class companies it may include every share class while FINRA short interest covers only this symbol.',
    }
    fields.sharesOutstandingDate = { value: s.asOf ?? null, source: SEC, asOf: s.asOf ?? null }
    fields.company = { value: s.company ?? null, source: SEC, asOf: s.filed ?? null }
    sources.push({
      id: 'sec',
      name: SEC,
      ok: true,
      asOf: s.asOf ?? null,
      message: `Shares outstanding from ${s.form} filed ${s.filed}.`,
    })
  } else {
    let message = 'Unexpected error fetching source'
    if (sec.status === 'rejected') message = errorMessage(sec.reason)
    else if (sec.value.notFound) message = `${raw} is not in the SEC ticker list.`
    else message = `No shares-outstanding figure in ${raw}'s XBRL filings.`
    fields.sharesOutstanding = { value: null, source: SEC, asOf: null, error: message }
    sources.push({ id: 'sec', name: SEC, ok: false, asOf: null, message })
  }

  const anyOk = sources.some((s) => s.ok)
  return NextResponse.json(
    { ticker: raw, fetchedAt: new Date().toISOString(), fields, sources },
    {
      status: anyOk ? 200 : 404,
      headers: { 'Cache-Control': anyOk ? 'public, s-maxage=3600, stale-while-revalidate=86400' : 'no-store' },
    },
  )
}
