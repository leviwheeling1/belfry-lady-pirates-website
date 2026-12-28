import { ArrowRight, Mail } from 'lucide-react'
import type { ReactNode } from 'react'
import { sponsor } from './lib/season'

const contact = 'logan.copley@pike.kyschools.us'
const school = 'https://bhs.pike.kyschools.us/'

function Contact() {
  return (
    <a className="policyContact" href={'mailto:' + contact}>
      <Mail aria-hidden="true" size={21} />
      <span>{contact}</span>
    </a>
  )
}

type Section = { id: string; title: string; body: ReactNode }

const privacy: Section[] = [
  {
    id: 'requests',
    title: 'Corrections and removals',
    body: (
      <>
        <p>
          Players, parents and guardians can ask <strong>Logan Copley</strong> to correct or remove a photo,
          name, profile, statistic or download. If you’re under 13, ask a parent or guardian to email for you.
        </p>
        <Contact />
        <p>
          If a player’s safety is at risk, say so first. Include the page link or game date and what you want
          changed. Please leave out birth dates, home addresses, medical details, ID documents and extra
          photos. We may need to confirm your identity or relationship to the player before acting.
        </p>
      </>
    ),
  },
  {
    id: 'children',
    title: 'Children under 13',
    body: (
      <>
        <p>
          Families and fans can follow the Lady Pirates without an account. Visitors can’t post comments,
          message players or upload photos. We don’t ask children to send personal information.
        </p>
        <p>
          If you think your child sent us personal information, <a href="#requests">contact Logan</a> to
          review it, request deletion or stop further use. You can also let us know if permission to use a
          player’s photo has changed. The Federal Trade Commission explains{' '}
          <a href="https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions">
            when federal law requires parental consent
          </a>
          .
        </p>
      </>
    ),
  },
  {
    id: 'players',
    title: 'Public player information',
    body: (
      <>
        <p>
          We use published rosters, game reports, historical records, editor updates and photos supplied for
          team coverage. Scores, statistics and rosters can update automatically. Anyone can see player names,
          jersey numbers, positions, grade levels, bios, photos, game times and venues.
        </p>
        <p>
          Photos and names can also appear in team banners, player cards and wallpapers. Search engines may
          index these pages. If we remove an item here, copies that others saved, shared or published
          elsewhere may remain.
        </p>
      </>
    ),
  },
  {
    id: 'visits',
    title: 'When you visit',
    body: (
      <>
        <p>
          Our hosting providers may log your IP address, browser, requested page and visit time to deliver
          pages, prevent abuse and fix errors. The site remembers the intro in your browser tab and keeps
          filters in browser history. A History search can appear in a link you share.
        </p>
        <p>
          Highlight searches also appear in the page address. Hudl may receive your IP address and browser
          details when a thumbnail loads. Hudl’s player loads when you open a game with highlights or select a
          video elsewhere on the site. Game recaps may start automatically with sound off. Hudl may show ads
          and use cookies during playback. See its <a href="https://www.hudl.com/privacy">privacy policy</a>.
        </p>
        <p>
          We don’t set advertising cookies or tracking pixels. The editor uses a sign-in cookie that expires
          after eight hours. Sharing a link or opening a map, stream or sponsor site takes you to a service
          with its own privacy practices.
        </p>
      </>
    ),
  },
  {
    id: 'storage',
    title: 'Sharing and retention',
    body: (
      <>
        <p>
          Hosting and storage providers process site files and team records so we can run the site. We don’t
          sell personal information, use it for targeted advertising or send visitor lists to the sponsor.
        </p>
        <p>
          Season records and photos may stay online after graduation as part of the team archive. Earlier
          versions may remain in backups and editing records. We use your email to verify, handle and document
          your request. School recordkeeping rules may affect how long a message is kept.
        </p>
      </>
    ),
  },
  {
    id: 'kentucky',
    title: 'Your rights in Kentucky',
    body: (
      <>
        <p>
          Where the{' '}
          <a href="https://apps.legislature.ky.gov/law/statutes/statute.aspx?id=55838">
            Kentucky Consumer Data Protection Act
          </a>{' '}
          applies, you can ask to access, correct or delete your personal data and get a copy of information
          you provided. You can opt out of data sales, targeted ads and certain types of profiling. A parent
          or guardian can act for a child. Use the <a href="#requests">same email</a> to make a request.
        </p>
        <p>
          If we decline, reply with “Privacy appeal” and explain what we should reconsider. If the appeal is
          denied, you can{' '}
          <a href="https://www.ag.ky.gov/about/Office-Divisions/ODP/KCDPA/Pages/default.aspx">
            contact the Kentucky Attorney General
          </a>
          .
        </p>
        <p>
          For school records or to restrict the release of{' '}
          <a href="https://apps.legislature.ky.gov/Law/statutes/statute.aspx?id=3819">
            directory information
          </a>
          , contact <a href={school}>Belfry High School</a> at <a href="tel:+16062373900">606-237-3900</a>. A
          website request does not change your school preferences.
        </p>
      </>
    ),
  },
]

const terms: Section[] = [
  {
    id: 'players',
    title: 'Respect the players',
    body: (
      <>
        <p>
          These terms cover the Belfry Lady Pirates basketball website and its downloads. Many players are
          minors. Don’t use the site to harass, track, impersonate or try to contact a student privately.
          Never post a player’s private contact details or whereabouts.
        </p>
        <p>
          If you’re under 13, ask a parent or guardian to handle any request. Using this site does not give
          anyone permission to publish a child’s information or likeness.
        </p>
      </>
    ),
  },
  {
    id: 'downloads',
    title: 'Photos and downloads',
    body: (
      <>
        <p>
          Share links to our pages. Keep downloaded player cards and wallpapers for personal, noncommercial
          use. Photographers and other rights holders retain their rights. Keep credits intact.
        </p>
        <p>
          Watch highlights in Hudl’s player. Don’t copy, rehost or use game footage in promotions without
          authorization. <a href="https://www.hudl.com/terms">Hudl’s terms</a> apply to its player.
        </p>
        <p>
          Don’t republish a photo collection, sell images, create misleading edits or use a player’s likeness
          in advertising without the necessary permissions. These terms preserve uses allowed by law.
        </p>
      </>
    ),
  },
  {
    id: 'conduct',
    title: 'Using the site',
    body: (
      <p>
        Don’t collect player profiles or photos in bulk, build facial recognition databases, disrupt the site
        or try to access the editor without permission. Only authorized editors may upload material, and they
        must have permission to publish it.
      </p>
    ),
  },
  {
    id: 'games',
    title: 'Schedules and scores',
    body: (
      <p>
        Game times are Eastern. Schedules, rosters and stats come from sports reports and editor updates. They
        can change or contain errors. Confirm game details with <a href={school}>Belfry High School</a> before
        traveling. Saved calendar events and downloaded graphics may be out of date.
      </p>
    ),
  },
  {
    id: 'sponsor',
    title: 'Sponsorship and links',
    body: (
      <p>
        <a href={sponsor} rel="noreferrer">
          Dr. Tiffany Todd Duncan
        </a>{' '}
        sponsors this website. A player’s appearance here does not imply that she endorses a business or
        service. Outside sites, including streaming, map and sponsor sites, set their own terms and privacy
        policies.
      </p>
    ),
  },
  {
    id: 'contact',
    title: 'Questions and concerns',
    body: (
      <>
        <p>
          For corrections, safety concerns or questions about photo rights, email{' '}
          <strong>Logan Copley</strong> with the page link and a brief explanation. For player information and
          removal requests, see the <a href="/privacy#requests">Privacy Policy</a>.
        </p>
        <Contact />
        <p>We’ll post changes to these terms here and update the date above.</p>
      </>
    ),
  },
]

export function Policy({ path }: { path: '/privacy' | '/terms' }) {
  const isPrivacy = path === '/privacy'
  const sections = isPrivacy ? privacy : terms
  return (
    <article className="policy">
      <header className="policyHero pad">
        <p className="eyebrow">Belfry Lady Pirates</p>
        <h1>{isPrivacy ? 'Privacy Policy' : 'Terms of Service'}</h1>
        <p>
          Updated <time dateTime="2026-12-27">December 27, 2026</time>
        </p>
      </header>
      <div className="policyLayout pad">
        <nav aria-label="On this page">
          {sections.map(({ id, title }, i) => (
            <a key={id} href={'#' + id}>
              <span aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
              {title}
            </a>
          ))}
        </nav>
        <div className="policyCopy">
          {sections.map(({ id, title, body }) => (
            <section key={id} aria-labelledby={id}>
              <h2 id={id} tabIndex={-1}>
                {title}
              </h2>
              {body}
            </section>
          ))}
          <a className="policyNext" href={isPrivacy ? '/terms' : '/privacy'}>
            {isPrivacy ? 'Terms of Service' : 'Privacy Policy'}
            <ArrowRight aria-hidden="true" />
          </a>
        </div>
      </div>
    </article>
  )
}
