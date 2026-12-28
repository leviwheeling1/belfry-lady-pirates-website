import { useRef, useEffect, useState } from 'react'
import { ArrowUpRight, ArrowLeft, ArrowRight } from 'lucide-react'
import {
  final,
  pretty,
  gameLink,
  gamesAt,
  other,
  tip,
  when,
  score,
  place,
  ordered,
  roster,
  type Data,
  type Game,
  type Player,
} from './lib/season'
import { Circle, LinkArrow, Wallpapers, SelectTabs } from './components/common'
import { TeamCover } from './components/TeamCover'
import { PlayerCard } from './Players'
import { photoSrc } from './lib/photos.mjs'
import { GameRows } from './Schedule'
import { Recent } from './Highlights'

function Match({ game, mode }: { game?: Game; mode: string }) {
  if (!game)
    return (
      <a className="match paper" href="/history">
        <div>
          <p className="eyebrow">1984 · State runner-up</p>
          <h2>Four games in Richmond</h2>
        </div>
        <Circle />
      </a>
    )
  const result = final(game)
  return (
    <a className="match paper" href={gameLink(game)}>
      <time dateTime={game.date}>
        {when(game.date, { month: 'short' })}
        <b>{game.date.slice(-2)}</b>
      </time>
      <div>
        <p className="eyebrow">
          {result ? 'Final' : mode === 'today' ? 'Today' : 'Next game'} · {place(game)}
        </p>
        <h2>
          <em>{game.site}</em> {other(game)}
        </h2>
        <span>
          {result
            ? game.status[0] + ' ' + score(game)
            : when(game.date, { weekday: 'long' }) + ' · ' + tip(game)}
        </span>
      </div>
      <Circle />
    </a>
  )
}

function ScoreStrip({ data, now }: { data: Data; now: number }) {
  const { featured, mode, last, results, next } = gamesAt(data.schedule, now)
  const adjacent = last?.id === featured?.id ? next : last
  const recent = results.slice(0, 5).reverse()
  return (
    <section className={'strip ' + mode} aria-label="Season at a glance">
      <Match game={featured} mode={mode} />
      {adjacent ? (
        <a className="latest" href={gameLink(adjacent)}>
          <span className="label">
            {final(adjacent) ? 'Last result' : 'Up next'} · {when(adjacent.date)}
          </span>
          {final(adjacent) ? (
            <strong>
              <b className={adjacent.status.startsWith('W') ? 'won' : ''}>{adjacent.status[0]}</b>{' '}
              {score(adjacent)}
            </strong>
          ) : (
            <strong>{tip(adjacent)}</strong>
          )}
          <span>
            {adjacent.site} {other(adjacent)}
          </span>
          <ArrowUpRight size={20} />
        </a>
      ) : (
        <a className="latest" href="/schedule">
          <span className="label">{pretty(data.season)}</span>
          <strong>Schedule</strong>
          <ArrowUpRight size={20} />
        </a>
      )}
      <a className="record" href="/stats">
        <span className="label">{pretty(data.season)} · Overall</span>
        <strong>{pretty(data.record)}</strong>
        {recent.length > 0 && (
          <span className="streak" aria-label={'Last ' + recent.length + ' results'}>
            {recent.map((g) => (
              <i key={g.id} className={g.status.startsWith('W') ? 'w' : ''}>
                {g.status[0]}
              </i>
            ))}
          </span>
        )}
        <ArrowUpRight size={20} />
      </a>
    </section>
  )
}

function Poster({ data, now }: { data: Data; now: number }) {
  const ref = useRef<HTMLElement>(null)
  const { mode, last, featured } = gamesAt(data.schedule, now)
  useEffect(() => {
    const el = ref.current!
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    function update() {
      frame = 0
      const y = Math.max(0, Math.min(window.scrollY, el.clientHeight))
      el.style.setProperty('--offset', mq.matches ? '0px' : y * 0.13 + 'px')
    }
    function move() {
      if (!frame && window.scrollY < el.clientHeight + 240 && !mq.matches)
        frame = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', move, { passive: true })
    mq.addEventListener?.('change', update)
    return () => {
      window.removeEventListener('scroll', move)
      mq.removeEventListener?.('change', update)
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [])
  const win = mode === 'final' && last?.status.startsWith('W')
  return (
    <>
      <section ref={ref} className={'poster ' + mode + (win ? ' win' : '')}>
        <div className="art" aria-hidden="true">
          <img
            className="arena"
            width="1942"
            height="809"
            src="/images/arena.webp"
            alt=""
            fetchPriority="high"
          />
          <div className="shade" />
        </div>
        <TeamCover data={data} now={now}>
          <div className="mastArt">
            <h1>
              <img
                className="wordmark"
                width="1090"
                height="779"
                src="/images/team-mark.svg"
                fetchPriority="high"
                alt="Belfry Lady Pirates Basketball"
              />
            </h1>
            <div className="coverActions">
              {featured && (mode === 'today' || mode === 'final') ? (
                <a className="slashButton" href={gameLink(featured)}>
                  {mode === 'today'
                    ? 'Today · ' + tip(featured)
                    : (win ? 'Win ' : 'Final ') + score(featured)}{' '}
                  <ArrowUpRight />
                </a>
              ) : (
                <a className="slashButton" href="/schedule">
                  Schedule <ArrowRight />
                </a>
              )}
              <a className="slashButton ghost" href="/team">
                Roster <ArrowRight />
              </a>
            </div>
          </div>
          <Wallpapers />
        </TeamCover>
      </section>
      <ScoreStrip data={data} now={now} />
      {data.announcement && <p className="notice pad">{data.announcement}</p>}
    </>
  )
}

function Lineup({ data }: { data: Data }) {
  const people = roster(data)
  const carousel = useRef<HTMLDivElement>(null)
  const [bounds, disable] = useState([true, false])
  function limits() {
    const el = carousel.current!
    disable([el.scrollLeft < 5, el.scrollLeft + el.clientWidth >= el.scrollWidth - 5])
  }
  function shift(sign: number) {
    const el = carousel.current!
    const delta = el.children[1].getBoundingClientRect().left - el.children[0].getBoundingClientRect().left
    el.scrollBy({
      left: sign * delta,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }
  useEffect(() => {
    limits()
    window.addEventListener('resize', limits)
    return () => window.removeEventListener('resize', limits)
  }, [people.length])
  return (
    <section className="lineup pad reveal">
      <div className="sectionHead">
        <h2>Meet the team</h2>
        <div className="actions">
          <LinkArrow to="/team">All players</LinkArrow>
          {people.length > 1 && (
            <div className="pager">
              <button
                disabled={bounds[0]}
                className="circle"
                aria-label="Previous player"
                onClick={() => shift(-1)}
              >
                <ArrowLeft />
              </button>
              <button
                disabled={bounds[1]}
                className="circle"
                aria-label="Next player"
                onClick={() => shift(1)}
              >
                <ArrowRight />
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="rail" ref={carousel} onScroll={limits}>
        {(ordered(people, 'PPG') as Player[]).map((p) => (
          <PlayerCard lineup season={data.season} player={p} key={p.id} />
        ))}
      </div>
    </section>
  )
}
function Fixtures({ data, now }: { data: Data; now: number }) {
  const { scheduled, today, results } = gamesAt(data.schedule, now)
  const [tab, choose] = useState('Upcoming')
  if (!scheduled.length && !results.length) return null
  const showUpcoming = scheduled.length > 0 && (tab === 'Upcoming' || !results.length)
  return (
    <section className="paper pad block fixtures">
      <div className="sectionHead">
        <h2>Schedule</h2>
        {scheduled.length > 0 && results.length > 0 && (
          <SelectTabs values={['Upcoming', 'Results']} active={tab} set={choose} />
        )}
      </div>
      <GameRows games={(showUpcoming ? scheduled : results).slice(0, 4)} today={today} />
      <LinkArrow to="/schedule">Full schedule</LinkArrow>
    </section>
  )
}

export function Home({ data, now }: { data: Data; now: number }) {
  return (
    <>
      <Poster data={data} now={now} />
      <Recent clips={data.highlights ?? []} />
      <Lineup data={data} />
      <Fixtures data={data} now={now} />
      <a className="legacy pad" href="/history?season=1984#replay">
        <div className="reveal">
          <p className="eyebrow">1984 · State runner-up</p>
          <h2>
            31 seconds
            <br />
            to play.
          </h2>
          <span className="go">
            Relive the first round <ArrowRight />
          </span>
        </div>
        <img
          alt="A Belfry player lines up a shot during the 2026–27 season."
          loading="lazy"
          width="2048"
          height="1293"
          src={photoSrc('/images/at-the-line.jpg')}
        />
      </a>
    </>
  )
}
