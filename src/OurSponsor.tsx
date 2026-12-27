import { sponsor } from './lib/season'

export function OurSponsor() {
  return (
    <article className="partnerStory">
      <header className="partnerIntro pad">
        <div className="partnerName">
          <p className="eyebrow">Our sponsor</p>
          <h1>
            Dr. Tiffany
            <br />
            Todd Duncan
          </h1>
        </div>
        <a href={sponsor} className="partnerPhoto" aria-label="Visit Dr. Duncan at Duncan Family Dentistry">
          <img
            src="/images/tiffany-duncan.webp"
            alt="Dr. Tiffany Todd Duncan"
            width="680"
            height="858"
            fetchPriority="high"
          />
        </a>
        <div className="partnerBio">
          <p>
            For more than 25 years, Dr. Duncan has cared for families on both sides of the Tug Fork. She
            founded and owns Duncan Family Dentistry in South Williamson, Kentucky.
          </p>
          <p>
            She studied biology at Morehead State and earned her dental degree at the University of Louisville
            in 2000.
          </p>
          <a href={sponsor} className="practiceLink">
            Visit Duncan Family Dentistry
          </a>
        </div>
      </header>
      <section className="partnerThanks pad" aria-labelledby="partnerThanksTitle">
        <h2 id="partnerThanksTitle">
          Thank you, <em>Dr. Duncan.</em>
        </h2>
        <div>
          <p>
            We can still look up the 19 rebounds Kathy Spinks pulled down in the{' '}
            <a href="/history?season=1984&round=3">1984 state final</a>. We want the girl who grabs her first
            varsity rebound this winter to find her name here years from now, too.
          </p>
          <p>
            Dr. Duncan’s support for women’s sports starts here in Belfry. By sponsoring this site, she gives
            every Lady Pirate a player profile and helps families follow the team all season.
          </p>
          <img
            className="partnerSign"
            src="/images/team-mark.svg"
            alt="Belfry Lady Pirates Basketball"
            width="138"
            height="99"
          />
        </div>
      </section>
    </article>
  )
}
