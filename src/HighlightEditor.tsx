import { useEffect, useState, type FormEvent } from 'react'
import { Eye, EyeOff, Pin, PinOff, Pencil, Plus, RefreshCw, ArrowUpRight } from 'lucide-react'
import { final, other, when, type Data, type Game, type Highlight } from './lib/season'
import { teamHome, organization, varsity, embed } from './lib/hudl.mjs'

type Entry = Omit<Highlight, 'season' | 'gameId'> & {
  gameId?: string | null
  hidden: boolean
  revision: number
  status: string
  match?: string
}
type Library = {
  state: { enabled: boolean; last_attempt?: string; last_success?: string; next_at?: string; issue?: string }
  clips: Entry[]
  schedule: Game[]
}
type EditorProps = {
  api: (url: string, method?: string, body?: unknown) => Promise<any>
  update: (data: Data) => void
}
type Pending = Pick<Highlight, 'id' | 'originalUrl' | 'gameDate'> & { title?: string; match?: string }
const stamp = (date?: string) =>
  date
    ? when(date, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZoneName: 'short',
      })
    : 'Never'
const gameName = (game: Game) => game.date + ' · Belfry ' + game.site + ' ' + other(game)

export function HighlightEditor({ api, update }: EditorProps) {
  const [library, set] = useState<Library>()
  const [busy, lock] = useState(false)
  const [error, fail] = useState('')
  const [message, notice] = useState('')
  const [editing, edit] = useState<Entry>()
  const [preset, assign] = useState<Game>()
  const [query, search] = useState('')
  const [showForm, show] = useState(false)
  const [teamId, identify] = useState('')
  const [source, changeSource] = useState('')
  const [pending, queue] = useState<Pending[]>([])
  const [viewing, view] = useState('')

  async function refresh() {
    const result: Library = await api('/highlights')
    set(result)
  }
  useEffect(() => {
    refresh().catch((e) => fail(e.message))
  }, [])
  async function commit(fn: () => Promise<string>) {
    if (busy) return
    lock(true)
    notice('')
    fail('')
    try {
      const result = await fn()
      notice(result)
      await refresh()
      const page = await fetch('/api/belfry', { cache: 'no-store' })
      if (page.ok) update(await page.json())
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Please try again.')
    } finally {
      lock(false)
    }
  }
  function start(clip?: Entry, game?: Game) {
    edit(clip)
    assign(game)
    show(true)
    identify(clip?.teamId || '')
    changeSource('')
    notice('')
    fail('')
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('.clipForm input:not(:disabled), .clipForm textarea')?.focus(),
    )
  }
  async function sync() {
    const r = await api('/highlights/sync', 'POST')
    if (r.mode === 'waiting') return 'A refresh is already running or the feed is in its waiting period.'
    if (r.mode === 'failed') return 'Refresh failed. Saved videos are unchanged.'
    return r.changed + ' updated · ' + r.matched + ' linked to games.'
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fields = new FormData(e.currentTarget)
    const item: Record<string, unknown> = {}
    for (const [key, value] of fields) {
      if (['hidden', 'pinned', 'gameId'].includes(key)) continue
      const v = String(value).trim()
      if (v) item[key] = ['duration', 'views'].includes(key) ? Number(v) : v
      else if (editing && editing[key as keyof Entry] != null) item[key] = null
    }
    const body = {
      item,
      gameId: fields.get('gameId') === 'none' ? null : fields.get('gameId'),
      pinned: fields.has('pinned'),
      hidden: fields.has('hidden'),
      revision: editing?.revision,
    }
    void commit(async () => {
      await api('/highlights' + (editing ? '/' + editing.id : ''), editing ? 'PUT' : 'POST', body)
      show(false)
      return 'Highlight saved.'
    })
  }
  function batch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const value = String(new FormData(form).get('archive')).trim()
    void commit(async () => {
      let archive
      if (
        /^(?:https:\/\/|\[[^\]]*\]\(https:\/\/)/i.test(value) ||
        (!/^[\[{<]/.test(value) && value.includes('\thttps://'))
      ) {
        const result = await api('/highlights/review', 'POST', { links: value })
        queue(result.pending)
        view('')
        form.reset()
        return result.pending.length + ' to review · ' + result.existing + ' already saved.'
      } else if (value.startsWith('<')) {
        const rows = value
          .split(/(?=<iframe\b)/i)
          .map((v) => v.trim())
          .filter(Boolean)
        archive = { organizationId: organization, highlights: rows.map((source) => ({ source })) }
      } else {
        try {
          archive = JSON.parse(value)
        } catch {
          throw Error('Paste official iframe codes or a JSON list.')
        }
        if (Array.isArray(archive)) archive = { organizationId: organization, highlights: archive }
      }
      const result = await api('/highlights/import', 'POST', archive)
      form.reset()
      return result.added + ' added · ' + result.skipped + ' duplicates skipped.'
    })
  }
  function saveReviewed(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fields = new FormData(e.currentTarget)
    const highlights = pending.map((h) => {
      const game = games.find((g) => g.id === fields.get('game-' + h.id))
      const source = h.originalUrl
      if (game)
        return {
          source,
          title:
            String(fields.get('title-' + h.id) || '').trim() ||
            'Belfry ' + (game.site === '@' ? 'at' : 'vs') + ' ' + other(game) + ' Highlights',
          gameDate: game.date,
          opponent: other(game),
        }
      const title = String(fields.get('title-' + h.id) || '').trim()
      const gameDate = String(fields.get('date-' + h.id) || '')
      return { source, title, gameDate: gameDate || undefined }
    })
    void commit(async () => {
      const missing = highlights.findIndex((h) => !h.title)
      if (missing !== -1) throw Error('Select a game or enter a title for video ' + (missing + 1) + '.')
      const result = await api('/highlights/import', 'POST', { organizationId: organization, highlights })
      queue([])
      view('')
      return result.added + ' added · ' + result.skipped + ' duplicates skipped.'
    })
  }
  function toggle(h: Entry, field: 'pinned' | 'hidden') {
    void commit(async () => {
      await api('/highlights/' + h.id, 'PUT', { revision: h.revision, [field]: !h[field] })
      return field === 'pinned'
        ? h.pinned
          ? 'Unpinned.'
          : 'Pinned to recent highlights.'
        : h.hidden
          ? 'Visible again.'
          : 'Hidden from visitors.'
    })
  }
  if (!library)
    return (
      <p className="note" role="status">
        {error || 'Opening the highlight library…'}
      </p>
    )
  const { clips, state, schedule } = library
  const games = schedule.filter(final).reverse()
  const missing = games.filter(
    (g) => !clips.some((c) => c.match === g.id && !c.hidden && c.status === 'public'),
  )
  function downloadList() {
    const titles = missing.map(
      (g) =>
        'Belfry ' +
        (g.site === '@' ? 'at' : 'vs') +
        ' ' +
        other(g).replace(/[\t\n\r]/g, ' ') +
        ' • Game Recap • ' +
        g.date +
        '\t',
    )
    const url = URL.createObjectURL(
      new Blob(['\uFEFF' + titles.join('\r\n')], { type: 'text/tab-separated-values;charset=utf-8' }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = 'Belfry-missing-recaps.tsv'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const list = clips.filter((h) =>
    [h.team, h.title, h.opponent, h.id].join(' ').toLowerCase().includes(query.toLowerCase()),
  )
  return (
    <fieldset className="highlightTools" disabled={busy}>
      <div className="spread libraryTop">
        <div>
          <h3>{state.enabled ? 'Girls basketball · Daily feed' : 'Girls basketball · Schedule sync'}</h3>
          <p className="note">Last successful sync · {stamp(state.last_success)}</p>
          <p className="note">
            {state.enabled
              ? 'Next check · ' + stamp(state.next_at)
              : 'Checks saved game links daily. No Hudl feed connected.'}
          </p>
        </div>
        <div className="actions">
          <button type="button" className="go" onClick={() => commit(sync)}>
            <RefreshCw /> Sync now
          </button>
          <button type="button" className="solid" onClick={() => start()}>
            <Plus />
            Add highlight
          </button>
        </div>
      </div>
      {state.issue && (
        <p className="alert">
          Last attempt · {stamp(state.last_attempt)} · {state.issue}
        </p>
      )}
      <div role="status" className="clipNotice">
        {busy ? 'Working…' : error ? <span className="alert">{error}</span> : message}
      </div>
      {showForm && (
        <form className="clipForm" key={editing?.id || preset?.id || 'new'} onSubmit={save}>
          <h3>{editing ? 'Edit highlight' : 'New highlight'}</h3>
          <div className="editorFields">
            {!editing && (
              <label className="wide">
                Hudl URL or Share iframe
                <textarea
                  rows={3}
                  name="source"
                  required
                  maxLength={4096}
                  value={source}
                  onChange={(e) => {
                    const value = e.target.value
                    changeSource(value)
                    identify(
                      value.match(/\/video\/2\/(\d+)\//i)?.[1] ||
                        value.match(/(?:[?&]|&amp;)oi=(\d+)/i)?.[1] ||
                        '',
                    )
                  }}
                />
                <small>
                  Only public Belfry girls basketball videos from Hudl team 162927. Confirm sharing permission
                  before publishing.
                </small>
              </label>
            )}
            <label className="wide">
              Title
              <input
                name="title"
                maxLength={180}
                required={!!editing}
                placeholder="Uses the iframe title when available"
                defaultValue={
                  editing?.title ||
                  (preset
                    ? 'Belfry ' + (preset.site === '@' ? 'at' : 'vs') + ' ' + other(preset) + ' Highlights'
                    : '')
                }
              />
            </label>
            {teamId && teamId !== varsity && (
              <p role="alert" className="alert wide">
                Use a Belfry girls varsity basketball video.
              </p>
            )}
            <label>
              Opponent
              <input
                name="opponent"
                maxLength={120}
                defaultValue={editing?.opponent || (preset ? other(preset) : '')}
              />
            </label>
            <label>
              Game date
              <input type="date" name="gameDate" defaultValue={editing?.gameDate || preset?.date} />
            </label>
            <label className="wide">
              Schedule link
              <select
                name="gameId"
                key={teamId}
                defaultValue={editing?.gameId === null ? 'none' : editing?.gameId || preset?.id || ''}
              >
                <option value="">Automatic · match team, opponent and date</option>
                <option value="none">No game link</option>
                {teamId === varsity &&
                  games.map((g) => (
                    <option value={g.id} key={g.id}>
                      {gameName(g)}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Published date
              <input
                name="publishedAt"
                defaultValue={editing?.publishedAt}
                placeholder="YYYY-MM-DD or ISO timestamp"
              />
            </label>
            <label>
              Thumbnail URL
              <input
                type="url"
                name="thumbnailUrl"
                defaultValue={editing?.thumbnailUrl}
                placeholder="Optional Hudl image"
              />
            </label>
            <label>
              Duration in seconds
              <input name="duration" type="number" min="1" max="86400" defaultValue={editing?.duration} />
            </label>
            <label>
              Views
              <input name="views" type="number" min="0" defaultValue={editing?.views} />
            </label>
            <label>
              <input name="pinned" type="checkbox" defaultChecked={editing?.pinned} />
              Pin to recent highlights
            </label>
            <label>
              <input name="hidden" type="checkbox" defaultChecked={editing?.hidden} />
              Hide from visitors
            </label>
          </div>
          {error && (
            <p role="alert" className="alert">
              {error}
            </p>
          )}
          <div className="actions">
            <button className="solid">Save highlight</button>
            <button type="button" className="go" onClick={() => show(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      <details
        onToggle={(e) => {
          if (!e.currentTarget.open) view('')
        }}
      >
        <summary>Import older highlights</summary>
        {!pending.length ? (
          <>
            <p>
              Paste one girls basketball link per line, or paste two spreadsheet columns with links and game
              titles. A title with the opponent and date can match a final automatically. Titled Share iframes
              and JSON lists import directly.
            </p>
            <form onSubmit={batch}>
              <label>
                Archive
                <textarea required rows={5} name="archive" maxLength={480000} />
              </label>
              <button className="solid">Import highlights</button>
            </form>
          </>
        ) : (
          <form onSubmit={saveReviewed}>
            <p>
              Choose a completed game to fill in the details, or enter a title and date for an older season.
            </p>
            {pending.map((h, index) => (
              <div key={h.id} className="editorFields reviewVideo">
                <div className="wide actions">
                  <strong>Video {index + 1}</strong>
                  <button
                    type="button"
                    className="go"
                    aria-expanded={viewing === h.id}
                    onClick={() => view(viewing === h.id ? '' : h.id)}
                  >
                    {viewing === h.id ? 'Close player' : 'Preview'}
                  </button>
                  <button
                    type="button"
                    className="go"
                    onClick={() => queue((rows) => rows.filter((row) => row.id !== h.id))}
                  >
                    Skip
                  </button>
                </div>
                {viewing === h.id && (
                  <iframe
                    className="wide"
                    title={'Review video ' + (index + 1)}
                    src={embed(h.id)}
                    loading="lazy"
                    allowFullScreen
                  />
                )}
                <label className="wide">
                  Game
                  <select name={'game-' + h.id} defaultValue={h.match || ''}>
                    <option value="">Use title and date below</option>
                    {games.map((g) => (
                      <option value={g.id} key={g.id}>
                        {gameName(g)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Title
                  <input name={'title-' + h.id} defaultValue={h.title || ''} maxLength={180} />
                </label>
                <label>
                  Game date
                  <input type="date" name={'date-' + h.id} defaultValue={h.gameDate || ''} />
                </label>
              </div>
            ))}
            {error && (
              <p className="alert" role="alert">
                {error}
              </p>
            )}
            <div className="actions">
              <button className="solid">Save reviewed highlights</button>
              <button
                type="button"
                className="go"
                onClick={() => {
                  queue([])
                  view('')
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </details>
      {!!missing.length && (
        <details>
          <summary>Completed games without a recap ({missing.length})</summary>
          <div className="clipAdminRow">
            <p className="note">
              Add share links in the second column. Paste completed rows into Import older highlights to match
              them.
            </p>
            <button type="button" className="go" onClick={downloadList}>
              Download game list
            </button>
          </div>
          {missing.map((g) => (
            <div className="clipAdminRow" key={g.id}>
              <span>{gameName(g)}</span>
              <button type="button" className="go" onClick={() => start(undefined, g)}>
                <Plus />
                Add recap
              </button>
            </div>
          ))}
        </details>
      )}
      <div className="spread libraryTop">
        <label>
          Find a video
          <input
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Opponent or title"
          />
        </label>
        <a className="go" href={teamHome} target="_blank" rel="noreferrer">
          Girls basketball on Hudl <ArrowUpRight />
        </a>
      </div>
      {list.map((h) => (
        <div key={h.id} className="clipAdminRow">
          <div>
            <b>{h.title || h.id}</b>
            <p className="note">
              {[
                h.team,
                h.status !== 'public' ? h.status : h.hidden ? 'Hidden' : 'Public',
                h.pinned ? 'Pinned' : '',
                h.match ? 'Game linked' : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          {h.teamId && (
            <div className="actions">
              <button type="button" className="go" onClick={() => start(h)}>
                <Pencil />
                Edit
              </button>
              <button
                type="button"
                className="go"
                aria-pressed={!!h.pinned}
                onClick={() => toggle(h, 'pinned')}
              >
                {h.pinned ? (
                  <>
                    <PinOff />
                    Unpin
                  </>
                ) : (
                  <>
                    <Pin />
                    Pin
                  </>
                )}
              </button>
              <button
                type="button"
                className="go"
                aria-pressed={!!h.hidden}
                onClick={() => toggle(h, 'hidden')}
              >
                {h.hidden ? (
                  <>
                    <Eye />
                    Show
                  </>
                ) : (
                  <>
                    <EyeOff />
                    Hide
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      ))}
    </fieldset>
  )
}
