import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { type Data, dateET, playerLink, roster } from '../lib/season'
import { teamPhoto, photoOrder, photoSrc } from '../lib/photos.mjs'
import { useSwipe } from '../lib/useSwipe'

const seconds = 7
function rotation(data: Data) {
  const active = roster(data)
  const ids = [...new Set([...photoOrder, ...active.map((p) => p.id)])]
  return ids.flatMap((id) => {
    const player = active.find((p) => p.id === id)
    if (!player) return []
    const art = teamPhoto(data.season, player.id)
    if (!player.photo && !art) return []
    return [
      {
        player,
        image: player.photo || photoSrc(art!.feature),
        small: player.photo || photoSrc(art!.small),
        shot: player.photo ? 'custom' : art?.game || 'studio',
      },
    ]
  })
}

export function TeamCover({ data, now, children }: { data: Data; now: number; children: ReactNode }) {
  const lineup = rotation(data)
  // New visits share a local opening player for the day. An in-progress visit
  // keeps its position on scores refresh, including while paused.
  const [id, select] = useState(() => {
    if (!lineup.length) return ''
    const days = (Date.parse(dateET(now)) - Date.UTC(2026, 11, 26)) / 86400000
    return lineup.at(days % lineup.length)!.player.id
  })
  const [outgoing, fade] = useState('')
  const [playing, play] = useState(false)
  const [inView, setInView] = useState(true)
  const deck = useRef<HTMLDivElement>(null)
  const count = lineup.length
  const index = Math.max(
    0,
    lineup.findIndex((item) => item.player.id === id),
  )
  const prior = lineup.findIndex((item) => item.player.id === outgoing)
  const current = lineup[index]
  const previous = lineup[(index + count - 1) % count]
  const next = lineup[(index + 1) % count]
  const nextWing = count >= 3 ? lineup[(index + 2) % count].small : ''
  function change(direction: number) {
    if (count < 2) return
    play(false)
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) fade(current.player.id)
    select((direction > 0 ? next : previous).player.id)
  }
  const swipe = useSwipe(change)

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => {
      if (preference.matches) fade('')
      play(!preference.matches)
    }
    sync()
    preference.addEventListener?.('change', sync)
    const observer =
      window.IntersectionObserver &&
      new window.IntersectionObserver(([entry]) => setInView(entry.isIntersecting))
    observer?.observe(deck.current!)
    return () => {
      preference.removeEventListener?.('change', sync)
      observer?.disconnect()
    }
  }, [])
  useEffect(() => {
    if (!playing || !inView || count < 2) return
    // Warm only the next lead. Leave the rest of the action photos off the network.
    const prefetch = window.setTimeout(() => {
      if (document.hidden) return
      for (const url of [next.image, nextWing]) {
        if (!url) continue
        const image = new window.Image()
        image.fetchPriority = 'low'
        image.src = url
      }
    }, 2200)
    const clock = window.setInterval(() => {
      if (
        document.hidden ||
        document.querySelector('dialog[open]') ||
        deck.current?.querySelector('.featureName:is(:hover, :focus)')
      )
        return
      fade(current.player.id)
      select(next.player.id)
    }, seconds * 1000)
    return () => {
      window.clearTimeout(prefetch)
      window.clearInterval(clock)
    }
  }, [playing, inView, current?.player.id, next?.player.id, next?.image, nextWing, count])

  return (
    <div ref={deck} className={'coverDeck' + (current ? ' withPlayers' : '')} {...swipe}>
      {current && (
        <div className="coverPhotos" aria-hidden="true">
          {[index, prior].map((position, layer) => {
            if (position < 0 || (layer && position === index)) return null
            const item = lineup[position]
            return (
              <div
                key={item.player.id}
                className={'photoFrame' + (layer ? ' leaving' : '')}
                data-shot={item.shot}
                onAnimationEnd={layer ? () => fade('') : undefined}
              >
                {count >= 3 && (
                  <>
                    <img className="wing wingLeft" src={lineup.at(position - 1)!.small} alt="" />
                    <img className="wing wingRight" src={lineup[(position + 1) % count].small} alt="" />
                  </>
                )}
                <img className="lead" src={item.image} alt="" fetchPriority="high" />
              </div>
            )
          })}
        </div>
      )}
      {children}
      {current && (
        <div
          className="featureControls"
          role="group"
          aria-label="Featured players"
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault()
              change(e.key === 'ArrowRight' ? 1 : -1)
            }
          }}
        >
          {count > 1 && (
            <button aria-label="Previous featured player" onClick={() => change(-1)}>
              <ChevronLeft />
            </button>
          )}
          <div aria-live={playing ? 'off' : 'polite'} aria-atomic="true">
            <a href={playerLink(current.player)} className="featureName">
              {current.player.PLAYER} <ArrowUpRight size={16} />
            </a>
          </div>
          {count > 1 && (
            <>
              <button aria-label="Next featured player" onClick={() => change(1)}>
                <ChevronRight />
              </button>
              <button
                className="autoPlay"
                aria-label={playing ? 'Pause player rotation' : 'Start player rotation'}
                onClick={() => play(!playing)}
              >
                {playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
