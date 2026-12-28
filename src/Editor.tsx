import { useEffect, useState, type FormEvent } from 'react'
import { Check, LogOut, Plus, Save, Upload } from 'lucide-react'
import { when, other, roster, statNames, type Data, type Story } from './lib/season'
import { Heading, Modal, SelectTabs } from './components/common'
import { PlayerCard } from './Players'
import { GameRows } from './Schedule'
import { HighlightEditor } from './HighlightEditor'
import { dateET, gamesAt } from './lib/season'

type Entry = Record<string, string>
type Person = Entry & { stats?: Entry }
type Draft = Story & { published: boolean }
type Content = {
  games: Record<string, Entry>
  players: Record<string, Person>
  stories: Draft[]
  announcement: string
  coach: string
}
type Account = {
  content: Content
  original: Data
  revision: number
  branch: string
  enabled: boolean
  history: { revision: number; note: string; saved_at: string }[]
  issue: string | null
  nextAt: string | null
}
class Failure extends Error {
  constructor(
    public code: number,
    message: string,
  ) {
    super(message)
  }
}
async function api(url = '', method = 'GET', body?: unknown) {
  const file = body instanceof File
  const res = await fetch('/api/admin' + url, {
    method,
    headers: { 'x-lp-editor': '1', 'Content-Type': file ? body.type : 'application/json' },
    body: file ? body : JSON.stringify(body),
  })
  const answer = await res.json().catch(() => ({ error: 'Request failed. Please try again.' }))
  if (!res.ok) throw new Failure(res.status, answer.error)
  return answer
}
type FieldProps = {
  name: string
  value?: string | null
  original?: string | null
  set: (s: string) => void
  type?: string
  max?: number
  required?: boolean
  hint?: string
}
function Field({ name, value, set, original, type = 'text', max = 100, required = false, hint }: FieldProps) {
  const attrs = {
    value: value ?? '',
    onChange: (e: { target: { value: string } }) => set(e.target.value),
    maxLength: max,
    placeholder: original || hint || '',
    required,
  }
  return (
    <label className={type === 'area' ? 'wide' : ''}>
      {name}
      {type === 'area' ? <textarea rows={5} {...attrs} /> : <input type={type} {...attrs} />}
      {original != null && <small>Feed · {original || '–'}</small>}
    </label>
  )
}
export default function Editor({ update }: { update: (d: Data) => void }) {
  const [account, session] = useState<Account>()
  const [loading, load] = useState(true),
    [busy, lock] = useState(false)
  const [error, fail] = useState(''),
    [status, notice] = useState('')
  const [tab, open] = useState('Team'),
    [person, who] = useState(''),
    [event, game] = useState('')
  const [story, pick] = useState(''),
    [note, describe] = useState(''),
    [draft, edit] = useState<Content>()
  const [images, previews] = useState<Record<string, string>>({})
  const [preview, show] = useState<Data>()
  const dirty = !!account && JSON.stringify(draft) !== JSON.stringify(account.content)
  async function read() {
    const info: Account = await api()
    session(info)
    edit(info.content)
    describe('')
  }
  function handle(e: unknown) {
    fail(e instanceof Error ? e.message : 'Try again.')
  }
  useEffect(() => {
    read()
      .catch((e) => {
        if (e.code !== 401) handle(e)
      })
      .finally(() => load(false))
  }, [])
  useEffect(() => {
    if (!dirty) return
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  async function task(run: () => Promise<void>) {
    if (busy) return
    lock(true)
    fail('')
    notice('')
    try {
      await run()
    } catch (e) {
      handle(e)
    } finally {
      lock(false)
    }
  }
  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const password = new FormData(e.currentTarget).get('password')
    await task(async () => {
      await api('/login', 'POST', { password })
      await read()
    })
  }
  const info = (
    <div className="editorStatus" role="status">
      {error ? <span className="alert">{error}</span> : busy ? 'Working…' : status}
    </div>
  )
  if (loading) return <p className="pad loading">Opening team editor…</p>
  if (!account || !draft)
    return (
      <div className="login pad">
        <form onSubmit={login}>
          <p className="eyebrow">Belfry High School</p>
          <h1>Team editor</h1>
          <label>
            Password
            <input name="password" autoComplete="current-password" type="password" required />
          </label>
          <button className="solid" disabled={busy}>
            Sign in
          </button>
          {info}
        </form>
      </div>
    )
  const raw = account.original
  const games = raw.schedule
  const g = games.find((v) => v.id === event) ?? games.find((v) => v.status === 'Scheduled') ?? games[0]
  const p = raw.players.find((v) => v.id === person) ?? roster(raw)[0]
  const old = draft.games[g.id] || {}
  const override = draft.players[p.id] || {}
  const entry = draft.stories.find((s) => s.id === story) ?? draft.stories[0]
  const previewPlayer = preview?.players.find((item) => item.id === p.id)
  const previewGames = preview?.schedule.filter((item) => item.id === g.id) ?? []
  const next = preview && gamesAt(preview.schedule, Date.now()).featured
  const privatePhoto = (url: string) => images[url] || url.replace('/media/', '/api/admin/photo/')
  function change(next: Partial<Content>) {
    notice('')
    fail('')
    edit({ ...draft!, ...next })
  }
  function setStory(patch: Partial<Draft>) {
    change({ stories: draft!.stories.map((s) => (s.id === entry.id ? { ...s, ...patch } : s)) })
  }
  function setItem(group: 'games' | 'players', id: string, key: string, v: string, asStat = false) {
    const items = { ...draft![group] } as Record<string, Person>
    const item = { ...items[id] }
    const target: Entry = asStat ? { ...item.stats } : item
    if (!v) delete target[key]
    else target[key] = v
    if (asStat) {
      if (Object.keys(target).length) Object.assign(item, { stats: target })
      else delete item.stats
    }
    if (Object.keys(item).length) items[id] = item
    else delete items[id]
    change({ [group]: items })
  }
  function photo(value: string | undefined, set: (url: string) => void) {
    return (
      <div className="photoEdit wide">
        {value && <img src={privatePhoto(value)} alt="Selected upload" />}
        <label>
          <Upload size={18} /> Approved photo
          <input
            type="file"
            accept="image/jpeg,image/webp,image/png"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (!f) return
              e.target.value = ''
              task(async () => {
                if (f.size > 8 * 1024 * 1024) throw Error('Photo must be under 8 MB.')
                const res = await api('/photo', 'POST', f)
                previews((prev) => ({ ...prev, [res.photo]: URL.createObjectURL(f) }))
                set(res.photo)
              })
            }}
          />
          <small>Use a team-approved JPG, PNG or WebP under 8 MB.</small>
        </label>
        {value && (
          <button type="button" onClick={() => set('')}>
            Remove
          </button>
        )}
      </div>
    )
  }
  function restore(id: number) {
    if (dirty && !confirm('Replace your unsaved changes with this version?')) return
    task(async () => {
      edit(await api('/revision/' + id))
      describe('Restore version ' + id)
      open('Team')
      notice('Review and publish to restore.')
    })
  }
  function save(e: FormEvent) {
    e.preventDefault()
    task(async () => {
      const result = await api('', 'PUT', { content: draft, revision: account!.revision, note })
      update(result.data)
      session({
        ...account!,
        content: draft!,
        revision: result.revision,
        history: [
          { revision: result.revision, saved_at: new Date().toISOString(), note },
          ...account!.history,
        ],
      })
      describe('')
      notice('Published version ' + result.revision + '.')
    })
  }
  return (
    <div className="pad page editor">
      <Heading label={account.branch + ' · Version ' + account.revision} title="Team editor">
        <button
          className="go"
          disabled={busy}
          onClick={() =>
            task(async () => {
              if (dirty && !confirm('Discard unpublished changes and sign out?')) return
              await api('/logout', 'POST')
              session(undefined)
              edit(undefined)
              previews({})
            })
          }
        >
          <LogOut />
          Sign out
        </button>
      </Heading>
      <SelectTabs values={['Team', 'Games', 'Players', 'Highlights', 'History', 'Versions']} active={tab} set={open} />
      {tab==='Highlights'?<HighlightEditor api={api} update={update}/>:<form onSubmit={save}>
        <fieldset disabled={busy}>
          {tab === 'Team' && (
            <>
              <p className="note">
                {account.enabled ? 'Daily refresh' : 'Automatic refresh off'} · Last import{' '}
                {when(raw.checkedAt, { month: 'short', day: 'numeric', year: 'numeric' })} · {raw.reports} box
                scores
              </p>
              {account.issue && <p className="alert">{account.issue}</p>}
              <div className="editorFields">
                <Field name="Head coach" value={draft.coach} set={(coach) => change({ coach })} max={85} />
                <Field
                  name="Homepage announcement"
                  max={180}
                  value={draft.announcement}
                  set={(announcement) => change({ announcement })}
                  hint="Optional"
                />
              </div>
            </>
          )}
          {tab === 'Games' && (
            <>
              <select
                className="mainSelect"
                aria-label="Game"
                value={g.id}
                onChange={(e) => game(e.target.value)}
              >
                {games.map((x) => (
                  <option key={x.id} value={x.id}>
                    {when(x.date)} {x.site} {other(x)} {draft.games[x.id] ? ' •' : ''}
                  </option>
                ))}
              </select>
              <p className="note">
                Clear a correction to use the feed. Enter time as 7:00 PM and finals as W 58-37 or L 40-50,
                Belfry first. Other options are Scheduled, Postponed, Cancelled and Scrimmage.
              </p>
              <div className="editorFields">
                {(['opponent', 'date', 'time', 'status', 'venue', 'watch', 'recap'] as const).map((k, i) => (
                  <Field
                    key={k}
                    name={
                      [
                        'Opponent',
                        'Date',
                        'Tipoff (ET)',
                        'Result or status',
                        'Venue',
                        'Broadcast URL',
                        'Recap',
                      ][i]
                    }
                    original={g[k]}
                    value={old[k]}
                    set={(v) => setItem('games', g.id, k, v)}
                    type={k === 'watch' ? 'url' : k === 'date' ? 'date' : k === 'recap' ? 'area' : 'text'}
                    max={k === 'recap' ? 1800 : k === 'watch' ? 900 : k === 'venue' ? 160 : 100}
                  />
                ))}
                <label>
                  Site
                  <select
                    value={old.site || ''}
                    onChange={(e) => setItem('games', g.id, 'site', e.target.value)}
                  >
                    <option value="">Feed · {g.site === 'vs' ? 'Home' : 'Away'}</option>
                    <option value="vs">Home</option>
                    <option value="@">Away</option>
                  </select>
                </label>
              </div>
            </>
          )}
          {tab === 'Players' && (
            <>
              <select
                className="mainSelect"
                aria-label="Player"
                value={p.id}
                onChange={(e) => who(e.target.value)}
              >
                {roster(raw, true).map((x) => (
                  <option key={x.id} value={x.id}>
                    #{x.NUMBER} {x.PLAYER} {draft.players[x.id] ? ' •' : ''}
                  </option>
                ))}
              </select>
              <div className="editorFields">
                {photo(override.photo, (url) => setItem('players', p.id, 'photo', url))}
                {['name', 'number', 'position', 'grade', 'bio'].map((k, i) => (
                  <Field
                    key={k}
                    name={['Name', 'Number', 'Position', 'Class', 'Bio'][i]}
                    original={i === 0 ? p.PLAYER : i === 1 ? p.NUMBER : undefined}
                    value={override[k]}
                    set={(v) => setItem('players', p.id, k, v)}
                    type={k === 'bio' ? 'area' : 'text'}
                    max={[100, 2, 50, 35, 800][i]}
                  />
                ))}
              </div>
              <h3>Season corrections</h3>
              <p className="note">
                Clear to use the imported value. These fields leave individual game reports intact.
              </p>
              <div className="editorFields compact">
                {['PPG', 'RPG', 'APG', 'SPG', 'BPG', 'GP', 'REB', 'AST', 'BLK', 'STL', '3FGM'].map((k) => (
                  <Field
                    key={k}
                    name={statNames[k]}
                    value={override.stats?.[k]}
                    original={p[k]}
                    set={(v) => setItem('players', p.id, k, v, true)}
                  />
                ))}
              </div>
            </>
          )}
          {tab === 'History' && (
            <>
              <select
                className="mainSelect"
                aria-label="Story"
                value={entry?.id}
                onChange={(e) => pick(e.target.value)}
              >
                {draft.stories.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.year} · {x.title || 'Untitled'} {x.published ? '' : ' (Hidden)'}
                  </option>
                ))}
              </select>
              <button
                className="go"
                type="button"
                onClick={() => {
                  const id = crypto.randomUUID()
                  change({
                    stories: [
                      { id, title: '', body: '', year: new Date().getFullYear(), published: false },
                      ...draft.stories,
                    ],
                  })
                  pick(id)
                }}
              >
                <Plus />
                Add story
              </button>
              {entry && (
                <div className="editorFields">
                  <Field
                    name="Year"
                    required
                    type="number"
                    value={String(entry.year || '')}
                    set={(s) => setStory({ year: Number(s) })}
                  />
                  <Field name="Title" required value={entry.title} set={(title) => setStory({ title })} />
                  <Field
                    name="Story"
                    required
                    type="area"
                    max={3000}
                    value={entry.body}
                    set={(body) => setStory({ body })}
                  />
                  <Field
                    name="Source (https)"
                    type="url"
                    max={900}
                    value={entry.source}
                    set={(source) => setStory({ source })}
                  />
                  {photo(entry.photo, (photo) => setStory({ photo }))}
                  <label>
                    <input
                      type="checkbox"
                      checked={entry.published}
                      onChange={(e) => setStory({ published: e.target.checked })}
                    />{' '}
                    Visible on History
                  </label>
                  <button
                    className="go"
                    type="button"
                    onClick={() => {
                      if (confirm('Remove this story from the draft?'))
                        change({ stories: draft.stories.filter((x) => x.id !== entry.id) })
                    }}
                  >
                    Remove story
                  </button>
                </div>
              )}
            </>
          )}
          {tab === 'Versions' && (
            <div className="versions">
              {[...account.history, { revision: 0, note: 'Original content', saved_at: '' }].map((r) => (
                <div key={r.revision} className="spread">
                  <span>
                    v{r.revision} · {r.note} {r.saved_at && ' · ' + when(r.saved_at)}
                  </span>
                  <button
                    type="button"
                    className="go"
                    disabled={r.revision === account.revision}
                    onClick={() => restore(r.revision)}
                  >
                    Load
                  </button>
                </div>
              ))}
            </div>
          )}
        </fieldset>
        <div className="savebar">
          {info}
          <input
            required
            aria-label="Change note"
            maxLength={160}
            placeholder="What changed?"
            value={note}
            onChange={(e) => describe(e.target.value)}
          />
          <button
            className="go"
            type="button"
            disabled={busy}
            onClick={() => task(async () => show(await api('/preview', 'POST', { content: draft })))}
          >
            Preview
          </button>
          <button disabled={!dirty || busy} className="solid" type="submit">
            {dirty ? (
              <>
                <Save /> Publish
              </>
            ) : (
              <>
                <Check /> Saved
              </>
            )}
          </button>
          {dirty && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (confirm('Discard all unsaved changes?')) {
                  edit(account.content)
                  describe('')
                  fail('')
                }
              }}
            >
              Discard
            </button>
          )}
        </div>
      </form>}
      {preview && (
        <Modal label="Unpublished preview" close={() => show(undefined)} className="preview pad">
          <div className="spread">
            <p className="eyebrow">Unpublished preview</p>
            <button onClick={() => show(undefined)} className="solid">
              Close
            </button>
          </div>
          <div inert>
            {tab === 'Players' && previewPlayer ? (
              <>
                <PlayerCard
                  season={preview.season}
                  player={{ ...previewPlayer, photo: privatePhoto(previewPlayer.photo) }}
                />
                <p className="bodyText">{previewPlayer.bio}</p>
                <div className="numbers">
                  {['PPG', 'RPG', 'APG'].map((k) => (
                    <div key={k}>
                      <b>{previewPlayer[k]}</b>
                      <small>{k}</small>
                    </div>
                  ))}
                </div>
              </>
            ) : tab === 'Games' ? (
              <>
                <GameRows games={previewGames} today={dateET(Date.now())} />
                <p className="bodyText">{previewGames[0]?.venue}</p>
                <p className="bodyText">{previewGames[0]?.recap}</p>
              </>
            ) : tab === 'History' && entry ? (
              <div className="stories">
                <article>
                  {entry.photo && <img src={privatePhoto(entry.photo)} alt="" />}
                  <div>
                    <p className="eyebrow">
                      {entry.year} · {entry.published ? 'Visible' : 'Hidden'}
                    </p>
                    <h3>{entry.title}</h3>
                    <p className="bodyText">{entry.body}</p>
                  </div>
                </article>
              </div>
            ) : (
              <>
                <h2>{preview.record} overall</h2>
                <p className="bodyText">Head coach · {preview.coach}</p>
                <p className="bodyText">{preview.announcement}</p>
                {next && <GameRows games={[next]} today={dateET(Date.now())} />}
              </>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
