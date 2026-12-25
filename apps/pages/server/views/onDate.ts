/** A date as the screen says it, in the common layer (1b step 3): the Studio's source page and Admin's cases page both say dates so. */

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** A date as the screen says it ("22 November 2026", in UTC); null for one that is not a date. */
export function onDate(iso: string): string | null {
  const when = new Date(iso);
  return Number.isNaN(when.getTime()) ? null : `${when.getUTCDate()} ${MONTHS[when.getUTCMonth()] ?? ""} ${when.getUTCFullYear()}`;
}
