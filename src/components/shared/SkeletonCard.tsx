export default function SkeletonCard() {
  return (
    <div className="superficie p-4 overflow-hidden">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="h-2.5 w-20 rounded skeleton-shimmer mb-2.5" />
          <div className="h-6 w-28 rounded skeleton-shimmer mb-2" />
          <div className="h-2 w-16 rounded skeleton-shimmer" />
        </div>
        <div className="h-7 w-7 rounded-lg skeleton-shimmer shrink-0" />
      </div>
    </div>
  )
}
