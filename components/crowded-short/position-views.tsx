'use client'

import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Analysis, FieldKey } from '@/lib/calc'
import { FIELD_META } from '@/lib/fields'
import { fmtDate, fmtMoney, fmtNum, fmtPct } from '@/lib/format'
import { cn } from '@/lib/utils'

function Missing({ keys, what }: { keys: FieldKey[]; what: string }) {
  return (
    <p className="rounded-md border border-dashed p-3 text-sm leading-relaxed text-muted-foreground">
      To see {what}, enter: {keys.map((k) => FIELD_META[k].label).join(', ')}.
    </p>
  )
}

function Stat({ label, value, sub, emphasis }: { label: string; value: string; sub?: string; emphasis?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn('font-mono tabular-nums', emphasis ? 'text-2xl font-semibold' : 'text-lg')}>{value}</dd>
      {sub ? <dd className="text-xs text-muted-foreground">{sub}</dd> : null}
    </div>
  )
}

export function SizingCard({ analysis, currency }: { analysis: Analysis; currency: string }) {
  const { caps, position } = analysis
  return (
    <section aria-labelledby="sizing-heading" className="flex flex-col gap-5 rounded-lg border bg-card p-5 md:p-6">
      <div className="flex flex-col gap-1">
        <h2 id="sizing-heading" className="text-base font-semibold">
          Position sizing
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          The largest short that stays inside both your loss budget at the stress move and your exit-liquidity limit.
        </p>
      </div>

      {caps.recommended !== null ? (
        <>
          <div className="flex flex-col gap-1 rounded-md bg-secondary p-4">
            <span className="text-xs text-muted-foreground">Maximum recommended short</span>
            <span className="font-mono text-3xl font-semibold tabular-nums md:text-4xl">{fmtMoney(caps.recommended, currency)}</span>
            <span className="text-sm text-muted-foreground">
              {caps.shares !== null ? `${fmtNum(caps.shares)} shares` : ''}
              {caps.pctNav !== null ? ` · ${fmtPct(caps.pctNav, 2)} of NAV` : ''}
              {caps.pctDenom !== null ? ` · ${fmtPct(caps.pctDenom, 3)} of ${caps.basis}` : ''}
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-4">
            <div className={cn('rounded-md border p-3', (caps.binding === 'loss' || caps.binding === 'both') && 'border-primary')}>
              <Stat
                label="Loss-budget cap"
                value={fmtMoney(caps.lossCap, currency)}
                sub={caps.binding === 'loss' || caps.binding === 'both' ? 'Binding constraint' : 'Not binding'}
              />
            </div>
            <div className={cn('rounded-md border p-3', (caps.binding === 'liquidity' || caps.binding === 'both') && 'border-primary')}>
              <Stat
                label="Liquidity cap"
                value={fmtMoney(caps.liquidityCap, currency)}
                sub={caps.binding === 'liquidity' || caps.binding === 'both' ? 'Binding constraint' : 'Not binding'}
              />
            </div>
          </dl>
          <p className="text-sm leading-relaxed">
            {caps.binding === 'loss'
              ? 'Your loss budget is the binding constraint: a larger short would lose more than your budget if the price rose by your stress move.'
              : caps.binding === 'liquidity'
                ? 'Exit liquidity is the binding constraint: a larger short could not be bought back within your exit days at your participation rate.'
                : 'Both constraints bind at the same size.'}{' '}
            <span className="text-muted-foreground">This is a cap derived from your own limits, not advice to trade at that size.</span>
          </p>
        </>
      ) : (
        <Missing keys={caps.missing} what="a recommended size" />
      )}

      {position ? (
        <div className="flex flex-col gap-3 border-t pt-5">
          <h3 className="text-sm font-semibold">Your current position</h3>
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Stat label="Position value" value={fmtMoney(position.value, currency)} />
            <Stat label="% of NAV" value={fmtPct(position.pctNav, 2)} />
            <Stat label={`% of ${position.basis ?? 'shares'}`} value={fmtPct(position.pctDenom, 3)} />
            <Stat label="Days to exit" value={analysis.daysToExit !== null ? fmtNum(analysis.daysToExit, 2) : '—'} />
          </dl>
          {caps.recommended !== null && position.value > caps.recommended ? (
            <p className="rounded-md border border-risk-high/50 bg-risk-high/10 p-3 text-sm">
              Your position is {fmtMoney(position.value - caps.recommended, currency)} larger than the recommended maximum.
            </p>
          ) : null}
        </div>
      ) : (
        <Missing keys={analysis.missingBySection.position} what="your position metrics" />
      )}
    </section>
  )
}

export function StressCard({ analysis, currency, stressMove }: { analysis: Analysis; currency: string; stressMove: number | null }) {
  const { stress, position, borrow, maxLossCcy, userStress } = analysis
  if (!stress || !position) {
    return (
      <section aria-labelledby="stress-heading" className="flex flex-col gap-4 rounded-lg border bg-card p-5 md:p-6">
        <h2 id="stress-heading" className="text-base font-semibold">
          Stress test
        </h2>
        <Missing keys={analysis.missingBySection.position.filter((k) => k !== 'nav')} what="stress losses" />
      </section>
    )
  }

  const rows = [...stress]
  if (userStress && !rows.some((r) => r.move === userStress.move)) rows.push(userStress)
  rows.sort((a, b) => a.move - b.move)

  const top = Math.max(150, (stressMove ?? 0) + 25)
  const chartData = Array.from({ length: Math.floor(top / 5) + 1 }, (_, i) => {
    const m = i * 5
    return { move: m, loss: position.value * (m / 100) + (borrow?.cost ?? 0) }
  })

  return (
    <section aria-labelledby="stress-heading" className="flex flex-col gap-5 rounded-lg border bg-card p-5 md:p-6">
      <div className="flex flex-col gap-1">
        <h2 id="stress-heading" className="text-base font-semibold">
          Stress test
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Loss on your current position if the price rises, before and after expected borrow cost
          {borrow ? '' : ' (borrow cost not included: enter borrow fee and holding period)'}.
        </p>
      </div>

      <div className="h-56 w-full" role="img" aria-label="Line chart of total loss against percentage price rise">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 8, right: 12, bottom: 4, left: 4 }}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="move"
              type="number"
              domain={[0, top]}
              tickFormatter={(v) => `+${v}%`}
              stroke="var(--muted-foreground)"
              fontSize={11}
              tickLine={false}
            />
            <YAxis
              tickFormatter={(v) => fmtMoney(v, currency, true)}
              stroke="var(--muted-foreground)"
              fontSize={11}
              tickLine={false}
              width={64}
            />
            <Tooltip
              contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 12 }}
              labelFormatter={(v) => `Price +${v}%`}
              formatter={(v) => [fmtMoney(Number(v), currency), 'Total loss']}
            />
            {maxLossCcy !== null ? (
              <ReferenceLine
                y={maxLossCcy}
                stroke="var(--risk-high)"
                strokeDasharray="5 4"
                label={{ value: 'Loss budget', fill: 'var(--risk-high)', fontSize: 11, position: 'insideTopLeft' }}
              />
            ) : null}
            {stressMove !== null ? <ReferenceLine x={stressMove} stroke="var(--muted-foreground)" strokeDasharray="2 4" /> : null}
            <Line type="linear" dataKey="loss" stroke="var(--primary)" strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-sm">
          <caption className="sr-only">Loss at each stress move</caption>
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th scope="col" className="py-2 pr-3 font-medium">Price rise</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">Price loss</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">% NAV</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">Incl. borrow</th>
              <th scope="col" className="py-2 text-right font-medium">% NAV</th>
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums">
            {rows.map((r) => {
              const over = maxLossCcy !== null && r.totalLoss > maxLossCcy
              return (
                <tr key={r.move} className={cn('border-b last:border-0', r === userStress && 'bg-secondary/60')}>
                  <th scope="row" className="py-2 pr-3 text-left font-normal">
                    +{fmtNum(r.move, r.move % 1 ? 1 : 0)}%{r === userStress ? <span className="ml-1 font-sans text-xs text-muted-foreground">yours</span> : null}
                  </th>
                  <td className="py-2 pr-3 text-right">{fmtMoney(r.priceLoss, currency)}</td>
                  <td className="py-2 pr-3 text-right">{fmtPct(r.priceLossPctNav, 2)}</td>
                  <td className={cn('py-2 pr-3 text-right', over && 'text-risk-high')}>{fmtMoney(r.totalLoss, currency)}</td>
                  <td className={cn('py-2 text-right', over && 'text-risk-high')}>{fmtPct(r.totalLossPctNav, 2)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {maxLossCcy !== null ? (
        <p className="text-xs text-muted-foreground">Red figures exceed your loss budget of {fmtMoney(maxLossCcy, currency)}.</p>
      ) : null}
    </section>
  )
}

export function BorrowCard({
  analysis,
  currency,
  holdingDays,
  targetDownside,
}: {
  analysis: Analysis
  currency: string
  holdingDays: string
  targetDownside: number | null
}) {
  const { borrow, breakEvenPct, target } = analysis
  return (
    <section aria-labelledby="borrow-heading" className="flex flex-col gap-4 rounded-lg border bg-card p-5 md:p-6">
      <h2 id="borrow-heading" className="text-base font-semibold">
        Borrow cost and break-even
      </h2>
      {borrow || breakEvenPct !== null ? (
        <dl className="grid grid-cols-2 gap-4">
          <Stat
            label={`Borrow cost over ${holdingDays || '—'} days`}
            value={borrow ? fmtMoney(borrow.cost, currency) : '—'}
            sub={borrow ? `${fmtPct(borrow.pctPosition, 2)} of position` : undefined}
          />
          <Stat label="Borrow cost per month" value={borrow ? fmtMoney(borrow.perMonth, currency) : '—'} />
          <Stat
            label="Break-even price fall"
            value={fmtPct(breakEvenPct, 2)}
            sub="Borrow plus transaction costs"
            emphasis
          />
          {target ? (
            <Stat
              label="Net gain at target"
              value={fmtMoney(target.gain, currency)}
              sub={target.ratio !== null ? `Reward-to-stress-loss ${fmtNum(target.ratio, 2)}x` : undefined}
            />
          ) : null}
        </dl>
      ) : (
        <Missing keys={analysis.missingBySection.borrow} what="borrow cost and break-even" />
      )}
      {breakEvenPct !== null && targetDownside !== null ? (
        <div className="flex flex-col gap-2">
          <div className="relative h-2 rounded-full bg-secondary" aria-hidden="true">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-risk-mid"
              style={{ width: `${Math.min(100, (breakEvenPct / Math.max(targetDownside, breakEvenPct)) * 100)}%` }}
            />
          </div>
          <p className="text-sm leading-relaxed">
            {breakEvenPct < targetDownside
              ? `Costs use up ${fmtPct((breakEvenPct / targetDownside) * 100, 0)} of your ${fmtPct(targetDownside, 0)} target downside.`
              : `Break-even fall of ${fmtPct(breakEvenPct, 2)} is at or above your ${fmtPct(targetDownside, 0)} target: the trade cannot pay at target.`}
          </p>
        </div>
      ) : null}
    </section>
  )
}

export function CatalystCard({ analysis, catalystDate }: { analysis: Analysis; catalystDate: string }) {
  const { catalyst } = analysis
  const has = catalyst.type && catalyst.type !== 'none'
  return (
    <section aria-labelledby="catalyst-heading" className="flex flex-col gap-3 rounded-lg border bg-card p-5 md:p-6">
      <h2 id="catalyst-heading" className="text-base font-semibold">
        Catalyst countdown
      </h2>
      {!has ? (
        <p className="text-sm text-muted-foreground">{catalyst.type === 'none' ? 'No known catalyst entered.' : 'No catalyst entered.'}</p>
      ) : catalyst.days === null ? (
        <p className="text-sm text-muted-foreground">{catalyst.type}: enter a date to start the countdown.</p>
      ) : (
        <div className="flex items-end gap-4">
          <p className="font-mono text-5xl font-semibold leading-none tabular-nums">
            {catalyst.past ? '—' : catalyst.days}
          </p>
          <div className="flex flex-col gap-0.5 pb-1 text-sm">
            <span className="font-medium">
              {catalyst.past ? `${catalyst.type} passed` : `days to ${catalyst.type.toLowerCase()}`}
            </span>
            <span className="text-muted-foreground">
              {fmtDate(catalystDate)} ·{' '}
              {catalyst.binary === true ? 'binary outcome' : catalyst.binary === false ? 'not binary' : 'binary unknown'}
            </span>
          </div>
        </div>
      )}
    </section>
  )
}
