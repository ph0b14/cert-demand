// @ts-check
import { defineConfig } from 'astro/config'
import sitemap from '@astrojs/sitemap'
import tailwindcss from '@tailwindcss/vite'

/**
 * Static output. The dataset changes only when a sweep is merged, so there is
 * nothing to render per request; this deploys free.
 *
 * No React integration: the one page is drawn by a plain script from counts
 * made at build time (see src/lib/page-data.ts), with the interface kit it
 * shares with the roadmap.
 */
export default defineConfig({
  site: 'https://demand.pyaeheinnkyaw.com',
  output: 'static',
  // The site used to have a second page; its address now opens the same view here.
  redirects: { '/certifications': '/#all' },
  integrations: [sitemap()],
  vite: {
    plugins: [tailwindcss()],
  },
})
