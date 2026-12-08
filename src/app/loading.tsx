/** Shown instantly while a page loads, so a tap never feels ignored. */
export default function Loading() {
  return (
    <div className="flex animate-pulse flex-col gap-5" aria-busy="true" aria-label="Loading">
      <div className="h-4 w-28 rounded bg-surface" />
      <div className="h-[230px] rounded-3xl bg-surface md:h-[300px]" />
      <div className="h-24 rounded-2xl bg-surface" />
      <div className="h-16 rounded-2xl bg-surface" />
    </div>
  )
}
