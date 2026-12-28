import {
  createContext,
  useContext,
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, Play, X, Search, ChevronDown, RotateCw } from 'lucide-react'
import { LinkArrow, Modal, Share } from './components/common'
import { type Highlight, when, pretty } from './lib/season'
import { clipLink, embed, varsity, teamHome, imageHosts } from './lib/hudl.mjs'
import { photoSrc, photoOrder, teamPhoto, photoSeason } from './lib/photos.mjs'

const Library = createContext<{ clips: Highlight[]; play: (id: string) => void }>({
  clips: [],
  play: () => {},
})
export const useRecaps = () => useContext(Library).clips
function label(clip: Highlight) {
  const title = clip.title.replace(/\s*•\s*Game Recap.*$/i, '').replace(/\s+Highlights$/i, '') || clip.title
  return clip.opponent && !title.toLowerCase().includes(clip.opponent.toLowerCase())
    ? title + ' · ' + clip.opponent
    : title
}
const clock = (n: number) => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0')
function DateLine({ clip }: { clip: Highlight }) {
  const date = clip.gameDate || clip.publishedAt
  if (!date) return null
  return (
    <time dateTime={date}>
      {!clip.gameDate ? 'Posted ' : ''}
      {when(date, { month: 'short', day: 'numeric', year: 'numeric' })}
    </time>
  )
}
function frameAllowed(clip: Highlight) {
  return /^[a-f0-9]{24}$/.test(clip.id) && clip.teamId === varsity && clip.embedUrl === embed(clip.id)
}
export function HudlFrame({ clip, inline = false }: { clip: Highlight; inline?: boolean }) {
  // Check playback preferences before the first iframe request, including on direct game links.
  const [autoplay, setAutoplay] = useState<boolean | null>(inline ? null : false)
  useEffect(() => {
    if (!inline) return
    const { connection } = window.navigator as Navigator & { connection?: { saveData?: boolean } }
    setAutoplay(!matchMedia('(prefers-reduced-motion: reduce)').matches && !connection?.saveData)
  }, [inline])
  const [slow, setSlow] = useState(false)
  const [attempt, retry] = useState(0)
  const [loaded, ready] = useState(false)
  useEffect(() => {
    if (loaded) return
    const id = setTimeout(() => setSlow(true), 10000)
    return () => clearTimeout(id)
  }, [loaded, attempt])
  return (
    <>
      <div className="cinemaFrame">
        {!loaded && <span role="status">Opening Hudl…</span>}
        {autoplay !== null && frameAllowed(clip) && (
          <iframe
            key={attempt}
            title={clip.title}
            src={autoplay ? clip.embedUrl + '?autoPlay=true&muted=true' : clip.embedUrl}
            loading={inline ? 'eager' : 'lazy'}
            referrerPolicy="strict-origin-when-cross-origin"
            allow={autoplay ? 'autoplay; fullscreen' : 'fullscreen'}
            allowFullScreen
            onLoad={() => {
              ready(true)
              setSlow(false)
            }}
            onError={() => setSlow(true)}
          />
        )}
      </div>
      {(slow || !frameAllowed(clip)) && (
        <div className="retryHudl" role="status">
          Playback unavailable. Try Hudl directly or{' '}
          <button
            onClick={() => {
              setSlow(false)
              ready(false)
              retry((n) => n + 1)
            }}
          >
            <RotateCw size={15} /> retry
          </button>
        </div>
      )}
    </>
  )
}

function HudlPlayer({ clip, close }: { clip: Highlight; close: () => void }) {
  return (
    <Modal label={clip.title} className="hudlModal" close={close}>
      <div
        className="cinemaWrap"
        onClick={(e) => {
          if (e.target === e.currentTarget) close()
        }}
      >
        <div className="cinema">
          <div className="cinemaHead">
            <span className="eyebrow">{clip.team}</span>
            <button type="button" className="circle" onClick={close} aria-label="Close video">
              <X />
            </button>
          </div>
          <HudlFrame clip={clip} />
          <div className="cinemaFoot">
            <div>
              <h3>
                <a href={clipLink(clip.id)} onClick={close}>
                  {label(clip)}
                </a>
              </h3>
              <DateLine clip={clip} />
            </div>
            <div className="actions">
              {clip.gameId && (
                <a className="go" href={'/game/' + clip.gameId} onClick={close}>
                  Game details
                </a>
              )}
              <Share href={clipLink(clip.id)} title={clip.title} />
              <a className="go" target="_blank" rel="noopener noreferrer" href={clip.originalUrl}>
                Open on Hudl <ArrowUpRight />
              </a>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  )
}
export function Playback({ clips, children }: { clips: Highlight[]; children: ReactNode }) {
  const [id, setId] = useState('')
  const active = clips.find((h) => h.id === id)
  useEffect(() => {
    if (id && !active) setId('')
  }, [active, id])
  return (
    <Library.Provider value={{ clips, play: setId }}>
      {children}
      {active && <HudlPlayer key={active.id} clip={active} close={() => setId('')} />}
    </Library.Provider>
  )
}

export function gameRecaps(clips: Highlight[], gameId: string) {
  const matches = clips.filter((clip) => clip.gameId === gameId && frameAllowed(clip))
  return matches.sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
}

export function WatchGame({ clip, href }: { clip: Highlight; href?: string }) {
  const { play } = useContext(Library)
  const content = (
    <>
      <Play size={15} fill="currentColor" />
      Watch highlights
    </>
  )
  return href ? (
    <a className="go recapButton" href={href}>
      {content}
    </a>
  ) : (
    <button type="button" className="go recapButton" onClick={() => play(clip.id)}>
      {content}
    </button>
  )
}

const actionPhotos = photoOrder
  .map((id) => teamPhoto(photoSeason, id))
  .flatMap((photo) => (photo?.game ? [photo.feature] : []))

function ScoreArt({ clip }: { clip: Highlight }) {
  const opponent =
    clip.opponent
      ?.toUpperCase()
      .split(/[^A-Z0-9]+/)
      .filter(Boolean) ?? []
  const code =
    opponent.length > 1
      ? opponent
          .map((word) => word[0])
          .join('')
          .slice(0, 3)
      : opponent[0]?.slice(0, 3)
  const [home, away] = clip.result?.slice(2).split('-') ?? []
  return (
    <span className="archiveArt" aria-hidden="true" data-win={clip.result?.startsWith('W')}>
      <img loading="lazy" decoding="async" className="archiveBall" src="/images/ball.webp" alt="" />
      {home && away && code && (
        <span className="finalNumbers">
          <span>
            <small>BEL</small>
            {home}
          </span>
          <i />
          <span>
            <small>{code}</small>
            {away}
          </span>
        </span>
      )}
    </span>
  )
}

function Poster({ clip, feature = false }: { clip: Highlight; feature?: boolean }) {
  const [failed, fail] = useState('')
  const { play } = useContext(Library)
  const thumbnail =
    clip.thumbnailUrl &&
    clip.thumbnailUrl !== failed &&
    imageHosts.some((host) => clip.thumbnailUrl?.startsWith(host + '/'))
      ? clip.thumbnailUrl
      : undefined
  const headline = label(clip)
  const photo =
    clip.season === photoSeason && actionPhotos.length
      ? actionPhotos[parseInt(clip.id.slice(-1), 16) % actionPhotos.length]
      : null
  return (
    <button
      type="button"
      className={'videoPoster' + (feature ? ' posterLead' : '') + (thumbnail ? ' hasStill' : ' onCourt')}
      onClick={() => play(clip.id)}
      aria-label={'Play ' + clip.title}
      aria-haspopup="dialog"
    >
      <span className="posterArt">
        {thumbnail ? (
          <img
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            src={thumbnail}
            alt=""
            onError={() => fail(thumbnail)}
          />
        ) : photo ? (
          <img loading="lazy" decoding="async" src={photoSrc(photo)} alt="" />
        ) : (
          <ScoreArt clip={clip} />
        )}
      </span>
      <span className="sportTag">{clip.team}</span>
      <span className="playMark">
        <Play fill="currentColor" strokeWidth={1.2} />
      </span>
      {feature && (
        <span className="posterType">
          <DateLine clip={clip} />
          <strong>{headline}</strong>
        </span>
      )}
      {clip.duration != null && <span className="runTime">{clock(clip.duration)}</span>}
    </button>
  )
}

function Tile({ clip }: { clip: Highlight }) {
  return (
    <article className="clipTile">
      <Poster clip={clip} />
      <div className="clipSub">
        <DateLine clip={clip} />
        {clip.views != null && (
          <span>
            {clip.views.toLocaleString('en-US')} {clip.views === 1 ? 'view' : 'views'}
          </span>
        )}
      </div>
      <h3>
        <a href={clipLink(clip.id)}>
          {label(clip)}
          <ArrowUpRight size={20} />
        </a>
      </h3>
      {clip.gameId && (
        <a href={'/game/' + clip.gameId} className="clipScore">
          {clip.result ? pretty(clip.result) + ' · Game details' : 'Game details'} <ArrowRight size={16} />
        </a>
      )}
    </article>
  )
}

export function Recent({
  clips,
  team = false,
  season,
}: {
  clips: Highlight[]
  team?: boolean
  season?: string
}) {
  const rail = useRef<HTMLDivElement>(null)
  const [bounds, set] = useState([true, true])
  const videos = [...clips.filter((x) => x.pinned), ...clips.filter((x) => !x.pinned)].slice(0, 8)
  function limits() {
    const el = rail.current
    if (el) set([el.scrollLeft < 3, el.scrollLeft + el.clientWidth >= el.scrollWidth - 3])
  }
  useEffect(() => {
    limits()
    window.addEventListener('resize', limits)
    return () => window.removeEventListener('resize', limits)
  }, [videos.length])
  function step(direction: number) {
    const track = rail.current!
    const offsets = Array.from(track.children, (x) => (x as HTMLElement).offsetLeft)
    const left =
      direction > 0
        ? offsets.find((x) => x > track.scrollLeft + 4)
        : offsets.reverse().find((x) => x < track.scrollLeft - 4)
    track.scrollTo({
      left: left ?? (direction > 0 ? track.scrollWidth : 0),
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }
  if (!videos.length) return null
  const heading = season ? pretty(season) + ' highlights' : 'Recent highlights'
  return (
    <section aria-label={heading} className={'videoSection' + (team ? ' teamVideos' : ' pad')}>
      <div className="sectionHead">
        <h2>{heading}</h2>
        <div className="actions">
          <LinkArrow to={season ? '/highlights?season=' + season : '/highlights'}>
            View all highlights
          </LinkArrow>
          {!bounds.every(Boolean) && (
            <div className="pager">
              <button
                className="circle"
                disabled={bounds[0]}
                onClick={() => step(-1)}
                aria-label="Previous highlight"
              >
                <ArrowLeft />
              </button>
              <button
                className="circle"
                disabled={bounds[1]}
                onClick={() => step(1)}
                aria-label="Next highlight"
              >
                <ArrowRight />
              </button>
            </div>
          )}
        </div>
      </div>
      <div className="videoRail" ref={rail} onScroll={limits}>
        {videos.map((clip) => (
          <Poster feature key={clip.id} clip={clip} />
        ))}
      </div>
    </section>
  )
}

export function VideoGrid({ clips }: { clips: Highlight[] }) {
  return (
    <div className="videoGrid">
      {clips.map((h) => (
        <Tile key={h.id} clip={h} />
      ))}
    </div>
  )
}
function NoClips() {
  return (
    <div className="emptyClips">
      <p>This video is unavailable.</p>
      <LinkArrow to="/highlights">All highlights</LinkArrow>
      <a className="go" href={teamHome} target="_blank" rel="noreferrer">
        Open on Hudl <ArrowUpRight />
      </a>
    </div>
  )
}
export function HighlightPage({ clips, id }: { clips: Highlight[]; id: string }) {
  const clip = clips.find((c) => c.id === id)
  if (!clip)
    return (
      <div className="pad page">
        <h1>Highlights</h1>
        <NoClips />
      </div>
    )
  const more = clips.filter((h) => h.teamId === clip.teamId && h.id !== id).slice(0, 3)
  return (
    <article className="pad page videoPage">
      <div className="spread trail">
        <LinkArrow to="/highlights" back>
          Highlights
        </LinkArrow>
        <Share />
      </div>
      <div className="watchStory">
        <Poster clip={clip} />
        <div className="watchInfo">
          <a className="eyebrow" href="/highlights">
            {clip.team}
          </a>
          <h1>{label(clip)}</h1>
          <div className="clipSub">
            <DateLine clip={clip} />
            {clip.views != null && <span>{clip.views.toLocaleString('en-US')} views</span>}
          </div>
          <div className="actions">
            {clip.gameId && <LinkArrow to={'/game/' + clip.gameId}>Game details</LinkArrow>}
            <a className="go" href={clip.originalUrl} target="_blank" rel="noreferrer">
              Open on Hudl <ArrowUpRight />
            </a>
          </div>
        </div>
      </div>
      {!!more.length && (
        <>
          <h2>More highlights</h2>
          <VideoGrid clips={more} />
        </>
      )}
    </article>
  )
}

const blank = { season: '', q: '' }
const batch = 9
type Filters = typeof blank
const distinct = (values: string[]) => [...new Set(values.filter(Boolean))].sort()
export function Highlights({ clips }: { clips: Highlight[] }) {
  const [filters, set] = useState(blank)
  const [count, expand] = useState(batch)
  const { season, q } = filters
  useLayoutEffect(() => {
    const params = new URLSearchParams(location.search)
    set({ season: params.get('season') || '', q: params.get('q')?.slice(0, 80) || '' })
    expand(history.state?.clipsShown || batch)
  }, [])
  function change(patch: Partial<Filters>) {
    const next = { ...filters, ...patch }
    const params = new URLSearchParams(Object.entries(next).filter(([, v]) => !!v))
    history.replaceState(
      { ...history.state, clipsShown: batch },
      '',
      '/highlights' + (params.size ? '?' + params : ''),
    )
    set(next)
    expand(batch)
  }
  const seasons = distinct(clips.map((h) => h.season)).reverse()
  const found = clips.filter(
    (h) =>
      (!season || h.season === season) &&
      [h.opponent, h.title].join(' ').toLowerCase().includes(q.trim().toLowerCase()),
  )
  return (
    <section className="videoPage mediaLibrary">
      <div className="mediaHeading pad">
        <div>
          <p className="eyebrow">Belfry Lady Pirates</p>
          <h1>Highlights</h1>
        </div>
        <a className="go" href={teamHome} target="_blank" rel="noopener noreferrer">
          Full archive on Hudl <ArrowUpRight />
        </a>
      </div>
      <div className="pad">
        <div className="clipFilters" role="search" aria-label="Filter highlights">
          <label>
            <Search size={19} />
            <input
              type="search"
              aria-label="Search by opponent"
              value={q}
              maxLength={80}
              placeholder="Search by opponent"
              onChange={(e) => change({ q: e.target.value })}
            />
          </label>
          <label>
            <select aria-label="Season" value={season} onChange={(e) => change({ season: e.target.value })}>
              <option value="">All seasons</option>
              {seasons.map((s) => (
                <option value={s} key={s}>
                  {pretty(s)}
                </option>
              ))}
            </select>
            <ChevronDown size={18} />
          </label>
        </div>
        <div className="spread clipCount">
          <span role="status">
            {found.length} {found.length === 1 ? 'video' : 'videos'}
          </span>
          {season || q ? (
            <button onClick={() => change(blank)}>
              Clear filters <X size={16} />
            </button>
          ) : (
            <span>Newest first</span>
          )}
        </div>
        <VideoGrid clips={found.slice(0, count)} />
        {!found.length && (
          <p className="emptyClips">
            {clips.length ? 'No highlights match those filters.' : 'No public highlights are available.'}
          </p>
        )}
        {found.length > count && (
          <button
            className="solid moreClips"
            onClick={() => {
              history.replaceState({ ...history.state, clipsShown: count + batch }, '')
              expand(count + batch)
            }}
          >
            Load more <ChevronDown />
          </button>
        )}
      </div>
    </section>
  )
}
