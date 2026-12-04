import Link from "next/link"
import { ChevronRight } from "lucide-react"
import type { Content } from "@/types"
import { ContentCard } from "./ContentCard"

export interface RowSectionProps {
  title: string
  contents: Content[]
  href?: string
  subtitle?: string
}

/**
 * Horizontal content rail. Mirrors NETFLY's collection rows: a title, an
 * optional "more" target, and shallow video cards.
 */
export function RowSection({ title, contents, href, subtitle }: RowSectionProps) {
  if (contents.length === 0) return null

  return (
    <section className="mb-10">
      <div className="mb-4 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-text">{title}</h2>
          {subtitle && <p className="text-xs text-text-muted mt-0.5">{subtitle}</p>}
        </div>
        {href && (
          <Link href={href} className="flex items-center gap-1 text-xs font-medium text-red-400 hover:text-red-300">
            See more <ChevronRight size={15} />
          </Link>
        )}
      </div>
      <div className="flex gap-3 sm:gap-4 overflow-x-auto row-scroll pb-2 no-scrollbar">
        {contents.map((content) => (
          <ContentCard key={content.id} content={content} />
        ))}
      </div>
    </section>
  )
}
