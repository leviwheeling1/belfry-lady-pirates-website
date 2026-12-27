import { useRef, useState, type KeyboardEvent } from 'react'
import { ArrowUpRight, Search, X } from 'lucide-react'
import { gamesAt, gameLink, other, when, type Data } from '../lib/season'
import { findTeam } from '../lib/search'
import { Modal } from './common'

export function Finder({ data, now, close }: { data: Data; now: number; close: () => void }) {
  const [query, set] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const { next, last } = gamesAt(data.schedule, now)
  const search = Boolean(query.trim())
  const hits = search
    ? findTeam(data, query)
    : [
        ...[next, last].filter(Boolean).map((g) => ({
          title: 'Belfry ' + g.site + ' ' + other(g),
          subtitle: (g === next ? 'Next game' : 'Last result') + ' · ' + when(g.date),
          href: gameLink(g),
          number: null,
        })),
        { title: 'Roster', subtitle: 'All players', href: '/team', number: null },
        { title: '1984', subtitle: 'State tournament', href: '/history', number: null },
      ]
  function keys(e: KeyboardEvent) {
    const links = Array.from(list.current?.querySelectorAll('a') || [])
    const target = e.target as HTMLElement
    if (!links.length || (target !== field.current && target.tagName !== 'A')) return
    if (e.key === 'Enter' && target === field.current && !e.nativeEvent.isComposing) {
      e.preventDefault()
      links[0].click()
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const i = links.indexOf(target as HTMLAnchorElement)
    const next = e.key === 'ArrowDown' ? i + 1 : i === -1 ? links.length - 1 : i - 1
    ;(links[next] ?? field.current)?.focus()
  }
  return (
    <Modal className="finder" label="Search Lady Pirates" close={close}>
      <div className="finderPanel" onKeyDown={keys}>
        <div className="finderHead">
          <Search size={23} />
          <input
            ref={field}
            type="search"
            autoFocus
            value={query}
            placeholder="Player, game or year"
            aria-label="Player, game or year"
            onChange={(e) => {
              set(e.target.value)
              if (list.current) list.current.scrollTop = 0
            }}
          />
          <button className="circle" type="button" onClick={close} aria-label="Close search">
            <X />
          </button>
        </div>
        <div className="finderList" ref={list}>
          <p className="label" role="status">
            {search
              ? hits.length
                ? hits.length + (hits.length === 1 ? ' result' : ' results')
                : 'No matches'
              : 'Quick links'}
          </p>
          {hits.map((hit) => (
            <a href={hit.href} key={hit.href + hit.title} onClick={close}>
              {hit.number != null && <b>#{hit.number}</b>}
              <div>
                {hit.title}
                <small>{hit.subtitle}</small>
              </div>
              <ArrowUpRight size={19} />
            </a>
          ))}
        </div>
      </div>
    </Modal>
  )
}
