/**
 * Datumhjälpare i svensk tidszon. Används för "hämtad"-datum och "uppdaterad"-datum.
 */

const STOCKHOLM_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Stockholm',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

function toDate(value) {
  if (value instanceof Date) return value;
  return new Date(value);
}

/** "YYYY-MM-DD" i Europe/Stockholm, eller null vid ogiltigt datum. */
export function dateInStockholm(value = new Date()) {
  const d = toDate(value);
  if (Number.isNaN(d.getTime())) return null;
  return STOCKHOLM_DATE.format(d);
}
