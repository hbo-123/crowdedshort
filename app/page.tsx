import { CrowdedShortApp } from '@/components/crowded-short/app'
import { Methodology } from '@/components/crowded-short/methodology'

export default function Page() {
  return (
    <div className="min-h-dvh">
      <header className="border-b">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 md:flex-row md:items-end md:justify-between md:px-8 md:py-8">
          <div className="flex flex-col gap-1.5">
            <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">
              Crowded Short<span className="text-primary">?</span>
            </h1>
            <p className="max-w-2xl leading-relaxed text-pretty text-muted-foreground">
              Short-squeeze and borrow-risk checker. How dangerous is this short&apos;s positioning, how much could a price jump
              cost, and what is the largest position your own limits allow?
            </p>
          </div>
          <nav aria-label="Page" className="flex items-center gap-4 text-sm">
            <a href="#methodology" className="text-primary underline-offset-4 hover:underline">
              Methodology
            </a>
            <span className="rounded-full border px-3 py-1 text-xs text-muted-foreground">Not investment advice</span>
          </nav>
        </div>
      </header>
      <main className="mx-auto flex max-w-7xl flex-col gap-12 px-4 py-8 md:px-8">
        <CrowdedShortApp />
        <Methodology />
      </main>
      <footer className="border-t">
        <p className="mx-auto max-w-7xl px-4 py-6 text-xs leading-relaxed text-muted-foreground md:px-8">
          Short interest data © FINRA, used under its terms. Shares outstanding from SEC EDGAR. The risk score is triage for
          comparison, not a probability of a squeeze. Not investment advice.
        </p>
      </footer>
    </div>
  )
}
