import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Play, Pause, RotateCcw, Search, Star } from 'lucide-react'
import { ScoreDigits } from './components/ScoreDigits'
import { archivePath, pastSeason } from './lib/results.mjs'
import { Recent } from './Highlights'
import { Heading, SelectTabs, External, LinkArrow } from './components/common'
import { finalists, years, late, quarters, games, players, regional } from './lib/archive'
import { playerLink, type Story, type Data } from './lib/season'

function Replay({ round }: { round: number }) {
  const [step, show] = useState(0)
  const [running, play] = useState(false)
  const log = round === 0 ? late : quarters
  const [time, belfry, opponent, text] = log[step]
  const end = step === log.length - 1
  function seek(i: number) {
    play(false)
    show(i)
  }
  useEffect(() => {
    if (!running) return
    const timer = window.setTimeout(
      () => {
        show(step + 1)
        if (step + 1 === log.length - 1) play(false)
      },
      Math.max(3700, text.length * 63),
    )
    const pause = () => {
      if (document.hidden || document.querySelector('dialog[open]')) play(false)
    }
    document.addEventListener('visibilitychange', pause)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', pause)
    }
  }, [running, step, log, text])
  return (
    <div className="replay" id="replay">
      <div className="scoreboard">
        <div className="scoreLabels">
          <span>Belfry</span>
          <span>{round === 0 ? '4th' : 'Period'}</span>
          <span>{round === 0 ? 'Southern' : 'Marshall Co.'}</span>
        </div>
        <div key={step} className="scoreClock">
          <strong>
            <ScoreDigits text={belfry} />
          </strong>
          <b>
            <ScoreDigits text={time} />
          </b>
          <strong>
            <ScoreDigits text={opponent} />
          </strong>
        </div>
        <div className="scoreBulbs">
          {log.map((s, i) => (
            <button
              key={i}
              onClick={() => seek(i)}
              className={step >= i ? 'lit' : ''}
              aria-label={'Go to ' + s[0]}
              aria-current={step === i ? 'step' : undefined}
            />
          ))}
        </div>
      </div>
      <p className="bodyText" aria-live="polite" aria-atomic="true">
        {time} · {text}
      </p>
      <div className="spread playback">
        <button
          aria-label="Previous moment"
          className="circle"
          disabled={step === 0}
          onClick={() => seek(step - 1)}
        >
          <ArrowLeft />
        </button>
        {!end && (
          <button
            className="go"
            aria-label={running ? 'Pause replay' : 'Play replay'}
            onClick={() => play(!running)}
          >
            {running ? (
              <>
                <Pause size={16} fill="currentColor" />
                Pause
              </>
            ) : (
              <>
                <Play size={16} fill="currentColor" />
                Play
              </>
            )}
          </button>
        )}
        <button
          className="go"
          onClick={() => {
            if (end) {
              show(0)
              play(true)
            } else seek(step + 1)
          }}
        >
          {end ? (
            <>
              Replay <RotateCcw />
            </>
          ) : (
            <>
              {round === 0 ? 'Next play' : 'Next quarter'}
              <ArrowRight />
            </>
          )}
        </button>
      </div>
    </div>
  )
}

function Roster84({ search = '' }: { search?: string }) {
  return (
    <section className="roster84">
      <h3>1984 · State final</h3>
      {finalists
        .filter(([n, name]) => (n + ' ' + name).toLowerCase().includes(search))
        .map(([n, name, line]) => (
          <div key={n}>
            <small>#{n}</small>
            <b>{name}</b>
            <span>{line}</span>
          </div>
        ))}
      <External href={games[1984][3][3]}>KHSAA roster and box score</External>
    </section>
  )
}
function tournamentResult(score: string) {
  const [belfry, opponent] = score.split('–').map(Number)
  return (belfry > opponent ? 'W ' : 'L ') + score
}
function Tournament({ year, round, select }: { year: number; round: number; select: (i: number) => void }) {
  const list = games[year]
  const [title, name, , source, copy] = list[round]
  return (
    <>
      <section className="tournament" key={year}>
        <div className="stageList">
          <p className="eyebrow">State tournament</p>
          <h2>{year}</h2>
          {year === 1984 && <p>32–4 · State runner-up</p>}
          {list.map(([roundName, opponent, score], index) => (
            <button
              key={roundName}
              disabled={list.length === 1}
              aria-pressed={round === index}
              onClick={() => select(index)}
            >
              <span>
                <small>{roundName}</small>
                {opponent}
              </span>
              <strong>{tournamentResult(score)}</strong>
              {list.length > 1 && <ArrowRight size={17} />}
            </button>
          ))}
        </div>
        <div key={round} className="archiveGame">
          <p className="eyebrow">
            {year === 1984 ? ['Mar 22', 'Mar 23', 'Mar 24', 'Mar 24'][round] + ' · Richmond, KY' : title}
          </p>
          <h3>vs {name}</h3>
          {copy && <p className="bodyText">{copy}</p>}
          {year === 1984 && [0, 3].includes(round) && <Replay round={round} />}
          <External href={source}>Original score sheet</External>
          {year === 2010 && (
            <External href="https://khsaa.org/basketball/girls/sweet16/2010/region15roster.pdf">
              Tournament roster
            </External>
          )}
        </div>
      </section>
      {year === 1984 && (
        <details>
          <summary>Championship roster</summary>
          <Roster84 />
        </details>
      )}
    </>
  )
}
function Stories({ items }: { items: Story[] }) {
  return (
    <div className="stories">
      {items.map((s) => (
        <article key={s.id}>
          {s.photo && <img src={s.photo} alt="" loading="lazy" />}
          <div>
            <p className="eyebrow">{s.year}</p>
            <h3>{s.title}</h3>
            <p className="bodyText">{s.body}</p>
            {s.source && <External href={s.source}>Source</External>}
          </div>
        </article>
      ))}
    </div>
  )
}
const archiveTabs = ['Seasons', 'Players', 'Records']
export function History({ data }: { data: Data }) {
  const [view, change] = useState('Seasons')
  const [year, set] = useState(1984)
  const [round, select] = useState(0)
  const [decade, filter] = useState('All years')
  const [term, type] = useState('')
  const [ready, enable] = useState(false)
  const extra = data.stories.map((s) => s.year)
  const archive = (data.highlights ?? []).filter((h) => h.season && h.season < data.season.replace('–', '-'))
  const endYear = (season: string) => Number(season.slice(0, 4)) + 1
  const videos = archive.filter((h) => endYear(h.season) === year)
  const seasons = [
    ...new Set([...years, ...extra, endYear(pastSeason), ...archive.map((h) => endYear(h.season))]),
  ].sort((a, b) => a - b)
  const decades = ['All years', ...new Set(seasons.map((y) => Math.floor(y / 10) * 10 + 's'))]
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const y = Number(params.get('season')) || 1984
    const r = Number(params.get('round'))
    if (seasons.includes(y)) {
      set(y)
      if (games[y]?.[r]) select(r)
    }
    const tab = params.get('view') || ''
    if (archiveTabs.includes(tab)) change(tab)
    type(params.get('q') || '')
    if (
      (params.has('season') || params.has('round')) &&
      seasons.includes(y) &&
      history.state?.scrollY == null
    ) {
      const target = location.hash === '#replay' ? '#replay' : games[y] ? '.archiveGame' : '.seasonArchive'
      requestAnimationFrame(() => document.querySelector(target)?.scrollIntoView({ block: 'start' }))
    }
    const d = params.get('decade')
    if (d && decades.includes(d) && d.slice(0, 3) === String(y).slice(0, 3)) filter(d)
    enable(true)
  }, [])
  useEffect(() => {
    if (!ready) return
    const params = new URLSearchParams()
    if (year !== 1984) params.set('season', String(year))
    if (round) params.set('round', String(round))
    if (view !== 'Seasons') params.set('view', view)
    if (decade !== 'All years') params.set('decade', decade)
    if (term) params.set('q', term)
    const hash =
      location.hash === '#replay' && view === 'Seasons' && year === 1984 && [0, 3].includes(round)
        ? '#replay'
        : ''
    history.replaceState(history.state, '', '/history' + (params.size ? '?' + params : '') + hash)
  }, [ready, year, round, view, term, decade])
  function choose(y: number, scroll = false) {
    set(y)
    select(0)
    if (scroll)
      requestAnimationFrame(() => {
        const el = document.querySelector(games[y] ? '.tournament' : '.seasonArchive')
        el?.scrollIntoView({
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
          block: 'start',
        })
      })
  }
  const showYear = (y: number) => decade === 'All years' || String(y).slice(0, 3) === decade.slice(0, 3)
  const q = term.trim().toLowerCase().replace('#', '')
  const isSeason = (season: string) =>
    [season.replace('–', '-'), season.slice(0, 4), String(Number(season.slice(0, 4)) + 1)].includes(
      q.replace('–', '-'),
    )
  const current = data.players.filter(
    (p) => isSeason(data.season) || ((p.NUMBER || '') + ' ' + p.PLAYER).toLowerCase().includes(q),
  )
  const old = players.filter((p) => isSeason(p.season) || (p.season + ' ' + p.body).toLowerCase().includes(q))
  const match84 = q === '1984' || finalists.some(([n, name]) => (n + ' ' + name).toLowerCase().includes(q))
  const stories = data.stories.filter((s) => s.year === year)
  return (
    <div className="page pad archive">
      <div className="archiveSky">
        <Heading label="Belfry High School" title="History">
          <SelectTabs values={archiveTabs} active={view} set={change} />
        </Heading>
        {view === 'Seasons' && years.some(showYear) && (
          <nav className="banners" aria-label="Tournament years">
            {years.filter(showYear).map((y) => (
              <button key={y} className="banner" aria-pressed={year === y} onClick={() => choose(y, true)}>
                <div>
                  <Star size={14} fill="currentColor" />
                  <span>Region 15</span>
                  <strong>{y}</strong>
                  <span>Champions</span>
                </div>
              </button>
            ))}
          </nav>
        )}
      </div>
      {view === 'Seasons' && (
        <>
          <div className="spread filterYears">
            <External href={regional}>Region 15 champions</External>
            <select
              aria-label="Decade"
              value={decade}
              onChange={(e) => {
                const d = e.target.value
                filter(d)
                if (d !== 'All years') choose(seasons.find((y) => String(y).startsWith(d.slice(0, 3)))!)
              }}
            >
              {decades.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </div>
          {seasons.some((y) => showYear(y) && !years.includes(y)) && (
            <div className="moreYears">
              <span>More seasons</span>
              {seasons
                .filter((y) => showYear(y) && !years.includes(y))
                .map((y) => (
                  <button key={y} aria-pressed={year === y} onClick={() => choose(y, true)}>
                    {y}
                  </button>
                ))}
            </div>
          )}
          {games[year] && <Tournament year={year} round={round} select={select} />}
          <div className="seasonArchive">
            {videos.length > 0 && <Recent key={year} clips={videos} team season={videos[0].season} />}
            {year === endYear(pastSeason) && <LinkArrow to={archivePath}>All 2025–26 results</LinkArrow>}
            <Stories items={stories} />
          </div>
        </>
      )}
      {view === 'Players' && (
        <>
          <label className="search archiveSearch">
            <Search size={18} />
            <input
              type="search"
              value={term}
              onChange={(e) => type(e.target.value)}
              placeholder="Player, year or number"
              aria-label="Find a player, year or number"
            />
          </label>
          {match84 && <Roster84 search={q === '1984' ? '' : q} />}
          <div className="archivePlayers">
            {old.map((p) => (
              <article key={p.season}>
                <h3>{p.season}</h3>
                <p>{p.body}</p>
                <External href={p.source}>KHSAA</External>
              </article>
            ))}
          </div>
          {current.length > 0 && (
            <section className="roster84">
              <h3>{data.season} · Varsity</h3>
              {current.map((p) => (
                <div key={p.id}>
                  <small>#{p.NUMBER}</small>
                  <LinkArrow to={playerLink(p)}>{p.PLAYER}</LinkArrow>
                </div>
              ))}
            </section>
          )}
          {!match84 && !old.length && !current.length && <p className="note">No players found.</p>}
        </>
      )}
      {view === 'Records' && (
        <div className="recordBook">
          {[
            ['6', 'Region 15 titles', '1984, 1987, 1996, 1997, 1999 and 2010.', regional],
            [
              '32–4',
              '1984 season',
              'Belfry finished two points short in the state final against Marshall County.',
              games[1984][3][3],
            ],
            [
              '50',
              'Free throws in one game',
              'Belfry vs Johnson Central, February 12, 2001. Tied for the state lead in the May 2023 record book.',
              'https://khsaa.org/records/basketball/gbk-recordbook_indivteams.pdf#page=12',
            ],
            [
              '14.5',
              'Rebounds per game',
              'Katlyn Ball led Kentucky in 2019–20 with 420 rebounds in 29 games.',
              players[3].source,
            ],
            [
              '96',
              'Three-pointers',
              'Jaaliyah Warren made 96 in 30 games in 2023–24, fourth statewide in makes per game.',
              players[5].source,
            ],
          ].map(([number, title, body, href]) => (
            <article key={title}>
              <strong>{number}</strong>
              <div>
                <h3>{title}</h3>
                <p>{body}</p>
                <External href={href}>KHSAA</External>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
