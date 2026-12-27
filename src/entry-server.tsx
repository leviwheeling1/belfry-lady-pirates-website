import { renderToString } from 'react-dom/server'
import { App } from './App'
import { pageTitle, type State } from './lib/season'
export function render(initial: State) {
  const { title, status } = pageTitle(initial)
  return {
    html: renderToString(<App initial={initial} />),
    status,
    title: title
      .replaceAll('&', '&amp;')
      .replaceAll('"', '&quot;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;'),
  }
}
