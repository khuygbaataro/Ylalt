export default function Loading() {
  return (
    <div role="status" className="grid gap-3">
      <span className="sr-only">Ачаалж байна</span>
      <div aria-hidden className="h-10 w-48 animate-pulse rounded-box bg-line" />
      {[0, 1, 2].map((i) => <div key={i} aria-hidden className="h-28 animate-pulse rounded-box bg-line/60" />)}
    </div>
  );
}
