/*
 * Load and save the collected adverts.
 *
 * There are two copies. The words of an advert belong to whoever wrote it, so
 * the full copy, with the sentences the counts were read from, stays on this
 * machine in data/private/ (ignored by git). Every save also writes the public
 * copy in data/demand/<country>/postings.json, which holds what was counted
 * and a link to the advert, but none of its text. The site and the validator
 * read only the public copy.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
export const privateFile = (country) => join(ROOT, `data/private/${country}/postings.json`)
export const publicFile = (country) => join(ROOT, `data/demand/${country}/postings.json`)

/** The same row without anything quoted from the advert. */
export function withoutText({ sentences, unknownCerts, _old, ...row }) {
  if (row.genericCert !== undefined) row.genericCert = Boolean(row.genericCert)
  return row
}

export function load(country) {
  const f = privateFile(country)
  if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'))
  if (!existsSync(publicFile(country))) return []
  console.warn(`no ${f}: using the public copy, which has no advert text to rescan`)
  return JSON.parse(readFileSync(publicFile(country), 'utf8'))
}

export function save(country, rows) {
  const write = (f, data) => {
    mkdirSync(dirname(f), { recursive: true })
    writeFileSync(f, JSON.stringify(data, null, 2) + '\n')
  }
  write(privateFile(country), rows)
  write(publicFile(country), rows.map(withoutText))
}
