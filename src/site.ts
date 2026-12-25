/**
 * Deployment-specific constants. Everything that changes when the project moves
 * host or repository lives here so it is a one-file edit.
 */

/** Where Cert Demand links back to. */
export const PARENT_SITE = 'https://www.pyaeheinnkyaw.com'

/** The sister project. It owns certification scoring; this site owns the ads. */
export const ROADMAP_SITE = 'https://certs.pyaeheinnkyaw.com'

/** Public repository. Correction links are built from this. */
export const REPO_URL = 'https://github.com/ph0b14/cert-demand'

/** Structured issue forms, so contributors need no Git or JSON knowledge. */
const TEMPLATE = (file: string, params: Record<string, string> = {}) => {
  const q = new URLSearchParams({ template: file, ...params })
  return `${REPO_URL}/issues/new?${q}`
}

/**
 * Report an advert that was read wrongly — a certification missed, one matched
 * that the ad never asked for, or a role filed under the wrong heading.
 */
export function miscountUrl(posting: { id: string; title: string }): string {
  return TEMPLATE('miscount.yml', {
    title: `Miscount: ${posting.title}`,
    posting: posting.id,
  })
}

/** Propose a certification the dictionary does not recognise yet. */
export const ADD_CERT_URL = TEMPLATE('new-certification.yml')

/** Ask for a country to be collected next. */
export const ADD_COUNTRY_URL = TEMPLATE('new-country.yml')
