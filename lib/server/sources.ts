import 'server-only'

export interface FieldResult {
  value: string | null
  source: string
  asOf: string | null
  error?: string
  note?: string
}

export interface SourceStatus {
  id: string
  name: string
  ok: boolean
  asOf: string | null
  message: string
}

const TIMEOUT_MS = 8000

// SEC's fair-access policy requires a declared User-Agent. Deployers can set
// SEC_USER_AGENT to include their own contact details; the default identifies
// the tool without any personal information.
const SEC_USER_AGENT = process.env.SEC_USER_AGENT || 'CrowdedShort/1.0 open-source short-risk checker'

type CacheEntry<T> = { expires: number; value: T }
const memoryCache = new Map<string, CacheEntry<unknown>>()

async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = memoryCache.get(key) as CacheEntry<T> | undefined
  if (hit && hit.expires > Date.now()) return hit.value
  const value = await load()
  memoryCache.set(key, { value, expires: Date.now() + ttlMs })
  return value
}

class SourceError extends Error {}

async function fetchJson(url: string, init: RequestInit = {}) {
  let res: Response
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' })
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')
    throw new SourceError(timedOut ? `Timed out after ${TIMEOUT_MS / 1000}s` : 'Network error reaching source')
  }
  if (!res.ok) throw new SourceError(`Source returned HTTP ${res.status}`)
  const text = await res.text()
  // FINRA answers a query with no matching rows with an empty body.
  if (text.trim() === '') return null
  try {
    return JSON.parse(text)
  } catch {
    throw new SourceError('Source returned an unreadable response')
  }
}

// ---------------- FINRA consolidated short interest ----------------

interface FinraRow {
  symbolCode: string
  issueName: string
  settlementDate: string
  currentShortPositionQuantity: number
  averageDailyVolumeQuantity: number
  daysToCoverQuantity: number
  marketClassCode: string
}

function isoDaysAgo(days: number) {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10)
}

async function queryFinra(symbol: string): Promise<FinraRow[]> {
  const body = {
    limit: 50,
    compareFilters: [{ compareType: 'equal', fieldName: 'symbolCode', fieldValue: symbol }],
    dateRangeFilters: [{ fieldName: 'settlementDate', startDate: isoDaysAgo(100), endDate: isoDaysAgo(0) }],
  }
  const data = await fetchJson('https://api.finra.org/data/group/otcMarket/name/consolidatedShortInterest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  })
  if (data === null || data === undefined || (typeof data === 'object' && !Array.isArray(data))) return []
  if (!Array.isArray(data)) throw new SourceError('Unexpected FINRA response')
  return data as FinraRow[]
}

export async function getFinraShortInterest(ticker: string) {
  return cached(`finra:${ticker}`, 3 * 3600_000, async () => {
    const variants = [...new Set([ticker, ticker.replace('-', '.'), ticker.replace('.', ' ')])]
    let rows: FinraRow[] = []
    for (const v of variants) {
      rows = await queryFinra(v)
      if (rows.length) break
    }
    if (!rows.length) return null
    rows.sort((a, b) => b.settlementDate.localeCompare(a.settlementDate))
    return rows[0]
  })
}

// ---------------- SEC EDGAR shares outstanding ----------------

async function getSecTickerMap(): Promise<Map<string, { cik: number; title: string }>> {
  return cached('sec:tickers', 24 * 3600_000, async () => {
    const data = (await fetchJson('https://www.sec.gov/files/company_tickers.json', {
      headers: { 'User-Agent': SEC_USER_AGENT, Accept: 'application/json' },
    })) as Record<string, { cik_str: number; ticker: string; title: string }>
    const map = new Map<string, { cik: number; title: string }>()
    for (const row of Object.values(data)) map.set(row.ticker.toUpperCase(), { cik: row.cik_str, title: row.title })
    return map
  })
}

interface XbrlFact {
  end: string
  val: number
  accn: string
  filed: string
  form: string
}

export async function getSecSharesOutstanding(ticker: string) {
  const map = await getSecTickerMap()
  const entry = map.get(ticker) ?? map.get(ticker.replace('.', '-'))
  if (!entry) return { notFound: true as const }
  const cik = String(entry.cik).padStart(10, '0')

  return cached(`sec:shares:${cik}`, 12 * 3600_000, async () => {
    const tags = ['dei/EntityCommonStockSharesOutstanding', 'us-gaap/CommonStockSharesOutstanding']
    for (const tag of tags) {
      let data: { units?: { shares?: XbrlFact[] } }
      try {
        data = await fetchJson(`https://data.sec.gov/api/xbrl/companyconcept/CIK${cik}/${tag}.json`, {
          headers: { 'User-Agent': SEC_USER_AGENT, Accept: 'application/json' },
        })
      } catch (e) {
        if (e instanceof SourceError && e.message.includes('404')) continue
        throw e
      }
      const facts = data.units?.shares ?? []
      if (!facts.length) continue
      const latestFiled = facts.reduce((m, f) => (f.filed > m ? f.filed : m), '')
      const fromLatest = facts.filter((f) => f.filed === latestFiled)
      const latestEnd = fromLatest.reduce((m, f) => (f.end > m ? f.end : m), '')
      const sameDate = fromLatest.filter((f) => f.end === latestEnd)
      const unique = [...new Map(sameDate.map((f) => [`${f.val}`, f])).values()]
      const total = unique.reduce((s, f) => s + f.val, 0)
      const ageDays = (Date.now() - new Date(`${latestEnd}T00:00:00Z`).getTime()) / 86_400_000
      if (ageDays > 550) {
        throw new SourceError(
          `Latest XBRL shares-outstanding figure is dated ${latestEnd}, too old to use. Enter shares outstanding manually.`,
        )
      }
      return {
        notFound: false as const,
        company: entry.title,
        cik,
        shares: total,
        asOf: latestEnd,
        form: unique[0].form,
        filed: latestFiled,
        tag,
        classes: unique.length,
      }
    }
    return { notFound: false as const, company: entry.title, cik, shares: null }
  })
}

export function errorMessage(e: unknown) {
  if (e instanceof SourceError) return e.message
  return 'Unexpected error fetching source'
}

export { SourceError }
