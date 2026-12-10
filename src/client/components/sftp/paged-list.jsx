export const dockRowHeight = 21
export const rowHeight = 36 // 32px row + 4px margin
const overscan = 5

export default function PagedList ({ list, renderItem, containerHeight, scrollTop, hasParent, compact = false }) {
  const height = compact ? dockRowHeight : rowHeight
  const offset = scrollTop - (hasParent ? height : 0)
  const start = Math.min(list.length, Math.max(0, Math.floor(offset / height) - overscan))
  const end = Math.min(list.length, Math.max(start, Math.ceil((offset + containerHeight) / height) + overscan + 1))
  return (
    <div>
      <div style={{ height: start * height }} />
      {list.slice(start, end).map((item, index) => renderItem(item, start + index))}
      <div style={{ height: (list.length - end) * height }} />
    </div>
  )
}
