import { useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { final, gameLink, other, pretty, value, when, type Game, type Player } from '../lib/season'

export function ScoreMargins({ games }: { games: Game[] }) {
  const [id, choose] = useState('')
  const recent = games
    .filter(final)
    .slice(-10)
    .map((game) => {
      const [scored, allowed] = game.status.slice(2).split('-').map(Number)
      return { game, margin: scored - allowed }
    })
  const selected = recent.find((r) => r.game.id === id) ?? recent.at(-1)
  if (!selected) return null
  const scale = Math.max(1, ...recent.map((r) => Math.abs(r.margin)))
  const g = selected.game
  return (
    <section className="formChart" aria-label="Final score margins">
      <div className="spread">
        <h2>Point margin</h2>
        <span className="label">
          Last {recent.length} {recent.length === 1 ? 'game' : 'games'}
        </span>
      </div>
      <div className="margins">
        {recent.map(({ game, margin }) => {
          const difference = margin > 0 ? '+' + margin : '−' + Math.abs(margin)
          return (
            <button
              key={game.id}
              type="button"
              className={margin > 0 ? 'gain' : 'loss'}
              aria-pressed={g.id === game.id}
              aria-label={when(game.date) + ' ' + game.site + ' ' + other(game) + ', margin ' + difference}
              onClick={() => choose(game.id)}
              onFocus={() => choose(game.id)}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') choose(game.id)
              }}
            >
              <span style={{ height: (Math.abs(margin) / scale) * 33 + '%' }}>
                <b>{difference}</b>
              </span>
            </button>
          )
        })}
      </div>
      <a className="spread" href={gameLink(g)}>
        <span>
          {when(g.date)} · {g.site} {other(g)}
        </span>
        <b>{pretty(g.status)}</b>
        <ArrowUpRight size={18} />
      </a>
    </section>
  )
}

const shots = [
  ['2FGM', '2FGA', 'Two-pointers'],
  ['3FGM', '3FGA', 'Three-pointers'],
  ['FTM', 'FTA', 'Free throws'],
]
export function Shooting({ player }: { player: Player }) {
  return (
    <section className="shooting">
      <h2>Shooting</h2>
      <div className="shotGrid">
        {shots.map(([made, attempted, label]) => {
          const makes = value(player, made)
          const tries = value(player, attempted)
          const pct =
            makes != null && tries != null && tries > 0 && makes <= tries ? (100 * makes) / tries : null
          return (
            <div key={made} className="shot">
              <svg aria-hidden="true" viewBox="0 0 100 100" fill="none" strokeWidth="7">
                <circle cx="50" cy="50" r="45" stroke="var(--hair)" />
                {pct !== null && (
                  <circle
                    className="arc"
                    cx="50"
                    cy="50"
                    r="45"
                    stroke="var(--red)"
                    pathLength="100"
                    transform="rotate(-90 50 50)"
                    strokeDasharray="100"
                    strokeDashoffset={100 - pct}
                  />
                )}
              </svg>
              <div>
                <span className="label">{label}</span>
                <b>{pct === null ? '–' : pct.toFixed(1) + '%'}</b>
                {makes != null && tries != null && (
                  <span>
                    {makes} of {tries}
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
