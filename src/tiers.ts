/**
 * Difficulty tiers, taken from the roadmap's cached catalogue rather than
 * redefined here. The roadmap owns what "Professional" means; duplicating its
 * boundaries would let the two sites disagree about the same certification.
 */
import roadmap from '../data/roadmap-certs.json'

export interface Tier {
  id: string
  label: string
  min: number
  max: number
  blurb: string
}

export const TIERS: Tier[] = roadmap.tiers as Tier[]

/** The tier a difficulty level falls in. Levels outside every band fall back to the first. */
export function tierFor(level: number): Tier {
  return TIERS.find((t) => level >= t.min && level <= t.max) ?? TIERS[0]
}

/** Where the catalogue came from, for the footer's attribution line. */
export const ROADMAP_SOURCE = {
  url: roadmap.source as string,
  license: roadmap.license as string,
  attribution: roadmap.attribution as string,
  fetchedAt: roadmap.fetchedAt as string,
  count: roadmap.certifications.length,
}
