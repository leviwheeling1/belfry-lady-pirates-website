import { hydrateRoot } from 'react-dom/client'
import '@fontsource/anton/latin-400.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource-variable/dm-sans/wght.css'
import './style.css'
import { App } from './App'
const initial = JSON.parse(document.getElementById('season')!.textContent!)
hydrateRoot(document.getElementById('root')!, <App initial={initial} />)
