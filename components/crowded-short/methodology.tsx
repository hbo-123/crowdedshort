const formulas: [string, string][] = [
  ['Days to cover', 'shares sold short ÷ average daily volume'],
  ['Short interest %', 'shares sold short ÷ free float (if entered), otherwise ÷ shares outstanding'],
  ['Position value', 'shares in my short × price; also shown as % of NAV and % of the same denominator'],
  ['Days to exit', 'shares in my short ÷ (participation rate × average daily volume)'],
  ['Borrow cost', 'position value × borrow fee × days held ÷ 365 (also as % of position and per 30.4-day month)'],
  ['Break-even fall (approx.)', 'borrow fee × days held ÷ 365 + transaction costs %'],
  ['Stress loss', 'position value × rise %, at +10%, +25%, +50%, +100% and your own stress move; shown before and after borrow cost'],
  ['Max position from loss budget', 'maximum acceptable loss ÷ stress move %'],
  ['Max position from liquidity', 'participation rate × average daily volume × maximum exit days × price'],
  ['Recommended maximum', 'the smaller of the two caps above'],
  ['Potential gain at target', 'position value × target downside % − borrow cost − transaction costs'],
  ['Reward-to-stress-risk', 'potential gain ÷ total stress loss at your stress move'],
  ['Risk score', 'Σ(points ÷ max × weight) ÷ Σ weights × 100'],
]

const bands: [string, string, string][] = [
  ['Crowding (short %)', '25', '<3% = 2 · 3–5% = 6 · 5–10% = 12 · 10–15% = 18 · 15–20% = 22 · >20% = 25'],
  ['Days to cover', '20', '<1 = 2 · 1–2 = 5 · 2–3 = 9 · 3–5 = 13 · 5–8 = 17 · >8 = 20'],
  ['Borrow fee', '20', '<0.5% = 1 · 0.5–2% = 4 · 2–5% = 8 · 5–10% = 12 · 10–25% = 16 · >25% = 20'],
  ['Exit liquidity (days to exit)', '15', '<0.5 = 2 · 0.5–1 = 5 · 1–2 = 8 · 2–5 = 12 · >5 = 15'],
  ['Momentum (1-month change)', '10', 'down >10% = 1 · down 10% to flat = 3 · up 0–10% = 5 · up 10–25% = 8 · up >25% = 10'],
  ['Catalyst (days to next catalyst)', '10', 'none or >60 = 2 · 31–60 = 4 · 15–30 = 6 · 8–14 = 8 · within 7 = 10'],
]

const sources: { name: string; body: string }[] = [
  {
    name: 'FINRA consolidated short interest',
    body: 'Owned and published by FINRA, fetched server-side from its public Query API. Gives shares sold short, average daily volume and settlement date for US exchange-listed and OTC stocks. Published twice a month, roughly seven business days after each settlement date, so it is a dated snapshot, never live positioning.',
  },
  {
    name: 'SEC EDGAR company facts',
    body: 'Shares outstanding from the cover page of the latest 10-K or 10-Q (dei:EntityCommonStockSharesOutstanding). Updated quarterly when the company files. This is shares outstanding, not free float: it includes insider, strategic and locked-up holdings. Multi-class companies may report classes separately.',
  },
  {
    name: 'Alpha Vantage (optional, your own key)',
    body: 'Daily close price, one-month momentum (latest close vs about 21 trading days earlier) and next expected earnings date. Only used if you paste your own free key; it is kept in your browser and never stored on the server. Free keys are rate-limited.',
  },
  {
    name: 'Borrow fee and availability: manual only',
    body: "Interactive Brokers publishes indicative stock-loan data on an FTP server. It could not be reached reliably from this hosting platform, so borrow fee, utilisation and located status are always entered by you. Nothing is estimated in their place.",
  },
]

const limitations = [
  'Short interest lags by one to three weeks. A squeeze can build entirely between two FINRA reports.',
  'Shares outstanding overstates free float. Short % of shares outstanding is therefore lower than short % of float; always check which denominator is shown.',
  "Any borrow quote is one lender's book at one moment. Borrow fees change daily and borrow can be recalled at short notice.",
  'Exit estimates assume you can trade a steady share of average volume. In a squeeze, volume, spreads and liquidity can change abruptly.',
  'Options positioning, swaps and other synthetic shorts are not captured; gamma-driven squeezes will not show up here.',
  'UK and European regulators publish large net short positions by holder (for example above 0.5% of issued capital). That is not total short interest, so it should not be entered as if it were.',
  'The score is a triage tool for comparing setups. It is not a probability of a squeeze and does not judge whether the short thesis is right.',
]

export function Methodology() {
  return (
    <section id="methodology" aria-labelledby="method-heading" className="flex flex-col gap-8 border-t pt-10">
      <div className="flex max-w-2xl flex-col gap-2">
        <h2 id="method-heading" className="text-2xl font-semibold text-balance">
          Methodology and limitations
        </h2>
        <p className="leading-relaxed text-muted-foreground">
          Every number on this page comes from your inputs or a named public source using the formulas below. Missing inputs
          are never treated as safe: the score becomes a range across the best and worst band for each missing component.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <h3 className="font-semibold">Formulas</h3>
          <dl className="flex flex-col divide-y rounded-lg border bg-card">
            {formulas.map(([k, v]) => (
              <div key={k} className="flex flex-col gap-0.5 p-3">
                <dt className="text-sm font-medium">{k}</dt>
                <dd className="font-mono text-xs leading-relaxed text-muted-foreground">{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex flex-col gap-3">
          <h3 className="font-semibold">Scoring bands</h3>
          <div className="overflow-x-auto rounded-lg border bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th scope="col" className="p-3 font-medium">Component</th>
                  <th scope="col" className="p-3 font-medium">Max</th>
                  <th scope="col" className="p-3 font-medium">Bands (points)</th>
                </tr>
              </thead>
              <tbody>
                {bands.map(([n, m, b]) => (
                  <tr key={n} className="border-b last:border-0 align-top">
                    <th scope="row" className="p-3 text-left font-medium">{n}</th>
                    <td className="p-3 font-mono">{m}</td>
                    <td className="p-3 font-mono text-xs leading-relaxed text-muted-foreground">{b}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Overall: <span className="text-risk-low">&lt;30 low</span> · <span className="text-risk-mid">30–49 moderate</span> ·{' '}
            <span className="text-risk-mid">50–69 elevated</span> · <span className="text-risk-high">70–84 high</span> ·{' '}
            <span className="text-risk-high">85+ extreme</span>. Separate flags: short interest older than 30 days, borrow not
            confirmed as located, utilisation above 90%, and stale price or borrow data.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <h3 className="font-semibold">Data sources</h3>
          <ul className="flex flex-col gap-3">
            {sources.map((s) => (
              <li key={s.name} className="flex flex-col gap-1 rounded-lg border bg-card p-4">
                <span className="text-sm font-medium">{s.name}</span>
                <span className="text-sm leading-relaxed text-muted-foreground">{s.body}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col gap-3">
          <h3 className="font-semibold">Limitations</h3>
          <ul className="flex flex-col gap-2.5">
            {limitations.map((l) => (
              <li key={l} className="flex gap-2.5 text-sm leading-relaxed">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-muted-foreground" aria-hidden="true" />
                {l}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <p className="rounded-lg border bg-card p-4 text-sm leading-relaxed">
        <span className="font-semibold">Not investment advice.</span>{' '}
        <span className="text-muted-foreground">
          Crowded Short? is an analytical aid. It does not recommend buying, selling or shorting any security, and position caps
          are derived purely from the limits you enter.
        </span>
      </p>
    </section>
  )
}
