/*
 * One file of counts per country: /data/au.json, /data/th.json. The page
 * fetches the one it needs (see lib/page-data.ts for why it is split).
 */
import type { APIRoute } from 'astro'
import { countryFile, countryIds } from '../../lib/page-data'

export function getStaticPaths() {
  return countryIds().map((country) => ({ params: { country } }))
}

export const GET: APIRoute = ({ params }) =>
  new Response(JSON.stringify(countryFile(params.country!)), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
