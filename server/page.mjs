export function pageHtml(html, state, page) {
  const meta =
    (state.path === '/'
      ? '<link rel="preload" href="/images/arena.webp" as="image" fetchpriority="high">'
      : '') +
    '<meta property="og:title" content="' +
    page.title +
    '">'
  return html
    .replace(/<title>.*?<\/title>/, () => '<title>' + page.title + '</title>')
    .replace('<!--meta-->', () => meta)
    .replace('<!--data-->', () => JSON.stringify(state).replace(/</g, '\\u003c'))
    .replace('<!--app-->', () => page.html)
}
