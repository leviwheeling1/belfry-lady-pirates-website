import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Share2,
  CalendarPlus,
  ArrowLeft,
  ImageDown,
  Download,
  X,
} from 'lucide-react'
import { sponsor, calendar, type Game } from '../lib/season'
import { gameCredit, studioCredit, photoSeason, photoSrc } from '../lib/photos.mjs'
export const nav = [
  ['/', 'Home'],
  ['/schedule', 'Schedule'],
  ['/team', 'Roster'],
  ['/stats', 'Stats'],
  ['/highlights', 'Highlights'],
  ['/history', 'History'],
  ['/sponsor', 'Our Sponsor'],
]
export function Brand({ onHome }: { onHome?: () => void }) {
  return (
    <div className="brand">
      <a className="mark" aria-label="Belfry Lady Pirates home" href="/" onClick={onHome}>
        <img src="/flag.svg" alt="" width="68" height="59" />
      </a>
      <Sponsor />
    </div>
  )
}
export function Sponsor() {
  return (
    <a className="sponsor" href={sponsor}>
      <span>Powered by</span>
      <b>Dr. Tiffany Todd Duncan</b>
    </a>
  )
}
export function LinkArrow({
  to,
  children,
  back = false,
}: {
  to: string
  children: ReactNode
  back?: boolean
}) {
  return (
    <a className="go" href={to}>
      {back && <ArrowLeft />}
      {children}
      {!back && <ArrowRight />}
    </a>
  )
}
export function External({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="go" target="_blank" rel="noopener noreferrer" href={href}>
      {children}
      <ArrowUpRight />
    </a>
  )
}
export function Circle({ back = false }: { back?: boolean }) {
  return <span className="circle">{back ? <ArrowLeft /> : <ArrowRight />}</span>
}
export function Share({ href, title }: { href?: string; title?: string } = {}) {
  const [message, set] = useState('')
  async function share() {
    try {
      const url = href ? new URL(href, location.origin).href : location.href
      if (navigator.share) await navigator.share({ title: title || document.title, url })
      else {
        await navigator.clipboard.writeText(url)
        set('Copied')
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') set('Copy the address bar')
    }
  }
  useEffect(() => {
    if (message) {
      const id = setTimeout(() => set(''), 3000)
      return () => clearTimeout(id)
    }
  }, [message])
  return (
    <button className="go" onClick={share}>
      {message === 'Copied' ? <Check /> : <Share2 />}
      {message || 'Share'}
    </button>
  )
}
export function Cal({ games, all = false }: { games: Game[]; all?: boolean }) {
  function save() {
    const url = URL.createObjectURL(new Blob([calendar(games)], { type: 'text/calendar;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'belfry-' + (all ? 'season' : games[0].date) + '.ics'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 4000)
  }
  return (
    games.length > 0 && (
      <button className="go" onClick={save}>
        <CalendarPlus />
        {all ? (
          <span>
            Add <span className="calendarDetail">upcoming </span>games
          </span>
        ) : (
          'Add to calendar'
        )}
      </button>
    )
  )
}
export function SelectTabs({
  values,
  active,
  set,
}: {
  values: string[]
  active: string
  set: (v: string) => void
}) {
  return (
    <div className="tabs">
      {values.map((v) => (
        <button key={v} type="button" aria-pressed={active === v} onClick={() => set(v)}>
          {v}
        </button>
      ))}
    </div>
  )
}
type HeadingProps = { label: string; title: string; season?: string; children?: ReactNode }
export function Heading({ label, title, season, children }: HeadingProps) {
  return (
    <header className="heading">
      {season === photoSeason && (
        <picture className="teamLineup">
          <source media="(max-width: 1000px)" srcSet={photoSrc('/images/lineup-compact.webp')} />
          <img
            src={photoSrc('/images/lineup-wide.webp')}
            width="2688"
            height="690"
            alt=""
            fetchPriority="high"
          />
        </picture>
      )}
      <div>
        <p className="eyebrow">{label}</p>
        <h1>{title}</h1>
      </div>
      {children}
    </header>
  )
}
export function Footer({ path }: { path: string }) {
  return (
    <footer className="pad">
      <div className="footMain">
        <Brand />
        <nav>
          {nav.map(([to, label]) => (
            <a href={to} key={to}>
              {label}
            </a>
          ))}
        </nav>
      </div>
      <div className="photoBylines">
        <span>
          Game photos <b>{gameCredit}</b>
        </span>
        <span>
          Headshots <b>{studioCredit}</b>
        </span>
      </div>
      <div className="footEnd">
        <span>Belfry High School · Belfry, KY</span>
        <nav aria-label="Site information">
          <a href="/privacy" aria-current={path === '/privacy' ? 'page' : undefined}>
            Privacy Policy
          </a>
          <a href="/terms" aria-current={path === '/terms' ? 'page' : undefined}>
            Terms of Service
          </a>
          {import.meta.env.MODE !== 'sites' && <a href="/admin">Admin</a>}
        </nav>
      </div>
    </footer>
  )
}
export function useReveal(path: string) {
  useEffect(() => {
    if (!window.IntersectionObserver || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting) {
            e.target.classList.remove('out')
            io.unobserve(e.target)
          }
      },
      { rootMargin: '0px 0px 40px' },
    )
    document.querySelectorAll('.reveal').forEach((el) => {
      if (el.getBoundingClientRect().top > innerHeight) {
        el.classList.add('out')
        io.observe(el)
      }
    })
    return () => {
      io.disconnect()
      document.querySelectorAll('.reveal.out').forEach((el) => el.classList.remove('out'))
    }
  }, [path])
}
export function Modal({
  children,
  close,
  label,
  className,
}: {
  children: ReactNode
  close: () => void
  label: string
  className: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialog.showModal()
    return () => {
      dialog.close()
      document.body.style.overflow = old
    }
  }, [])
  return (
    <dialog aria-label={label} ref={ref} onCancel={close} className={className}>
      {children}
    </dialog>
  )
}
export function Wallpapers({ tile = false }: { tile?: boolean }) {
  const [open, show] = useState(false)
  const [format, choose] = useState('Phone')
  const file = photoSrc('/images/belfry-team-' + format.toLowerCase() + '.jpg')
  return (
    <>
      <button
        className={tile ? 'teamTile' : 'getArt'}
        type="button"
        aria-haspopup="dialog"
        onClick={() => show(true)}
      >
        {tile ? (
          <>
            <span className="tileArt">
              <img width="640" height="800" src={photoSrc('/images/team-grid.webp')} alt="" loading="lazy" />
            </span>
            <span className="cardName">
              <span>
                <strong className="tileTitle">Wallpapers</strong>
                <small>Phone · Desktop</small>
              </span>
              <ImageDown size={22} />
            </span>
          </>
        ) : (
          <>
            <ImageDown size={19} /> <span>Wallpapers</span>
          </>
        )}
      </button>
      {open && (
        <Modal className="artModal wallpaper" label="Team wallpapers" close={() => show(false)}>
          <div className="spread">
            <SelectTabs values={['Phone', 'Desktop']} active={format} set={choose} />
            <button className="circle" aria-label="Close wallpapers" onClick={() => show(false)}>
              <X />
            </button>
          </div>
          <img
            className="wallArt"
            key={format}
            src={file}
            alt={'Belfry Lady Pirates ' + format.toLowerCase() + ' wallpaper'}
          />
          <a className="go" href={file} download>
            <Download /> Save wallpaper
          </a>
        </Modal>
      )}
    </>
  )
}

export function Graphic({
  label,
  file,
  src,
  alt,
  wallpaper,
}: {
  label: string
  file: string
  src: string
  alt: string
  wallpaper?: string
}) {
  const [open, show] = useState(false)
  const [format, choose] = useState('Card')
  const [failed, setFailed] = useState(false)
  const phone = format === 'Wallpaper' && wallpaper
  const image = phone || src
  function select(value: string) {
    setFailed(false)
    choose(value)
  }
  function close() {
    show(false)
    select('Card')
  }
  const save = failed ? (
    <p role="alert">Couldn’t load the image.</p>
  ) : (
    <a className="go" download={phone ? file.replace(/\.png$/, '-wallpaper.jpg') : file} href={image}>
      <Download />
      {phone ? 'Save wallpaper' : 'Save image'}
    </a>
  )
  return (
    <>
      <button type="button" className="go" onClick={() => show(true)} aria-haspopup="dialog">
        <ImageDown />
        {label}
      </button>
      {open && (
        <Modal close={close} label={label} className={'artModal' + (wallpaper ? ' playerArt' : '')}>
          <div className="spread">
            {wallpaper ? <SelectTabs values={['Card', 'Wallpaper']} active={format} set={select} /> : save}
            <button aria-label="Close graphic" className="circle" onClick={close}>
              <X />
            </button>
          </div>
          {!failed && (
            <div className={'scoreGraphic' + (phone ? ' lockScreen' : '')}>
              <img
                key={image}
                width={phone ? 1290 : 1080}
                height={phone ? 2796 : 1350}
                alt={phone ? alt.split(' · ')[0] + ' phone wallpaper' : alt}
                src={image}
                onError={() => setFailed(true)}
              />
              {!phone && <a href={sponsor} aria-label="Powered by Dr. Tiffany Todd Duncan" />}
            </div>
          )}
          {wallpaper && save}
        </Modal>
      )}
    </>
  )
}
