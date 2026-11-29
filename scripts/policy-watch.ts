// T02 → T14 — Veille des mentions légales Riot (docs/policy.md §2, §3, §4).
//
// Seule la partie « politique » de scripts/probe-sources.ts : elle ne dépend ni du patch ni des données
// (pas d'images, pas d'IDs de gammes figés), donc elle peut garder la publication du catalogue à chaque passage.
// Contrôles : dates « last updated » inchangées en ligne et dans docs/policy.md, deux mentions présentes mot pour
// mot en ligne et recopiées dans docs/policy.md et dans l'UI (src/legal.ts), citations de docs/policy.md
// toujours présentes en ligne. Toute dérive = relire docs/policy.md, puis la mettre à jour.
//
// Pur sauf `fetchText`, injecté : testable sans réseau. Utilisé par scripts/check-policy.ts et probe-sources.ts.

import { LEGAL_JIBBER_JABBER_NOTICE, PRODUCT_NAME, RIOT_NOTICE } from '../src/legal.ts';

/** Pages dont docs/policy.md cite des extraits, avec la date de mise à jour relevée en T02. */
export const POLICY_PAGES = [
  { url: 'https://developer.riotgames.com/policies/general', updated: 'LAST UPDATED: MAY 29, 2025' },
  { url: 'https://developer.riotgames.com/policies/game-specific', updated: 'LAST UPDATED: AUGUST 21, 2026' },
  { url: 'https://developer.riotgames.com/docs/lol', updated: null },
  { url: 'https://www.riotgames.com/en/legal', updated: 'Last Updated: August 2018' },
  // La page https://communitydragon.org/docs/assets répond 404 depuis le 29/11/2026 (le site la lie encore) : même texte
  // dans le dépôt de documentation officiel, lié depuis la page d'accueil de CommunityDragon.
  { url: 'https://raw.githubusercontent.com/communitydragon/docs/master/assets.md', updated: null },
  { url: 'https://communitydragon.org/', updated: null },
] as const;

export const PRODUCT = PRODUCT_NAME;

export const NOTICES = [
  {
    name: 'mention General Policies',
    template: "[Your product] isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.",
    placeholder: '[Your product]',
    /** Page où le gabarit doit figurer (index dans POLICY_PAGES). */
    page: 0,
    ui: RIOT_NOTICE,
  },
  {
    name: 'avis Legal Jibber Jabber §6',
    template: `[The title of your Project] was created under Riot Games' "Legal Jibber Jabber" policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project.`,
    placeholder: '[The title of your Project]',
    page: 3,
    ui: LEGAL_JIBBER_JABBER_NOTICE,
  },
] as const;

const ENTITIES: Record<string, string> = {
  amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', rsquo: '’', lsquo: '‘',
  ldquo: '“', rdquo: '”', hellip: '…', mdash: '—', ndash: '–', middot: '·', laquo: '«', raquo: '»',
};

/** HTML → texte brut : balises retirées, entités décodées, blancs réduits à une espace. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n: string) => ENTITIES[n.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ');
}

/** Markdown → texte rendu : liens, emphase et code en ligne réduits à leur texte, blancs réduits à une espace. */
export function markdownToText(md: string): string {
  return md
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|\*|_|`)(?=\S)([^\n]*?\S)\1/g, '$2')
    .replace(/^#+\s*/gm, '')
    .replace(/\s+/g, ' ');
}

/** Texte comparable d'une page : Markdown si l'URL pointe un `.md`, HTML sinon. */
export const pageText = (url: string, body: string): string => (url.endsWith('.md') ? markdownToText(body) : htmlToText(body));

const squash = (s: string): string => s.replace(/\s+/g, ' ').trim();

/**
 * Extraits cités dans docs/policy.md : chaque ligne `> …` hors gabarit, découpée
 * sur « […] » (coupe éditoriale). Chaque fragment doit exister tel quel en ligne.
 */
export function policyQuotes(md: string): string[] {
  const out: string[] = [];
  for (const line of md.split('\n')) {
    if (!line.startsWith('> ')) continue;
    for (const part of line.slice(2).split('[…]')) {
      const frag = squash(part);
      if (frag.length >= 12) out.push(frag);
    }
  }
  return out;
}

export type PolicyCheck = [name: string, ok: boolean];

export interface PolicyResult {
  checks: PolicyCheck[];
  /** Citations de docs/policy.md introuvables en ligne. */
  staleQuotes: string[];
  ok: boolean;
}

/** Tous les contrôles de veille. `fetchText` lève sur une page injoignable : une page muette n'est jamais « conforme ». */
export async function checkPolicy(policyMd: string, fetchText: (url: string) => Promise<string>): Promise<PolicyResult> {
  const checks: PolicyCheck[] = [];
  const check = (name: string, ok: boolean): void => {
    checks.push([name, ok]);
  };
  const pages = await Promise.all(POLICY_PAGES.map(async (p) => ({ ...p, text: pageText(p.url, await fetchText(p.url)) })));
  const allText = pages.map((p) => p.text).join(' ');
  for (const p of pages) if (p.updated) check(`politique : « ${p.updated} » inchangé sur ${p.url}`, p.text.includes(p.updated) && policyMd.includes(p.updated));
  for (const n of NOTICES) {
    const ours = n.template.replace(n.placeholder, PRODUCT);
    check(`politique : ${n.name} présente mot pour mot en ligne`, pages[n.page]?.text.includes(n.template) === true);
    check(`politique : ${n.name} recopiée dans docs/policy.md (gabarit et texte UI)`, policyMd.includes(n.template) && policyMd.includes(ours));
    check(`politique : ${n.name} affichée à l'identique par le site (src/legal.ts)`, n.ui === ours);
  }
  const quotes = policyQuotes(policyMd);
  const staleQuotes = quotes.filter((q) => !allText.includes(q));
  check(`politique : ${quotes.length} citations de docs/policy.md présentes mot pour mot en ligne`, staleQuotes.length === 0);
  return { checks, staleQuotes, ok: checks.every(([, ok]) => ok) };
}

/** GET texte avec 3 tentatives (agent générique, aucune donnée personnelle). */
export async function fetchPolicyText(url: string, fetch: typeof globalThis.fetch = globalThis.fetch): Promise<string> {
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'league-of-skins-probe/1.0' }, signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
      return await res.text();
    } catch (err) {
      last = err;
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
  throw last;
}
