// @ts-check
import { defineConfig } from 'astro/config'
import sitemap from '@astrojs/sitemap'
import tailwindcss from '@tailwindcss/vite'

/**
 * Static output. The dataset changes only when a sweep is merged, so there is
 * nothing to render per request; this deploys free and stays crawlable.
 *
 * No React integration: unlike the roadmap, which ships an interactive chart
 * and filter builder, every view here is server-rendered and the only client
 * behaviour is a few lines of inline script.
 */
export default defineConfig({
  site: 'https://demand.pyaeheinnkyaw.com',
  output: 'static',
  integrations: [sitemap()],
  vite: {
    plugins: [tailwindcss()],
  },
})
