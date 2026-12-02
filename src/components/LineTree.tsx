// The line browser. Renders renderLines() output as a printed variation list:
// one ruled row per move, indented by depth, the user's moves in ink and the
// opponent's muted, the selected row marked by a forest rule on its left edge.
// Set as serif text, never mono. Nodes with more than one continuation get a
// chevron.
import { useEffect, useMemo, useState } from 'react'
import type { JSX } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import type { LineRender } from '../lib/tree'

export function LineTree({
  lines,
  onSelect,
  selectedPath = [],
}: {
  lines: LineRender[]
  onSelect: (path: string[]) => void
  selectedPath?: string[]
}): JSX.Element {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())

  const rows = useMemo(() => {
    const out: Row[] = []
    const walk = (nodes: LineRender[], parent: string[]) => {
      for (const node of nodes) {
        const path = [...parent, node.san]
        const key = path.join(' ')
        const open = !collapsed.has(key)
        out.push({ node, path, hasKids: node.children.length > 1, open })
        if (open && node.children.length) walk(node.children, path)
      }
    }
    walk(lines, [])
    return out
  }, [lines, collapsed])

  // Following the drill should never hide the line you are looking at: if the
  // selection moves into a collapsed branch, open just enough of it.
  useEffect(() => {
    if (!selectedPath.length) return
    setCollapsed((prev) => {
      let changed = false
      const next = new Set(prev)
      for (let i = 1; i <= selectedPath.length; i++) {
        if (next.delete(selectedPath.slice(0, i).join(' '))) changed = true
      }
      return changed ? next : prev
    })
  }, [selectedPath])

  const toggle = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  if (!lines.length) {
    return <p className="py-6 font-serif text-[14px] text-ink-3 italic">No lines yet.</p>
  }

  return (
    <div className="notation leading-none select-none">
      <div className="flex flex-col">
        {rows.map(({ node, path, hasKids, open }) => {
          const ply = path.length - 1
          const moveNo = Math.floor(ply / 2) + 1
          const exact = samePath(path, selectedPath)
          const onPath = exact || isPrefix(path, selectedPath)
          const key = path.join(' ')

          return (
            <div
              key={key}
              className={`group flex h-[30px] items-center gap-1 border-b border-l-2 border-b-rule pr-2 last:border-b-0 ${
                exact ? 'border-l-forest' : 'border-l-transparent'
              }`}
              style={{ paddingLeft: 6 + node.depth * 16 }}
            >
              {hasKids ? (
                <button
                  type="button"
                  onClick={() => toggle(key)}
                  aria-label={open ? `Collapse after ${node.san}` : `Expand after ${node.san}`}
                  aria-expanded={open}
                  className="grid size-4 shrink-0 cursor-pointer place-items-center text-ink-4 hover:text-ink"
                >
                  {open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
                </button>
              ) : (
                <span className="size-4 shrink-0" />
              )}

              <button
                type="button"
                onClick={() => onSelect(path)}
                aria-current={exact ? 'true' : undefined}
                className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
              >
                <span
                  className={`notation-no inline-block w-[22px] shrink-0 text-right transition-colors group-hover:text-forest ${
                    onPath ? 'text-ink-3' : ''
                  }`}
                >
                  {ply % 2 === 0 ? `${moveNo}.` : ''}
                </span>
                <span
                  className={`text-[14.5px] ${
                    exact ? 'text-forest' : node.userMove ? 'text-ink' : 'text-ink-3'
                  } ${node.userMove ? 'font-semibold' : 'font-normal'}`}
                >
                  {node.san}
                </span>
                {node.terminal && (
                  <span title="end of line" className="ml-auto shrink-0 text-[13px] text-ink-4 italic">
                    <span aria-hidden="true">—</span>
                    <span className="sr-only">end of line</span>
                  </span>
                )}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

interface Row {
  node: LineRender
  path: string[]
  hasKids: boolean
  open: boolean
}

const samePath = (a: string[], b: string[]) =>
  a.length === b.length && a.every((san, i) => san === b[i])

const isPrefix = (prefix: string[], of: string[]) =>
  prefix.length < of.length && prefix.every((san, i) => san === of[i])
