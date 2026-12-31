import { NextResponse, type NextRequest } from 'next/server'

// Optional bring-your-own-key price/earnings lookup via Alpha Vantage.
// The key arrives in the request body from the user's browser, is used for
// this request only, and is never stored or logged on the server.

const TICKER_RE = /^[A-Z][A-Z0-9]{0,5}([.-][A-Z0-9]{1,2})?$/
const KEY_RE = /^[A-Za-z0-9]{4,64}$/
const SOURCE = 'Alpha Vantage (your API key)'
const TIMEOUT_MS = 8000

type Field = { value: string | null; source: string; asOf: string | null; error?: string; note?: string }

async function av(params: Record<string, string>) {
  const url = `https://www.alphavantage.co/query?${new URLSearchParams(params)}`
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' })
  if (!res.ok) throw new Error(`Alpha Vantage returned HTTP ${res.status}`)
  return res
}

function avError(json: Record<string, unknown>) {
  const msg = json['Error Message'] ?? json['Note'] ?? json['Information']
  return typeof msg === 'string' ? msg.slice(0, 200) : null
}

export async function POST(req: NextRequest) {
  let body: { ticker?: unknown; apiKey?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }
  const ticker = typeof body.ticker === 'string' ? body.ticker.trim().toUpperCase() : ''
  const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : ''
  if (!TICKER_RE.test(ticker)) return NextResponse.json({ error: 'Invalid ticker' }, { status: 400 })
  if (!KEY_RE.test(apiKey)) return NextResponse.json({ error: 'API key should be 4–64 letters or digits' }, { status: 400 })

  const fields: Record<string, Field> = {}
  const symbol = ticker.replace('.', '-')

  const [series, earnings] = await Promise.allSettled([
    av({ function: 'TIME_SERIES_DAILY', symbol, outputsize: 'compact', apikey: apiKey }).then((r) => r.json()),
    av({ function: 'EARNINGS_CALENDAR', symbol, horizon: '3month', apikey: apiKey }).then((r) => r.text()),
  ])

  const priceFields = ['price', 'priceDate', 'momentum']
  if (series.status === 'fulfilled') {
    const json = series.value as Record<string, unknown>
    const ts = json['Time Series (Daily)'] as Record<string, Record<string, string>> | undefined
    if (ts && Object.keys(ts).length) {
      const days = Object.keys(ts).sort().reverse()
      const latest = days[0]
      const close = Number(ts[latest]['4. close'])
      const monthAgo = new Date(`${latest}T00:00:00Z`)
      monthAgo.setUTCMonth(monthAgo.getUTCMonth() - 1)
      const cutoff = monthAgo.toISOString().slice(0, 10)
      const base = days.find((d) => d <= cutoff)
      fields.price = { value: String(close), source: SOURCE, asOf: latest, note: 'Daily close' }
      fields.priceDate = { value: latest, source: SOURCE, asOf: latest }
      if (base) {
        const baseClose = Number(ts[base]['4. close'])
        const change = ((close - baseClose) / baseClose) * 100
        fields.momentum = {
          value: change.toFixed(2),
          source: SOURCE,
          asOf: latest,
          note: `Close ${latest} vs close ${base}`,
        }
      } else {
        fields.momentum = { value: null, source: SOURCE, asOf: null, error: 'Not enough price history' }
      }
    } else {
      const msg = avError(json) ?? 'No price data returned'
      for (const k of priceFields) fields[k] = { value: null, source: SOURCE, asOf: null, error: msg }
    }
  } else {
    const msg = series.reason instanceof Error ? series.reason.message : 'Price request failed'
    for (const k of priceFields) fields[k] = { value: null, source: SOURCE, asOf: null, error: msg }
  }

  if (earnings.status === 'fulfilled') {
    const text = earnings.value.trim()
    const lines = text.split(/\r?\n/)
    const header = lines[0]?.split(',') ?? []
    const idx = header.indexOf('reportDate')
    if (idx >= 0 && lines.length > 1) {
      const dates = lines
        .slice(1)
        .map((l) => l.split(',')[idx])
        .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
        .sort()
      if (dates.length) {
        fields.catalystDate = { value: dates[0], source: SOURCE, asOf: new Date().toISOString().slice(0, 10), note: 'Next expected earnings date' }
        fields.catalystType = { value: 'Earnings', source: SOURCE, asOf: new Date().toISOString().slice(0, 10) }
      } else {
        fields.catalystDate = { value: null, source: SOURCE, asOf: null, error: 'No earnings date in the next 3 months' }
      }
    } else {
      let msg = 'Earnings calendar unavailable'
      try {
        msg = avError(JSON.parse(text)) ?? msg
      } catch {}
      fields.catalystDate = { value: null, source: SOURCE, asOf: null, error: msg }
    }
  } else {
    fields.catalystDate = { value: null, source: SOURCE, asOf: null, error: 'Earnings request failed' }
  }

  return NextResponse.json({ ticker, fetchedAt: new Date().toISOString(), fields }, { headers: { 'Cache-Control': 'no-store' } })
}
