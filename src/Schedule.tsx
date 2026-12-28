import { archivePath, pastGames, pastSeason } from './lib/results.mjs'
import { useChoice } from './lib/useChoice'
import { useState } from 'react'
import { WatchGame, useRecaps, gameRecaps, HudlFrame } from './Highlights'
import { CalendarDays, List, MapPin, ChevronLeft, ChevronRight, Search } from 'lucide-react'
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
  venue,
  type Data,
  type Game,
} from './lib/season'
import { Heading, Cal, Share, SelectTabs, LinkArrow, External, Graphic } from './components/common'
import { StatTable } from './Players'

function listing(g: Game, today: string) {
  if (final(g)) return pretty(g.status)
  if (g.status !== 'Scheduled') return g.status
  return g.date < today ? 'Awaiting score' : tip(g)
}

export function GameRows({
  games,
  today,
  linkRecaps = false,
}: {
  games: Game[]
  today: string
  linkRecaps?: boolean
}) {
  const clips = useRecaps()
  return (
    <div className="gameRows">
      {games.map((g) => {
        const done = final(g)
        const row = (
          <a key={g.id} href={gameLink(g)} className={'gameRow ' + (g.date === today ? 'current' : '')}>
            <time dateTime={g.date}>
              {g.date === today ? 'Today' : when(g.date)}
              <small>{when(g.date, { weekday: 'short' })}</small>
            </time>
            <span className="site">{place(g)}</span>
            <b>
              <em>{g.neutral ? 'vs' : g.site}</em> {other(g)}
            </b>
            <span className="result">
              {done ? (
                <>
                  <i className={g.status[0] === 'W' ? 'won' : ''}>{g.status[0]}</i> {score(g)}
                </>
              ) : (
                listing(g, today)
              )}
            </span>
            <ChevronRight size={19} />
          </a>
        )
        const video = done && gameRecaps(clips, g.id)[0]
        return video ? (
          <div key={g.id} className="withRecap">
            {row}
            <WatchGame clip={video} href={linkRecaps ? gameLink(g) : undefined} />
          </div>
        ) : (
          row
        )
      })}
    </div>
  )
}
// Keep the calendar and the list on the same filtered games. Only event days
// are interactive, so a keyboard user skips empty dates.
function MonthBoard({ games, today }: { games: Game[]; today: string }) {
  const [chosen, select] = useChoice('schedule-day', '')
  const selected = games.find((g) => g.date === chosen) ?? games.find((g) => g.date >= today) ?? games.at(-1)!
  const month = selected.date.slice(0, 7)
  const first = new Date(month + '-01T12:00:00Z')
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  const visible = games.filter((g) => g.date.startsWith(month))
  const prior = games.findLast((g) => g.date < month)
  const next = games.find((g) => g.date.slice(0, 7) > month)
  return (
    <section className="monthBoard">
      <div className="spread">
        <h2 aria-live="polite">{when(selected.date, { month: 'long', year: 'numeric' })}</h2>
        <div className="pager">
          <button
            className="circle"
            aria-label="Previous month with games"
            disabled={!prior}
            onClick={() => prior && select(prior.date)}
          >
            <ChevronLeft />
          </button>
          <button
            className="circle"
            aria-label="Next month with games"
            disabled={!next}
            onClick={() => next && select(next.date)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="monthDates" key={month}>
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
          <span className="label" key={day}>
            {day}
          </span>
        ))}
        {Array.from({ length: days }, (_, i) => {
          const date = month + '-' + String(i + 1).padStart(2, '0')
          const events = visible.filter((g) => g.date === date)
          const start = !i ? { gridColumnStart: first.getUTCDay() + 1 } : undefined
          const day = (
            <time dateTime={date} aria-current={date === today ? 'date' : undefined}>
              {i + 1}
            </time>
          )
          if (!events.length)
            return (
              <div key={date} style={start}>
                {day}
              </div>
            )
          return (
            <button
              type="button"
              key={date}
              style={start}
              aria-pressed={date === selected.date}
              aria-label={
                when(date) +
                ' · ' +
                events.map((g) => g.site + ' ' + other(g) + ' · ' + listing(g, today)).join(', ')
              }
              onClick={() => select(date)}
            >
              {day}
              {events.map((g) => (
                <span className={'dateGame ' + place(g).toLowerCase()} key={g.id}>
                  <b>
                    {g.site} {other(g)}
                  </b>
                  <small>{listing(g, today)}</small>
                </span>
              ))}
            </button>
          )
        })}
      </div>
      <div className="dateKey">
        <span>Home</span>
        <span>Away</span>
        {games.some((g) => g.neutral) && <span>Neutral</span>}
      </div>
      <div aria-live="polite">
        <GameRows games={visible.filter((g) => g.date === selected.date)} today={today} />
      </div>
    </section>
  )
}
export function Schedule({ data, now, archived = false }: { data: Data; now: number; archived?: boolean }) {
  const { today, scheduled, results } = gamesAt(data.schedule, now)
  const filters = archived
    ? ['All', 'Home', 'Away', 'Neutral']
    : ['All', 'Upcoming', 'Results', 'Home', 'Away']
  const [pick, set] = useChoice('schedule', 'All')
  const [query, search] = useChoice('opponent', '')
  const [view, layout] = useChoice('schedule-view', 'List')
  const months = new Map<string, Game[]>()
  const pool = pick === 'Upcoming' ? scheduled : pick === 'Results' ? results : data.schedule
  const filtered = pool.filter(
    (g) =>
      (!['Home', 'Away', 'Neutral'].includes(pick) || pick === place(g)) &&
      (other(g) + ' ' + when(g.date, { month: 'long' })).toLowerCase().includes(query.trim().toLowerCase()),
  )
  filtered.forEach((g) => {
    const month = when(g.date, { month: 'long', year: 'numeric' })
    if (!months.has(month)) months.set(month, [])
    months.get(month)!.push(g)
  })
  return (
    <div className="pad page schedulePage">
      <Heading
        season={data.season}
        label={pretty(data.season) + ' · ' + pretty(data.record) + ' overall'}
        title="Schedule"
      >
        {!archived && <Cal all games={scheduled} />}
      </Heading>
      <nav aria-label="Basketball season" className="resultSeasons">
        <a href="/schedule" aria-current={archived ? undefined : 'page'}>
          Current season
        </a>
        <a href={archivePath} aria-current={archived ? 'page' : undefined}>
          {pretty(pastSeason)}
        </a>
        {archived && <a href={'/highlights?season=' + pastSeason}>Season highlights</a>}
      </nav>
      <div className="controls">
        <SelectTabs values={filters} active={pick} set={set} />
        <label className="search">
          <Search size={18} />
          <input
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
            aria-label="Opponent or month"
            placeholder="Opponent or month"
          />
        </label>
        <div className="viewMode" role="group" aria-label="Schedule layout">
          <button
            type="button"
            aria-pressed={view === 'List'}
            aria-label="List"
            title="List"
            onClick={() => layout('List')}
          >
            <List size={21} />
          </button>
          <button
            type="button"
            aria-pressed={view === 'Calendar'}
            aria-label="Calendar"
            title="Calendar"
            onClick={() => layout('Calendar')}
          >
            <CalendarDays size={19} />
          </button>
        </div>
      </div>
      {view === 'Calendar' && filtered.length > 0 ? (
        <MonthBoard games={[...filtered].sort((a, b) => a.date.localeCompare(b.date))} today={today} />
      ) : (
        [...months.entries()].map(([month, games]) => (
          <section key={month} className="month">
            <h2>{month}</h2>
            <GameRows games={games} today={today} />
          </section>
        ))
      )}
      {!months.size && <p className="note">No games match this filter.</p>}
    </div>
  )
}
export function GamePage({
  game: g,
  data,
  now,
  archived = false,
}: {
  game: Game
  data: Data
  now: number
  archived?: boolean
}) {
  const done = final(g)
  const clips = useRecaps()
  const videos = done ? gameRecaps(clips, g.id) : []
  const [selection, select] = useState('')
  const video = videos.find((clip) => clip.id === selection) ?? videos[0]
  const report = data.boxScores[g.id]
  const { today } = gamesAt(data.schedule, now)
  const upcoming = g.status === 'Scheduled' && g.date >= today
  const meetings = (archived ? pastGames : data.schedule).filter(
    (otherGame) =>
      otherGame.id !== g.id &&
      other(otherGame) === other(g) &&
      (final(otherGame) || otherGame.status === 'Scheduled'),
  )
  const scores = done ? score(g).split('–') : []
  const location = venue(g)
  return (
    <div className="pad page gamePage">
      <div className="spread trail">
        <LinkArrow back to={archived ? archivePath : '/schedule'}>
          {archived ? '2025–26 results' : 'Schedule'}
        </LinkArrow>
        <Share />
      </div>
      <div className={video ? 'gameLead' : undefined}>
        {video && (
          <section className="gameVideo" aria-label="Game highlights">
            <HudlFrame key={video.id} clip={video} inline />
          </section>
        )}
        <section className="gameStage">
          <p className="eyebrow">
            {when(g.date, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })} ·{' '}
            {done ? 'Final' : upcoming ? tip(g) : g.status === 'Scheduled' ? 'Awaiting score' : g.status}
          </p>
          <h1>
            <span>
              Belfry <b>{scores[0]}</b>
            </span>
            <span>
              <em>{g.neutral ? 'vs' : g.site}</em> {other(g)} <b>{scores[1]}</b>
            </span>
          </h1>
          <p className="location">
            <MapPin size={16} />
            {location}
          </p>
        </section>
      </div>
      <div className="actions gameLinks">
        {videos.length > 1 && (
          <select
            aria-label="Choose a highlight"
            value={video.id}
            onChange={(event) => select(event.target.value)}
          >
            {videos.map((clip) => (
              <option key={clip.id} value={clip.id}>
                {clip.title}
              </option>
            ))}
          </select>
        )}
        {video && <External href={video.originalUrl}>Open on Hudl</External>}
        {done && !archived && (
          <Graphic
            label="Score graphic"
            file={'Belfry-' + g.date + '.png'}
            src={'/results/' + g.id + '.png'}
            alt={'Belfry ' + g.status + ' ' + g.site + ' ' + other(g)}
          />
        )}
        {upcoming && <Cal games={[g]} />}
        {upcoming && (
          <External href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(location)}>
            Map
          </External>
        )}
        {g.watch &&
          !(done && /^https:\/\/(?:www\.|fan\.)?hudl\.com\/.*(?:watch\?|video\/2\/)/i.test(g.watch)) &&
          (done || upcoming) && <External href={g.watch}>Watch</External>}
        {g.gameUrl && (
          <External href={g.gameUrl}>
            {g.gameUrl.startsWith('https://bluegrassboard.com/')
              ? 'Bluegrass Board'
              : g.gameUrl.startsWith('https://kentuckyhoopssource.com/')
                ? 'Kentucky Hoops Source'
                : 'View on Arbiter'}
          </External>
        )}
      </div>
      {g.recap && <p className="bodyText">{g.recap}</p>}
      {done && !archived && (
        <section className="box">
          <h2>Box score</h2>
          {report?.source && report.source !== g.gameUrl && (
            <External href={report.source}>Bluegrass Board</External>
          )}
          {report?.discrepancy && (
            <p className="note alert">
              Belfry scored {scores[0]}. The box score lists{' '}
              {report.players.reduce((sum, p) => sum + Number(p.PTS ?? 0), 0)}.
            </p>
          )}
          {report?.status === 'partial' && <p className="note">Some stats are missing.</p>}
          {report?.players?.length ? (
            <StatTable
              people={report.players}
              columns={['PTS', 'REB', 'AST', 'STL', 'BLK', '3FGM', 'FTM', 'TO', 'MIN', 'PF']}
            />
          ) : (
            <p className="note">No player stats yet.</p>
          )}
        </section>
      )}
      {meetings.length > 0 && (
        <section className="meetings">
          <p className="eyebrow">{pretty(archived ? pastSeason : data.season)}</p>
          <h2>Other meetings</h2>
          <GameRows games={meetings} today={today} linkRecaps />
        </section>
      )}
    </div>
  )
}
