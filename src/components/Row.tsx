import { useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'

export function Row({
  title,
  href,
  children,
}: {
  title: string
  href?: string
  children: ReactNode
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const [canLeft, setCanLeft] = useState(false)
  const [canRight, setCanRight] = useState(true)

  const update = () => {
    const el = scroller.current
    if (!el) return
    setCanLeft(el.scrollLeft > 8)
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8)
  }

  const nudge = (direction: 1 | -1) => {
    const el = scroller.current
    if (!el) return
    el.scrollBy({ left: direction * Math.round(el.clientWidth * 0.85), behavior: 'smooth' })
  }

  return (
    <section className="group/row relative">
      <div className="mb-3 flex items-end justify-between px-4 md:px-10">
        {href ? (
          <Link to={href} className="group/title inline-flex items-center gap-2">
            <h2 className="font-display text-2xl tracking-tight text-white md:text-[28px]">{title}</h2>
            <ChevronRight
              size={18}
              className="mt-1 text-accent opacity-0 transition group-hover/title:translate-x-0.5 group-hover/title:opacity-100"
            />
          </Link>
        ) : (
          <h2 className="font-display text-2xl tracking-tight text-white md:text-[28px]">{title}</h2>
        )}
      </div>

      <div className="relative">
        <div
          ref={scroller}
          onScroll={update}
          className="no-scrollbar flex gap-3 overflow-x-auto scroll-smooth px-4 pb-2 md:gap-4 md:px-10"
        >
          {children}
        </div>

        {canLeft ? (
          <button
            type="button"
            aria-label="Scroll left"
            onClick={() => nudge(-1)}
            className="absolute left-1 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/70 text-white opacity-0 backdrop-blur transition group-hover/row:opacity-100 hover:bg-black md:flex"
          >
            <ChevronLeft size={20} />
          </button>
        ) : null}

        {canRight ? (
          <button
            type="button"
            aria-label="Scroll right"
            onClick={() => nudge(1)}
            className="absolute right-1 top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/15 bg-black/70 text-white opacity-0 backdrop-blur transition group-hover/row:opacity-100 hover:bg-black md:flex"
          >
            <ChevronRight size={20} />
          </button>
        ) : null}
      </div>
    </section>
  )
}
