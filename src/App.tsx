import { Suspense, lazy, useEffect, useState, useCallback, useRef, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { ArrowUpRight, Play, X, Search } from 'lucide-react'
import { Finder } from './components/Finder'
import {
  gamesAt,
  gameLink,
  other,
  when,
  score,
  final,
  tip,
  pageTitle,
  playerLink,
  type State,
  type Data,
} from './lib/season'
import { Brand, Footer, nav, useReveal, Modal, LinkArrow } from './components/common'
import { Intro } from './components/Intro'
import { Home } from './Home'
import { Schedule, GamePage } from './Schedule'
import { Team, Profile, Stats } from './Players'
import { History } from './History'
import { OurSponsor } from './OurSponsor'
const Editor = import.meta.env.MODE === 'sites' ? null : lazy(() => import('./Editor'))
function Owner({ update }: { update: (d: Data) => void }) {
  const [ready, enable] = useState(false)
  useEffect(() => enable(true), [])
  const loading = <div className="pad loading">Opening team editor…</div>
  return ready && Editor ? (
    <Suspense fallback={loading}>
      <Editor update={update} />
    </Suspense>
  ) : (
    loading
  )
}

function Header({ path, data, now, replay }: { path: string; data: Data; now: number; replay: () => void }) {
  const [open, toggle] = useState(false)
  const [search, find] = useState(false)
  useEffect(() => {
    toggle(false)
    find(false)
  }, [path])
  useEffect(() => {
    const desktop = matchMedia('(min-width: 881px)')
    const resize = () => {
      if (desktop.matches) toggle(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.altKey || e.ctrlKey || e.defaultPrevented) return
      if (
        document.querySelector('dialog[open]') ||
        (e.target as Element)?.closest?.('input, textarea, select, [contenteditable]')
      )
        return
      e.preventDefault()
      find(true)
    }
    desktop.addEventListener?.('change', resize)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('keydown', key)
      desktop.removeEventListener?.('change', resize)
    }
  }, [])
  const { featured } = gamesAt(data.schedule, now)
  const active = path.startsWith('/player/') ? '/team' : path.startsWith('/game/') ? '/schedule' : path
  const links = nav.map(([url, label], i) => (
    <a key={url} href={url} aria-current={active === url ? 'page' : undefined} onClick={() => toggle(false)}>
      <small>0{i + 1}</small>
      {label}
      <ArrowUpRight />
    </a>
  ))
  return (
    <header className="mast pad">
      <Brand />
      <nav className="links" aria-label="Main">
        {links}
      </nav>
      <button
        className="findTeam"
        aria-label="Search"
        aria-keyshortcuts="/"
        title="Search (/)"
        aria-haspopup="dialog"
        onClick={() => find(true)}
      >
        <Search size={21} strokeWidth={2} />
      </button>
      <button className="play circle" onClick={replay} title="Replay intro" aria-label="Replay intro">
        <Play fill="currentColor" size={14} />
      </button>
      <button
        className="hamburger"
        onClick={() => toggle(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Open menu"
      >
        <span />
        <span />
      </button>
      {search && <Finder data={data} now={now} close={() => find(false)} />}
      {open && (
        <Modal label="Menu" className="drawer" close={() => toggle(false)}>
          <div className="pad">
            <div className="spread">
              <Brand onHome={() => toggle(false)} />
              <button onClick={() => toggle(false)} aria-label="Close menu">
                <X size={32} />
              </button>
            </div>
            <nav aria-label="Mobile">{links}</nav>
            {featured && (
              <a onClick={() => toggle(false)} className="menuGame spread" href={gameLink(featured)}>
                <span>
                  {featured.site} {other(featured)}
                </span>
                {final(featured) ? score(featured) : when(featured.date) + ' · ' + tip(featured)}
              </a>
            )}
            <div className="spread drawerFoot">
              <span className="label">Belfry, KY</span>
              <button
                className="go"
                onClick={() => {
                  toggle(false)
                  replay()
                }}
              >
                <Play size={16} /> Replay intro
              </button>
            </div>
          </div>
        </Modal>
      )}
    </header>
  )
}
function Route({
  state,
  go,
  update,
}: {
  state: State
  go: (url: string) => void
  update: (d: Data) => void
}) {
  const { data, path, now } = state
  if (path === '/') return <Home data={data} now={now} />
  if (path === '/schedule') return <Schedule data={data} now={now} />
  if (path === '/team') return <Team data={data} />
  if (path === '/stats') return <Stats data={data} />
  if (path === '/history') return <History data={data} />
  if (path === '/sponsor') return <OurSponsor />
  if (Editor && path === '/admin') return <Owner update={update} />
  const game = data.schedule.find((x) => gameLink(x) === path)
  const player = data.players.find((p) => playerLink(p) === path)
  if (game) return <GamePage data={data} game={game} now={now} />
  if (player) return <Profile player={player} data={data} go={go} />
  return (
    <section className="pad empty">
      <h1>Page not found</h1>
      <LinkArrow to="/">Back to Belfry</LinkArrow>
    </section>
  )
}
export function App({ initial }: { initial: State }) {
  const [state, set] = useState(initial)
  const { data, path, now } = state
  const [intro, show] = useState(false)
  const close = useCallback(() => show(false), [])
  const here = useRef(path)
  const readVersion = useRef(0)
  function update(data: Data) {
    readVersion.current++
    set((s) => ({ ...s, data, now: Date.now() }))
  }
  useReveal(path)
  useEffect(() => {
    if (initial.path === '/' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      try {
        if (!sessionStorage.getItem('belfry-bounce')) {
          sessionStorage.setItem('belfry-bounce', '1')
          show(true)
        }
      } catch {}
    }
    async function refresh() {
      if (document.hidden || here.current === '/admin') return
      const version = ++readVersion.current
      set((s) => ({ ...s, now: Date.now() }))
      try {
        const res = await fetch('/api/belfry', { signal: AbortSignal.timeout(14000) })
        if (res.ok) {
          const d = await res.json()
          if (readVersion.current === version) update(d)
        }
      } catch {
        /* Keep the server-rendered copy available offline. */
      }
    }
    const timer = setInterval(refresh, 60000)
    document.addEventListener('visibilitychange', refresh)
    const restore = () => navigate(location.pathname.replace(/\/+$/, '') || '/', true)
    window.addEventListener('popstate', restore)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('popstate', restore)
    }
  }, [])
  useEffect(() => {
    document.title = pageTitle(state).title
  }, [state])
  function navigate(url: string, back = false) {
    if (url === here.current && !back) {
      window.scrollTo(0, 0)
      return
    }
    if (here.current === '/admin' && !back) {
      location.assign(url)
      return
    }
    const playerSwap = url.startsWith('/player/') && here.current.startsWith('/player/')
    const playerMove = url.startsWith('/player/') || here.current.startsWith('/player/')
    if (!back) {
      history.replaceState(
        {
          ...history.state,
          scrollY: window.scrollY,
          rail: document.querySelector('.rail')?.scrollLeft,
          table: document.querySelector('.scrollTable')?.scrollLeft,
        },
        '',
      )
      history.pushState({}, '', url)
    }
    here.current = url
    const y = back ? history.state?.scrollY || 0 : 0
    const change = () => {
      flushSync(() => {
        show(false)
        set((s) => ({ ...s, path: url, now: Date.now() }))
      })
      if (back) {
        document.querySelector('.rail')?.scrollTo({ left: history.state?.rail || 0, behavior: 'instant' })
        document
          .querySelector('.scrollTable')
          ?.scrollTo({ left: history.state?.table || 0, behavior: 'instant' })
      }
      window.scrollTo({ top: y, behavior: 'instant' })
      document.getElementById('main')?.focus({ preventScroll: true })
    }
    if (
      playerMove &&
      document.startViewTransition &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      document.documentElement.dataset.swap = playerSwap ? 'player' : 'route'
      document
        .startViewTransition(change)
        .finished.finally(() => delete document.documentElement.dataset.swap)
    } else change()
  }
  function intercept(e: MouseEvent) {
    const a = (e.target as Element).closest('a')
    if (
      e.defaultPrevented ||
      e.button ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey ||
      !a ||
      a.target ||
      a.origin !== location.origin ||
      a.hash ||
      a.search ||
      a.hasAttribute('download')
    )
      return
    e.preventDefault()
    navigate(a.pathname)
  }
  return (
    <div onClick={intercept}>
      <a href="#main" className="skip">
        Skip to content
      </a>
      <Header path={path} data={data} now={now} replay={() => show(true)} />
      <main id="main" tabIndex={-1}>
        <Route key={path} state={state} go={navigate} update={update} />
      </main>
      <Footer />
      {intro && <Intro close={close} />}
    </div>
  )
}
