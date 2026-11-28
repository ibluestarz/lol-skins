/** « 27 Nov 2026 » (maquette, pied de page et pastille du patch), indépendant de la locale du navigateur. */
export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));
}
