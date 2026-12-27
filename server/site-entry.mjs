import { site } from './live-site.mjs'
import { pageHtml } from './page.mjs'
import { render } from '../src/entry-server.tsx'
import { assets, template, fallback } from 'virtual:belfry-public'
export default site({ assets, template, render, pageHtml, fallback })
