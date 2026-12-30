import { starter } from '../server/hudl.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { photoSrc } from '../src/lib/photos.mjs'
import { JSDOM } from 'jsdom'
import { createServer } from 'vite'
import { published, emptyContent, snapshot } from '../server/feed.mjs'

// Render runs the test command with NODE_ENV=production. React's act needs its test build.
process.env.NODE_ENV = 'test'
const { act, createElement } = await import('react')
const { renderToString } = await import('react-dom/server')

async function mount(t, { reduced = false, edit } = {}) {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { App } = await vite.ssrLoadModule('/src/App.tsx')
  const data = published(snapshot, emptyContent)
  edit?.(data)
  const initial = { data, path: '/', now: Date.parse(snapshot.checkedAt) }
  t.mock.method(Date, 'now', () => initial.now)
  const app = createElement(App, { initial })
  const dom = new JSDOM('<div id="root">' + renderToString(app) + '</div>', { url: 'http://localhost/' })
  const { window } = dom
  const { document, history, location } = window
  Object.assign(globalThis, {
    window,
    document,
    history,
    location,
    sessionStorage: window.sessionStorage,
    matchMedia: (query) => ({ matches: reduced && query.includes('reduced-motion') }),
    requestAnimationFrame: (f) => f(0),
    IS_REACT_ACT_ENVIRONMENT: true,
  })
  window.sessionStorage.setItem('belfry-bounce', '1')
  window.scrollTo = window.HTMLElement.prototype.scrollTo = () => {}
  window.HTMLElement.prototype.scrollIntoView = () => {}
  window.HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  document.startViewTransition = (change) => {
    change()
    return { finished: Promise.resolve() }
  }
  const { hydrateRoot } = await import('react-dom/client')
  let root
  const masthead = document.querySelector('header.mast')
  await act(async () => {
    root = hydrateRoot(document.getElementById('root'), app)
  })
  t.after(async () => {
    await act(async () => root.unmount())
    window.close()
  })
  function check(path, section) {
    assert.equal(location.pathname, path)
    assert.equal(document.querySelectorAll('header.mast').length, 1, 'masthead count on ' + path)
    assert.ok(document.querySelector('header.mast') === masthead, 'preserve original masthead on ' + path)
    assert.equal(document.querySelectorAll('main').length, 1)
    const current = document.querySelectorAll('.links [aria-current="page"], .footEnd [aria-current="page"]')
    assert.equal(current.length, 1)
    assert.equal(current[0].getAttribute('href'), section)
  }
  async function click(path, section = path, scope = '') {
    const link = document.querySelector(scope + ' a[href="' + path + '"]')
    assert.ok(link, 'link to ' + path)
    await act(async () => link.click())
    check(path, section)
  }
  async function press(selector) {
    const element = document.querySelector(selector)
    assert.ok(element, selector)
    await act(async () => element.click())
  }
  async function key(name, target = document) {
    await act(async () =>
      target.dispatchEvent(
        new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }),
      ),
    )
  }
  async function type(selector, text) {
    const input = document.querySelector(selector)
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, text)
      input.dispatchEvent(new window.Event('input', { bubbles: true }))
    })
  }
  return { check, click, press, key, type, document, window, history, location }
}

// Route-by-route SSR checks miss old nodes left behind by React during navigation.
test('one persistent masthead across clicks, player transitions and history changes', async (t) => {
  const { check, click, window, history, document } = await mount(t)
  check('/', '/')
  await click('/player/kiera-woolum', '/team', '.rail')
  await click('/player/addison-marcum', '/team', '.neighbors')
  for (const path of ['/stats', '/history', '/sponsor', '/team', '/schedule', '/']) {
    await click(path, path, '.links')
  }
  await click('/game/106238028', '/schedule', '.strip')
  await act(async () => document.querySelector('.hamburger').click())
  await click('/stats', '/stats', '.drawer')
  assert.equal(document.querySelector('.drawer'), null)
  await act(async () => document.querySelector('.hamburger').click())
  await act(async () => {
    history.replaceState({}, '', '/')
    window.dispatchEvent(new window.PopStateEvent('popstate'))
  })
  assert.equal(document.querySelector('.drawer'), null)
  check('/', '/')
})

test('Stat key follows each tab, defines all abbreviations and leaves sorting intact', async (t) => {
  const { click, press, document } = await mount(t)
  const { statNames } = await import('../src/lib/season.ts')
  await click('/stats', '/stats', '.links')
  const trigger = document.querySelector('button[aria-controls="stat-key"]')
  const key = document.getElementById('stat-key')
  assert.equal(trigger.textContent, 'Stat key')
  assert.ok(key.hidden)
  await press('.statKeyToggle')
  assert.equal(trigger.getAttribute('aria-expanded'), 'true')
  assert.ok(!key.hidden)
  for (const tab of [1, 2, 3]) {
    await press('.statsPage .tabs button:nth-child(' + tab + ')')
    const headers = [...document.querySelectorAll('thead th')].slice(1).map((h) => h.textContent)
    const terms = [...key.querySelectorAll(':scope > dl dt')]
    assert.deepEqual(
      terms.map((dt) => dt.textContent),
      headers,
    )
    const all = [...key.querySelectorAll('dt')]
    assert.deepEqual(all.map((dt) => dt.textContent).sort(), Object.keys(statNames).sort())
    for (const dt of all) assert.equal(dt.nextElementSibling.textContent, statNames[dt.textContent])
  }
  await press('#stat-key summary')
  assert.ok(key.querySelector('details').open)
  await press('thead th:nth-child(3) button')
  await press('.statKeyToggle')
  assert.ok(key.hidden)
  assert.equal(trigger.getAttribute('aria-expanded'), 'false')
  assert.equal(document.querySelector('th[aria-sort="descending"]').textContent, '3P%')
})

test('assistant coaches remain below Bobby in both roster views and have searchable anchors', async (t) => {
  const { click, press, document, type } = await mount(t)
  await click('/team', '/team', '.links')
  await press('button[aria-label="List"]')
  assert.equal(document.querySelectorAll('#head-coach + .assistants img').length, 2)
  await press('.findTeam')
  for (const [name, id] of [
    ['Les Todd', 'les-todd'],
    ['Sasha Spence', 'sasha-spence'],
  ]) {
    await type('.finder input', name)
    const link = document.querySelector('.finderList a[href="/team#' + id + '"]')
    assert.ok(link)
    assert.match(link.textContent, /Assistant coach/)
    assert.equal(document.getElementById(id).querySelector('h3').textContent, name)
  }
})

test('families can find the policy and terms through the footer and search', async (t) => {
  const { click, key, type, document, history, location } = await mount(t)
  await click('/privacy', '/privacy', 'footer')
  assert.equal(document.title, 'Privacy Policy | Belfry Lady Pirates')
  assert.equal(document.querySelector('.policyContact').href, 'mailto:logan.copley@pike.kyschools.us')
  history.replaceState({}, '', '/privacy#children')
  await click('/privacy', '/privacy', 'footer')
  assert.equal(location.hash, '')
  await click('/terms', '/terms', 'main')
  assert.equal(document.title, 'Terms of Service | Belfry Lady Pirates')
  await key('/')
  await type('.finder input', 'remove photo')
  await click('/privacy', '/privacy', '.finderList')
  await click('/terms', '/terms', 'footer')
  await click('/', '/', '.links')
})

test('team search handles jersey numbers, opponents, archive rounds and profile keys', async (t) => {
  const { check, key, press, type, document } = await mount(t)
  await key('/')
  await type('.finder input', 'Duncan Family')
  assert.equal(document.querySelector('.finderList a').getAttribute('href'), '/sponsor')
  await type('.finder input', 'Marshall County')
  assert.equal(document.querySelector('.finderList a').getAttribute('href'), '/history?season=1984&round=3')
  await type('.finder input', 'Kathy Spinks')
  assert.equal(
    document.querySelector('.finderList a').getAttribute('href'),
    '/history?view=Players&q=Kathy%20Spinks',
  )
  await type('.finder input', 'Pike County Central')
  assert.ok(document.querySelector('.finderList a[href="/game/105886234"]'))
  await type('.finder input', 'nothinghere')
  assert.equal(document.querySelector('.finderList [role="status"]').textContent, 'No matches')
  await type('.finder input', '#11')
  assert.equal(document.querySelectorAll('.finderList a').length, 1)
  await key('Enter', document.querySelector('.finder input'))
  check('/player/kiera-woolum', '/team')
  assert.equal(document.querySelector('.finder'), null)
  assert.equal(document.querySelector('.shot b').textContent, '41.5%')
  await key('ArrowRight')
  check('/player/addison-marcum', '/team')
  assert.equal(document.querySelector('.shot b').textContent, '0.0%')
  await press('.findTeam')
  await key('ArrowRight')
  check('/player/addison-marcum', '/team')
  await press('[aria-label="Close search"]')
  assert.equal(document.body.style.overflow, '')
})

test('profile and final graphic dialogs use the right download and link the sponsor', async (t) => {
  const { click, press, document, window } = await mount(t)
  await click('/player/kiera-woolum', '/team', '.rail')
  for (const [selector, path] of [
    ['.bioPage .trail button[aria-haspopup]', '/cards/kiera-woolum.png'],
    ['.gameLinks button[aria-haspopup]', '/results/106238028.png'],
  ]) {
    if (path.startsWith('/results/')) await click('/game/106238028', '/schedule', '.log')
    await press(selector)
    const img = document.querySelector('.scoreGraphic img')
    assert.equal(img.getAttribute('src'), path)
    assert.equal(document.querySelector('.artModal a[download]').getAttribute('href'), path)
    assert.equal(
      document.querySelector('.scoreGraphic a').getAttribute('href'),
      'https://duncanfamilydental.com',
    )
    if (path.startsWith('/cards/')) {
      await press('.artModal .tabs button:nth-child(2)')
      const wallpaper = photoSrc('/images/players/kiera-woolum-phone.jpg')
      assert.equal(document.querySelector('.lockScreen img').getAttribute('src'), wallpaper)
      assert.equal(document.querySelector('.artModal a[download]').getAttribute('href'), wallpaper)
      assert.equal(document.querySelector('.lockScreen a'), null)
      await press('.artModal .tabs button:first-child')
    }
    await act(async () =>
      document.querySelector('.scoreGraphic img').dispatchEvent(new window.Event('error')),
    )
    assert.ok(document.querySelector('.artModal [role=alert]'))
    assert.equal(document.querySelector('.artModal a[download]'), null)
    await press('[aria-label="Close graphic"]')
    await press(selector)
    assert.ok(document.querySelector('.scoreGraphic img'))
    await press('[aria-label="Close graphic"]')
  }
})

test('swiping between profiles ignores pinches, vertical scrolling and cancelled touches', async (t) => {
  const { click, check, document, window } = await mount(t)
  await click('/player/kiera-woolum', '/team', '.rail')
  const start = { clientX: 230, clientY: 162 }
  const end = { clientX: 70, clientY: 163 }
  async function touch(name, touches, changedTouches = []) {
    const e = Object.assign(new window.Event(name, { bubbles: true }), { touches, changedTouches })
    await act(async () => document.querySelector('.profile').dispatchEvent(e))
  }
  await touch('touchstart', [start])
  await touch('touchstart', [start, end])
  await touch('touchend', [start], [end])
  await touch('touchend', [], [end])
  check('/player/kiera-woolum', '/team')
  await touch('touchstart', [start])
  await touch('touchcancel', [])
  await touch('touchend', [], [end])
  check('/player/kiera-woolum', '/team')
  await touch('touchstart', [start])
  await touch('touchend', [], [{ ...end, clientY: 303 }])
  check('/player/kiera-woolum', '/team')
  await touch('touchstart', [start])
  await touch('touchend', [], [end])
  check('/player/addison-marcum', '/team')
  await touch('touchstart', [end])
  await touch('touchend', [], [start])
  check('/player/kiera-woolum', '/team')
})

test('wallpapers, both roster layouts, the stats graph and unreported free throws', async (t) => {
  const { click, press, document } = await mount(t)
  await press('.getArt')
  function checkWallpaper(format) {
    const url = photoSrc('/images/belfry-team-' + format + '.jpg')
    assert.match(url, /\?v=[a-f0-9]{12}$/)
    assert.equal(document.querySelector('.wallArt').getAttribute('src'), url)
    assert.equal(document.querySelector('.wallpaper a[download]').getAttribute('href'), url)
  }
  checkWallpaper('phone')
  await press('.wallpaper .tabs button:nth-child(2)')
  checkWallpaper('desktop')
  await press('.wallpaper .tabs button:first-child')
  checkWallpaper('phone')
  await press('[aria-label="Close wallpapers"]')
  await press('.fixtures .tabs button:nth-child(2)')
  assert.equal(document.querySelector('.fixtures .gameRow').getAttribute('href'), '/game/106238028')
  await click('/team', '/team', '.coverActions')
  await press('.viewMode [aria-label="List"]')
  assert.equal(document.querySelectorAll('.teamList a').length, 10)
  await press('.tabs button:nth-child(3)')
  assert.match(document.querySelector('.teamList h3').textContent, /Kami Dillon/)
  await press('.viewMode [aria-label="Cards"]')
  assert.equal(
    document.querySelector('.squad .headshot').getAttribute('src'),
    photoSrc('/images/players/kami-dillon.webp'),
  )
  const smith = document.querySelector('.squad [href="/player/arionna-smith"]')
  const headshot = photoSrc('/images/players/arionna-smith.webp')
  assert.equal(smith.querySelector('.headshot').getAttribute('src'), headshot)
  assert.equal(smith.querySelector('.kitNumber').textContent, '22')
  await click('/player/arionna-smith', '/team', '.squad')
  assert.equal(document.querySelector('.profile .headshot').getAttribute('src'), headshot)
  assert.equal(document.querySelector('.profile .jersey'), null)
  assert.equal(document.querySelector('.shot:last-child b').textContent, '–')
  await click('/stats', '/stats', '.links')
  assert.equal(document.querySelectorAll('.margins button').length, 10)
  assert.equal(document.querySelector('.formChart a').getAttribute('href'), '/game/106238028')
  await press('.margins button:first-child')
  assert.equal(document.querySelector('.formChart a').getAttribute('href'), '/game/104069719')
  assert.equal(document.querySelector('.margins button[aria-pressed="true"]').textContent, '−35')
  assert.equal(document.querySelector('a[href="#compare"], #compare'), null)
  await press('.statsPage .tabs button:nth-child(2)')
  assert.equal(document.querySelector('.statsPage th[aria-sort="descending"]').textContent, 'PTS')
  await press('.statsPage .tabs button:last-child')
  assert.equal(document.querySelector('.statsPage th[aria-sort="descending"]').textContent, 'FG%')
})

test('calendar selection, filtered months, schedule navigation and restoration', async (t) => {
  const { click, press, type, document, history, window } = await mount(t)
  await click('/schedule', '/schedule', '.links')
  await press('.viewMode [aria-label="Calendar"]')
  assert.equal(document.querySelector('.monthBoard h2').textContent, 'January 2027')
  assert.equal(document.querySelectorAll('.monthDates time').length, 31)
  await press('[aria-label="Next month with games"]')
  assert.equal(document.querySelectorAll('.monthDates time').length, 28)
  await type('.search input', 'Mingo')
  assert.equal(document.querySelectorAll('.monthDates button').length, 1)
  await press('[aria-label="Previous month with games"]')
  assert.equal(document.querySelector('.monthBoard h2').textContent, 'December 2026')
  const state = history.state
  await click('/game/103901083', '/schedule', '.monthBoard')
  assert.ok(document.querySelector('.meetings a[href="/game/103970664"]'))
  await act(async () => {
    history.replaceState(state, '', '/schedule')
    window.dispatchEvent(new window.PopStateEvent('popstate'))
  })
  assert.equal(document.querySelector('.monthBoard h2').textContent, 'December 2026')
  assert.equal(document.querySelector('.search input').value, 'Mingo')
  await type('.search input', 'notaschool')
  assert.equal(document.querySelector('.monthBoard'), null)
  assert.match(document.querySelector('.schedulePage .note').textContent, /No games/)
})

test('replay controls advance and pause the first round and switch to the final', async (t) => {
  const { click, press, document, window, location } = await mount(t)
  await click('/history', '/history', '.links')
  let advance
  t.mock.method(window, 'setTimeout', (fn) => {
    advance = fn
    return 1
  })
  await press('[aria-label="Play replay"]')
  await act(async () => advance())
  assert.equal(document.querySelector('.scoreClock b').textContent, '0:06')
  await press('[aria-label="Pause replay"]')
  await press('[aria-label="Go to Final"]')
  assert.equal(document.querySelector('.scoreClock strong').textContent, '52')
  await press('.stageList button:last-child')
  assert.equal(document.querySelector('.scoreClock b').textContent, 'Q1')
  await press('[aria-label="Go to Final"]')
  assert.equal(document.querySelector('.scoreClock strong').textContent, '53')
  assert.equal(location.search, '?round=3')
  await press('.banner:last-child')
  assert.equal(document.querySelector('.stageList h2').textContent, '2010')
  assert.equal(document.querySelector('.replay'), null)
})

test('historic player search accepts names, tournament years and season end years', async (t) => {
  const { click, press, type, document } = await mount(t)
  await click('/history', '/history', '.links')
  await press('.archiveSky .tabs button:nth-child(2)')
  await type('.archiveSearch input', '1984')
  assert.equal(document.querySelectorAll('.roster84 > div').length, 12)
  await type('.archiveSearch input', 'Kathy Spinks')
  assert.equal(document.querySelectorAll('.roster84 > div').length, 1)
  await type('.archiveSearch input', '2024')
  assert.match(document.querySelector('.archivePlayers').textContent, /Jaaliyah Warren/)
  await type('.archiveSearch input', '2026-27')
  assert.equal(document.querySelectorAll('.roster84 > div').length, 10)
})

test('all eleven featured photos stay matched while paging, swiping and following a profile', async (t) => {
  const { document, window, key, press, click } = await mount(t, {
    edit(data) {
      data.players.unshift({ id: 'kylie-rogers', NUMBER: '1', PLAYER: 'Kylie Rogers', photo: '' })
      data.players.reverse()
    },
  })
  const href = () => document.querySelector('.featureName').getAttribute('href')
  const lead = () => document.querySelector('.photoFrame:not(.leaving) .lead').getAttribute('src')
  const start = href()
  const seen = new Set()
  assert.ok(document.querySelector('[aria-label="Pause player rotation"]'))
  for (let i = 0; i < 11; i++) {
    const id = href().split('/').pop()
    assert.ok(!seen.has(id))
    seen.add(id)
    assert.ok(lead().startsWith('/images/players/' + id))
    if (id === 'arionna-smith') {
      assert.equal(lead(), photoSrc('/images/players/arionna-smith.webp'))
      assert.equal(document.querySelector('#meet-arionna-smith .headshot').getAttribute('src'), lead())
    }
    assert.equal(document.querySelector('.coverPhotos img[src*="arionna-smith-game"]'), null)
    assert.equal(document.querySelectorAll('.photoFrame:not(.leaving) .lead').length, 1)
    await press('[aria-label="Next featured player"]')
  }
  assert.ok(seen.has('kylie-rogers') && seen.has('arionna-smith'))
  assert.equal(href(), start)
  assert.ok(document.querySelector('[aria-label="Start player rotation"]'))
  const control = document.querySelector('.featureName')
  await key('ArrowLeft', control)
  assert.notEqual(href(), start)
  const swipe = async (name, touches, changedTouches = []) => {
    const e = Object.assign(new window.Event(name, { bubbles: true }), { touches, changedTouches })
    await act(async () => document.querySelector('.coverDeck').dispatchEvent(e))
  }
  const finger = { clientX: 238, clientY: 126 }
  await swipe('touchstart', [finger])
  await swipe('touchend', [], [{ clientX: 58, clientY: 220 }])
  assert.notEqual(href(), start)
  await swipe('touchstart', [finger])
  await swipe('touchend', [], [{ clientX: 58, clientY: 123 }])
  assert.equal(href(), start)
  await click(start, '/team', '.featureControls')
  assert.ok(document.querySelector('.profile .headshot').src.includes(start.split('/').pop()))
  await click('/team', '/team', '.trail')
  assert.equal(document.querySelectorAll('.squad .playerCard').length, 11)
  assert.equal(
    document.querySelector('.squad .teamTile img').getAttribute('src'),
    photoSrc('/images/team-grid.webp'),
  )
  await press('.squad .teamTile')
  assert.ok(document.querySelector('dialog[aria-label="Team wallpapers"] .wallArt'))
  await press('[aria-label="Close wallpapers"]')
  assert.equal(document.querySelector('dialog[open]'), null)
})

test('reduced motion, archived players, editor overrides and future teammates', async (t) => {
  const { document, press } = await mount(t, {
    reduced: true,
    edit(data) {
      data.players.find((p) => p.id === 'kami-dillon').rosterStatus = 'former'
      data.players.find((p) => p.id === 'kiera-woolum').photo =
        '/media/00000000-0000-0000-0000-000000000001.webp'
      data.players.push({ id: 'new-guard', PLAYER: 'New Guard', NUMBER: '23', photo: '' })
    },
  })
  assert.ok(document.querySelector('[aria-label="Start player rotation"]'))
  assert.ok(document.querySelector('.rail [href="/player/new-guard"] .jersey'))
  assert.equal(document.querySelector('.rail [href="/player/kami-dillon"]'), null)
  const urls = new Set()
  for (let i = 0; i < 9; i++) {
    const url = document.querySelector('.featureName').getAttribute('href')
    urls.add(url)
    if (url === '/player/kiera-woolum') assert.match(document.querySelector('.lead').src, /\/media\//)
    await press('[aria-label="Previous featured player"]')
  }
  assert.equal(urls.size, 9)
  assert.ok(!urls.has('/player/kami-dillon') && !urls.has('/player/new-guard'))
  await press('[aria-label="Start player rotation"]')
  await press('[aria-label="Pause player rotation"]')
})

test('an edited head coach never inherits Bobby Varney’s photo', async (t) => {
  const { click, document } = await mount(t, {
    edit(data) {
      data.coach = 'Interim Coach'
    },
  })
  await click('/team', '/team', '.links')
  assert.equal(document.querySelector('.coachFrame'), null)
  assert.equal(document.querySelector('#head-coach').textContent, 'Head coach · Interim Coach')
})

test('Hudl opens on demand in lists and loads inline directly on the matching final', async (t) => {
  const { click, press, document, window } = await mount(t)
  const id = '6b309e7f060a6f04c034f180'
  const count = () => document.querySelectorAll('iframe').length
  assert.equal(count(), 0)
  await press('.videoRail .videoPoster')
  const frame = document.querySelector('.hudlModal iframe')
  assert.equal(frame.src, 'https://www.hudl.com/embed/video/2/162927/' + id)
  assert.ok(frame.hasAttribute('allowfullscreen'))
  assert.match(frame.title, /Floyd Central/)
  await act(async () =>
    document.querySelector('dialog').dispatchEvent(new window.Event('cancel', { cancelable: true })),
  )
  assert.equal(count(), 0)
  await click('/team', '/team', '.links')
  assert.equal(document.querySelectorAll('.teamVideos .videoPoster').length, Math.min(8, starter.length))
  await press('.teamVideos .sectionHead a')
  assert.equal(window.location.pathname, '/highlights')
  assert.equal(document.querySelectorAll('.clipTile').length, Math.min(9, starter.length))
  await click('/highlights/' + id, '/highlights', '.clipTile')
  assert.equal(count(), 0)
  await click('/game/103099669', '/schedule', '.watchInfo')
  const player = document.querySelector('.gameVideo iframe')
  assert.equal(count(), 1)
  assert.equal(player.src, frame.src + '?autoPlay=true&muted=true')
  assert.equal(player.getAttribute('allow'), 'autoplay; fullscreen')
  assert.ok(player.hasAttribute('allowfullscreen'))
  assert.equal(player.getAttribute('loading'), 'eager')
  assert.equal(
    document.querySelector('.gameVideo + .gameStage h1').textContent.includes('Floyd Central'),
    true,
  )
  assert.equal(document.querySelector('.hudlModal, .gameLinks .recapButton'), null)
  await click('/schedule', '/schedule', '.links')
  assert.equal(count(), 0)
  assert.equal(player.isConnected, false)
  await press('.withRecap:has([href="/game/103099669"]) .recapButton')
  assert.equal(count(), 1)
  await click('/', '/', '.links')
  assert.equal(count(), 0)
})

test('game playback honors preferences, pinned clips, retry and switching without another player', async (t) => {
  const gameId = '103099669'
  const { click, press, document, window } = await mount(t, {
    reduced: true,
    edit(data) {
      const [first, other, wrongTeam, wrongEmbed, future] = data.highlights
      data.highlights = [
        first,
        { ...other, gameId, pinned: true },
        { ...wrongTeam, gameId, teamId: '38677', pinned: true },
        { ...wrongEmbed, gameId, embedUrl: 'https://example.org/', pinned: true },
        { ...future, gameId: '105886234' },
      ]
    },
  })
  await click('/schedule', '/schedule', '.links')
  t.mock.timers.enable({ apis: ['setTimeout'] })
  await click('/game/' + gameId, '/schedule', '.gameRows')
  const select = document.querySelector('select[aria-label="Choose a highlight"]')
  assert.equal(select.options.length, 2)
  const pinned = document.querySelector('.gameVideo iframe')
  assert.equal(pinned.src, starter[1].embedUrl)
  assert.equal(pinned.getAttribute('allow'), 'fullscreen')
  const directLink = () => document.querySelector('.gameLinks a[target="_blank"]').href
  assert.equal(directLink(), starter[1].originalUrl)
  await act(async () => {
    select.value = starter[0].id
    select.dispatchEvent(new window.Event('change', { bubbles: true }))
  })
  assert.equal(pinned.isConnected, false)
  const active = document.querySelector('.gameVideo iframe')
  assert.equal(active.src, starter[0].embedUrl)
  assert.equal(directLink(), starter[0].originalUrl)
  await act(async () => t.mock.timers.tick(10000))
  await press('.gameVideo .retryHudl button')
  assert.equal(active.isConnected, false)
  assert.equal(document.querySelectorAll('iframe').length, 1)
  const retried = document.querySelector('.gameVideo iframe')
  assert.equal(retried.src, active.src)
  await act(async () => retried.dispatchEvent(new window.Event('load')))
  await act(async () => t.mock.timers.tick(10000))
  assert.equal(document.querySelector('.retryHudl'), null)
  t.mock.timers.reset()
  await click('/schedule', '/schedule', '.links')
  await click('/game/105886234', '/schedule', '.gameRows')
  assert.equal(document.querySelector('.gameVideo, iframe'), null)
})

test('data saver keeps game recaps ready for manual playback', async (t) => {
  const { click, window, document } = await mount(t)
  Object.defineProperty(window.navigator, 'connection', { value: { saveData: true } })
  await click('/game/106238028', '/schedule', '.strip')
  const player = document.querySelector('.gameVideo iframe')
  assert.equal(player.src, starter[1].embedUrl)
  assert.equal(player.getAttribute('allow'), 'fullscreen')
})

test('only girls basketball appears in highlights with working search, season and pagination', async (t) => {
  const { click, press, type, document, window, location } = await mount(t)
  const count = () => document.querySelectorAll('.clipTile').length
  async function choose(field, value) {
    const select = document.querySelector('select[aria-label="' + field + '"]')
    await act(async () => {
      select.value = value
      select.dispatchEvent(new window.Event('change', { bubbles: true }))
    })
  }
  await click('/highlights', '/highlights', '.links')
  assert.equal(count(), 9)
  await press('.moreClips')
  assert.equal(count(), Math.min(18, starter.length))
  await choose('Season', '2026-27')
  assert.equal(count(), 3)
  assert.equal(document.querySelectorAll('.clipFilters select').length, 1)
  assert.ok(
    [...document.querySelectorAll('.sportTag')].every((el) => el.textContent === 'Girls Varsity Basketball'),
  )
  await type('.clipFilters input', 'pIkE')
  assert.equal(count(), 1)
  assert.match(location.search, /season=2026-27/)
  await type('.clipFilters input', 'Central')
  assert.equal(count(), 1)
  await type('.clipFilters input', 'Pike County')
  assert.equal(count(), 0)
  assert.match(document.querySelector('.emptyClips').textContent, /No highlights/)
  await press('.clipCount button')
  assert.equal(location.search, '')
  await type('.clipFilters input', 'floyd')
  assert.equal(count(), 1)
  assert.match(document.querySelector('.clipTile h3').textContent, /Floyd Central/)
})

test('archived recaps follow the right season, date and rematch on every route', async (t) => {
  const { click, press, document, location } = await mount(t)
  await click('/history', '/history', '.links')
  const season = [...document.querySelectorAll('.moreYears button')].find((b) => b.textContent === '2026')
  assert.ok(season)
  await act(async () => season.click())
  const archived = starter.filter((h) => h.gameDate >= '2025-07-01' && h.gameDate < '2026-07-01')
  assert.equal(document.querySelectorAll('.seasonArchive .videoPoster').length, Math.min(8, archived.length))
  await press('.seasonArchive .teamVideos .sectionHead a')
  assert.equal(location.search, '?season=2025-26')
  assert.equal(document.querySelectorAll('.clipTile').length, Math.min(9, archived.length))
  await click('/game/kh-489469', '/schedule', '.clipTile')
  assert.match(document.querySelector('.gameStage').textContent, /Feb 25, 2026/)
  const february = document.querySelector('.gameVideo iframe')
  assert.ok(new URL(february.src).pathname.endsWith('/69a090f345560a087c744f29'))
  await press('.meetings .recapButton[href="/game/kh-489453"]')
  assert.equal(location.pathname, '/game/kh-489453')
  assert.equal(february.isConnected, false)
  assert.equal(document.querySelectorAll('iframe').length, 1)
  assert.ok(
    new URL(document.querySelector('.gameVideo iframe').src).pathname.endsWith('/695d5c61a729f61335d71028'),
  )
  await click('/game/kh-489465', '/schedule', '.meetings')
  assert.equal(document.querySelector('.gameVideo, iframe'), null)
  await click('/schedule/2025-26', '/schedule', '.gamePage .trail')
  assert.equal(document.querySelectorAll('.gameRow').length, 29)
  assert.equal(
    document.querySelectorAll('.withRecap').length,
    new Set(archived.map((h) => h.gameDate + '|' + h.opponent)).size,
  )
  for (const [game, video] of [
    ['kh-489458', '6968a13351557d71fa3c452f'],
    ['kh-489453', '695d5c61a729f61335d71028'],
    ['kh-489452', '695b53f84c66bd4937a3f838'],
    ['kh-489451', '695a2a7b4c66bd49379c9c71'],
  ]) {
    await press('.withRecap:has([href="/game/' + game + '"]) .recapButton')
    assert.equal(
      document.querySelector('.hudlModal iframe').src,
      'https://www.hudl.com/embed/video/2/162927/' + video,
    )
    await press('button[aria-label="Close video"]')
  }
  await click('/schedule', '/schedule', '.resultSeasons')
  assert.equal(document.querySelectorAll('.withRecap').length, 3)
})
