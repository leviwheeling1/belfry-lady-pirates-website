import { useChoice } from './lib/useChoice'
import { Recent } from './Highlights'
import { varsity } from './lib/hudl.mjs'
import { players as pastSeasons } from './lib/archive'
import { useEffect, useState } from 'react'
import { coachingStaff, gameCredit, studioCredit, photoOrder, teamPhoto, photoSrc } from './lib/photos.mjs'
import { useSwipe } from './lib/useSwipe'
import {
  BookOpen,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
  ArrowRight,
  LayoutGrid,
  List,
} from 'lucide-react'
import {
  pretty,
  ordered,
  roster,
  statNames,
  value,
  stat,
  playerLink,
  gameLink,
  when,
  final,
  other,
  score,
  type Data,
  type Player,
  type StatLine,
} from './lib/season'
import { Heading, Share, LinkArrow, SelectTabs, Graphic, Wallpapers } from './components/common'
import { ScoreMargins, Shooting } from './components/Numbers'

// One unlettered uniform, with names and numbers taken directly from the roster.
function Jersey({ player: p }: { player: Player }) {
  const last = p.PLAYER.trim().split(/\s+/).at(-1)!.toUpperCase()
  const fontSize = Math.min(35, 234 / Math.max(1, last.length))
  return (
    <div className="jersey" aria-hidden="true">
      <img src="/images/jersey.webp" width="1122" height="1402" alt="" loading="lazy" />
      <svg viewBox="0 0 300 375" xmlns="http://www.w3.org/2000/svg" textAnchor="middle">
        <text
          x="150"
          y="85"
          fontFamily="Barlow Condensed, sans-serif"
          fontSize={fontSize}
          fontWeight="700"
          letterSpacing="1.3"
          fill="#16151a"
        >
          {last}
        </text>
        <g fontFamily="Anton,Impact,sans-serif" fontSize="151" letterSpacing="3" strokeLinejoin="round">
          <text x="151" y="238" stroke="#151416" strokeWidth="6">
            {p.NUMBER}
          </text>
          <text x="151" y="238" stroke="#fff" strokeWidth="3" fill="#c21127">
            {p.NUMBER}
          </text>
        </g>
      </svg>
    </div>
  )
}
type PlayerArt = { player: Player; season: string }
function Portrait({ player: p, season, full = false }: PlayerArt & { full?: boolean }) {
  const art = p.photo ? null : teamPhoto(season, p.id)
  return (
    <div
      className={'portrait' + (art?.portrait ? ' photographed' : '')}
      style={{ viewTransitionName: 'kit-' + p.id }}
    >
      {p.photo ? (
        <img className="headshot" src={p.photo} alt={full ? p.PLAYER : ''} />
      ) : art?.portrait ? (
        <>
          <b className="kitNumber" aria-hidden="true">
            {p.NUMBER}
          </b>
          <img
            className="headshot"
            src={photoSrc(art.portrait)}
            srcSet={photoSrc(art.small) + ' 480w, ' + photoSrc(art.portrait) + ' 960w'}
            sizes={
              full
                ? '(max-width: 700px) 92vw, 40vw'
                : '(max-width: 700px) 46vw, (max-width: 1100px) 30vw, 22vw'
            }
            alt={full ? p.PLAYER : ''}
            loading={full ? 'eager' : 'lazy'}
            fetchPriority={full ? 'high' : 'auto'}
          />
          {full && art.studio && <small className="photoCredit">{studioCredit}</small>}
        </>
      ) : (
        <Jersey player={p} />
      )}
    </div>
  )
}
export function PlayerCard({ player: p, season, lineup = false }: PlayerArt & { lineup?: boolean }) {
  return (
    <a id={lineup ? 'meet-' + p.id : undefined} className="playerCard" href={playerLink(p)}>
      <Portrait player={p} season={season} />
      <div className="cardName">
        <div>
          <h3>{p.PLAYER}</h3>
          <small>
            {p.NUMBER != null && <b>#{p.NUMBER}</b>}
            {[p.position, p.grade].filter(Boolean).join(' · ') || stat(p, 'PPG') + ' PPG'}
          </small>
        </div>
        <ArrowUpRight />
      </div>
    </a>
  )
}
function TeamList({ people }: { people: Player[] }) {
  return (
    <div className="teamList">
      {people.map((p) => (
        <a href={playerLink(p)} key={p.id}>
          <b>{p.NUMBER == null ? '–' : '#' + p.NUMBER}</b>
          <h3>{p.PLAYER}</h3>
          <span>{[p.grade, p.position].filter(Boolean).join(' · ')}</span>
          <small>{stat(p, 'PPG')} PPG</small>
          <ArrowUpRight size={19} />
        </a>
      ))}
    </div>
  )
}
function Coach() {
  return (
    <section id="head-coach" className="coachFrame" aria-label="Head coach">
      <img
        src={photoSrc('/images/bobby-varney.webp')}
        alt="Bobby Varney on the Belfry sideline"
        width="768"
        height="1152"
        loading="lazy"
      />
      <div className="coachName">
        <p className="eyebrow">Head coach</p>
        <strong>
          Bobby
          <br />
          Varney
        </strong>
        <small>{gameCredit}</small>
      </div>
    </section>
  )
}

export function Team({ data }: { data: Data }) {
  const [sort, set] = useChoice('roster', 'Number')
  const [view, choose] = useChoice('squad-view', 'Cards')
  const people =
    sort === 'Number'
      ? roster(data)
      : (ordered(roster(data), sort === 'Name' ? 'PLAYER' : 'PPG', sort === 'Name') as Player[])
  const teamArt = people.length === photoOrder.length && people.every((p) => teamPhoto(data.season, p.id))
  const { showCoach, assistants } = coachingStaff(data)
  return (
    <div className="page pad rosterPage">
      <Heading season={data.season} title="Roster" label={pretty(data.season) + ' · Varsity'}>
        <LinkArrow to="/stats">Player stats</LinkArrow>
      </Heading>
      <div className="controls">
        <SelectTabs values={['Number', 'Name', 'PPG']} active={sort} set={set} />
        {showCoach ? (
          <a className="note coach" href="#head-coach">
            Head coach · {data.coach} <ArrowUpRight size={16} />
          </a>
        ) : (
          data.coach && (
            <span className="note coach" id="head-coach">
              Head coach · {data.coach}
            </span>
          )
        )}
        <div className="viewMode" role="group" aria-label="Roster layout">
          <button
            type="button"
            aria-pressed={view === 'Cards'}
            aria-label="Cards"
            title="Cards"
            onClick={() => choose('Cards')}
          >
            <LayoutGrid size={19} />
          </button>
          <button
            type="button"
            aria-pressed={view === 'List'}
            aria-label="List"
            title="List"
            onClick={() => choose('List')}
          >
            <List size={22} />
          </button>
        </div>
      </div>
      {view === 'Cards' ? (
        <div className="squad">
          {people.map((p) => (
            <PlayerCard season={data.season} player={p} key={p.id} />
          ))}
          {teamArt && <Wallpapers tile />}
        </div>
      ) : (
        <TeamList people={people} />
      )}
      {showCoach && <Coach />}
      {assistants.length > 0 && (
        <section className="assistants" aria-label="Assistant coaches">
          {assistants.map(({ id, first, last, width, height }) => (
            <article key={id} id={id} aria-labelledby={id + '-name'}>
              <img
                src={photoSrc('/images/' + id + '.webp')}
                alt={first + ' ' + last + ' on the Belfry sideline'}
                width={width}
                height={height}
                loading="lazy"
              />
              <div>
                <p className="eyebrow">Assistant coach</p>
                <h3 id={id + '-name'}>
                  <span>{first}</span> {last}
                </h3>
              </div>
            </article>
          ))}
        </section>
      )}
      <Recent clips={(data.highlights ?? []).filter((h) => h.teamId === varsity)} team />
    </div>
  )
}
const categories: Record<string, string[]> = {
  'Per game': ['PPG', 'RPG', 'APG', 'SPG', 'BPG', 'TOPG', 'GP'],
  Totals: ['PTS', 'REB', 'AST', 'STL', 'BLK', 'TO', 'GP'],
  Shooting: ['FG%', '3P%', 'FT%', '2FGM', '2FGA', '3FGM', '3FGA', 'FTM', 'FTA'],
}
export function StatTable({ people, columns }: { people: StatLine[]; columns: string[] }) {
  const [sort, set] = useChoice('sort-' + columns.join('-'), { field: columns[0], asc: false })
  function head(field: string) {
    const active = sort.field === field
    return (
      <th scope="col" key={field} aria-sort={active ? (sort.asc ? 'ascending' : 'descending') : 'none'}>
        <button
          title={statNames[field]}
          onClick={() => set({ field, asc: active ? !sort.asc : field === 'PLAYER' })}
        >
          {field === 'PLAYER' ? 'Player' : field}
          {active && (sort.asc ? <ChevronUp /> : <ChevronDown />)}
        </button>
      </th>
    )
  }
  return (
    <div className="scrollTable" role="region" aria-label="Player statistics" tabIndex={0}>
      <table>
        <thead>
          <tr>{['PLAYER', ...columns].map(head)}</tr>
        </thead>
        <tbody>
          {ordered(people, sort.field, sort.asc).map((p, i) => (
            <tr key={p.id || p.PLAYER + i}>
              <th scope="row">
                {p.id ? (
                  <a href={playerLink(p)}>
                    <small>{p.NUMBER}</small>
                    {p.PLAYER}
                  </a>
                ) : (
                  p.PLAYER
                )}
              </th>
              {columns.map((k) => (
                <td className={sort.field === k ? 'selected' : ''} key={k}>
                  {stat(p, k)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function StatDefinitions({ fields }: { fields: string[] }) {
  return (
    <dl>
      {fields.map((field) => (
        <div key={field}>
          <dt>{field}</dt>
          <dd>{statNames[field]}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Stats({ data }: { data: Data }) {
  const [category, set] = useChoice('stat-category', 'Per game')
  const [keyOpen, showKey] = useState(false)
  const columns = categories[category]
  return (
    <div className="pad page statsPage">
      <Heading season={data.season} title="Stats" label={pretty(data.season) + ' · Varsity'} />
      <div className="summaryStats">
        <div>
          <p className="eyebrow">
            Team averages · {data.team.GP} {Number(data.team.GP) === 1 ? 'game' : 'games'}
          </p>
          <div className="numbers">
            {[
              ['PPG', 'Points'],
              ['RPG', 'Rebounds'],
              ['PAPG', 'Points allowed'],
            ].map(([k, text]) => (
              <div key={k}>
                <b>{data.team[k]}</b>
                <small>{text}</small>
              </div>
            ))}
          </div>
        </div>
        <ScoreMargins games={data.schedule} />
      </div>
      <div className="statTools">
        <SelectTabs values={Object.keys(categories)} active={category} set={set} />
        <button
          type="button"
          className="statKeyToggle"
          aria-expanded={keyOpen}
          aria-controls="stat-key"
          onClick={() => showKey(!keyOpen)}
        >
          <BookOpen size={16} aria-hidden="true" />
          Stat key
          <ChevronDown size={15} aria-hidden="true" />
        </button>
      </div>
      <section id="stat-key" aria-label="Stat key" hidden={!keyOpen}>
        <StatDefinitions fields={columns} />
        <details>
          <summary>Other abbreviations</summary>
          <StatDefinitions
            fields={Object.keys(statNames)
              .filter((k) => !columns.includes(k))
              .sort()}
          />
        </details>
      </section>
      <StatTable key={category} columns={columns} people={data.players} />
    </div>
  )
}
export function Profile({ data, player: p, go }: { data: Data; player: Player; go: (url: string) => void }) {
  const people = roster(data, p.rosterStatus === 'former')
  const index = people.findIndex((x) => x.id === p.id)
  const prev = people.at(index - 1)!,
    next = people[(index + 1) % people.length]
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.repeat ||
        document.querySelector('dialog[open]') ||
        (event.target as Element)?.closest?.('input, select, textarea, button, [contenteditable]')
      )
        return
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault()
        go(playerLink(event.key === 'ArrowRight' ? next : prev))
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [prev, next, go])
  const swipe = useSwipe((direction) => go(playerLink(direction > 0 ? next : prev)))
  const log = data.schedule
    .filter(final)
    .map((g) => ({ g, line: data.boxScores[g.id]?.players.find((l) => l.id === p.id) }))
    .reverse()
  const [key, select] = useChoice('game-stat', 'PTS')
  const high = Math.max(0, ...log.map(({ line }) => (line ? (value(line, key) ?? 0) : 0)))
  return (
    <div className="pad page bioPage">
      <div className="spread trail">
        <LinkArrow to="/team" back>
          Roster
        </LinkArrow>
        <div className="actions">
          <Graphic
            label="Player card"
            wallpaper={
              !p.photo && p.PLAYER.toLowerCase().endsWith(' ' + p.id.split('-').at(-1))
                ? photoSrc(teamPhoto(data.season, p.id)?.wallpaper)
                : undefined
            }
            src={'/cards/' + p.id + '.png'}
            file={'Belfry-' + p.id + '-' + data.season + '.png'}
            alt={[
              p.PLAYER,
              pretty(data.season),
              ...['GP', 'PPG', 'RPG', 'APG'].map((k) => stat(p, k) + ' ' + k),
            ].join(' · ')}
          />
          <Share />
        </div>
      </div>
      <section className="profile" {...swipe}>
        <Portrait player={p} season={data.season} full />
        <div className="identity">
          <p className="eyebrow">
            {[p.NUMBER != null ? 'No. ' + p.NUMBER : '', p.position, p.grade, pretty(data.season)]
              .filter(Boolean)
              .join(' · ')}
          </p>
          <h1>
            <span>{p.PLAYER.split(' ')[0]}</span> {p.PLAYER.split(' ').slice(1).join(' ')}
          </h1>
          {p.bio && <p className="bodyText">{p.bio}</p>}
          <div className="numbers">
            {['PPG', 'RPG', 'APG'].map((k) => (
              <div key={k}>
                <b>{stat(p, k)}</b>
                <small>{k}</small>
              </div>
            ))}
          </div>
        </div>
      </section>
      <div className="neighbors spread">
        <a href={playerLink(prev)}>
          <ArrowLeft />
          {prev.PLAYER}
        </a>
        <span>
          {index + 1} / {people.length}
        </span>
        <a href={playerLink(next)}>
          {next.PLAYER}
          <ArrowRight />
        </a>
      </div>
      <section className="profileStats">
        <div className="sectionHead">
          <h2>Season totals</h2>
          <LinkArrow to="/stats">Team stats</LinkArrow>
        </div>
        <dl>
          {['GP', 'PTS', 'REB', 'AST', 'BLK', 'STL', 'FG%', '3P%', 'FT%'].map((k) => (
            <div key={k}>
              <dt title={statNames[k]}>{k}</dt>
              <dd>{stat(p, k)}</dd>
            </div>
          ))}
        </dl>
        {pastSeasons.some((row) => row.body.includes(p.PLAYER)) && (
          <LinkArrow to={'/history?view=Players&q=' + encodeURIComponent(p.PLAYER)}>Past seasons</LinkArrow>
        )}
      </section>
      <Shooting player={p} />
      <section className="log">
        <div className="sectionHead">
          <h2>Game log</h2>
          <SelectTabs values={['PTS', 'REB', 'AST']} active={key} set={select} />
        </div>
        {high > 0 && (
          <p className="note">
            Game high · {high} {key} ·{' '}
            {log
              .filter(({ line }) => line && value(line, key) === high)
              .map(({ g }) => when(g.date) + ' ' + g.site + ' ' + other(g))
              .join(' / ')}
          </p>
        )}
        {log.map(({ g, line }) => (
          <a className="logRow" key={g.id} href={gameLink(g)}>
            <time>{when(g.date)}</time>
            <b>
              {g.site} {other(g)}
            </b>
            <span>
              {g.status[0]} {score(g)}
            </span>
            <i>{line && <span style={{ width: (100 * (value(line, key) || 0)) / (high || 1) + '%' }} />}</i>
            <strong>{line ? stat(line, key) : '–'}</strong>
            <ArrowUpRight size={17} />
          </a>
        ))}
      </section>
    </div>
  )
}
