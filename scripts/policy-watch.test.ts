import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LEGAL_JIBBER_JABBER_NOTICE, RIOT_NOTICE } from '../src/legal.ts';
import { NOTICES, POLICY_PAGES, checkPolicy, htmlToText, markdownToText, pageText, policyQuotes } from './policy-watch.ts';

const policyMd = readFileSync(join(import.meta.dirname, '../docs/policy.md'), 'utf8');

/** Pages en ligne simulées : chacune contient sa date, ses gabarits, et toutes les citations de docs/policy.md. */
function site(overrides: Record<string, string> = {}): (url: string) => Promise<string> {
  const quotes = policyQuotes(policyMd).join('</p><p>');
  return (url) => {
    if (url in overrides) return Promise.resolve(overrides[url] as string);
    const page = POLICY_PAGES.find((p) => p.url === url);
    if (!page) return Promise.reject(new Error(`${url} → HTTP 404`));
    const notices = NOTICES.filter((n) => POLICY_PAGES[n.page].url === url).map((n) => n.template.replace(/'/g, '&#39;'));
    return Promise.resolve(`<html><body><p>${page.updated ?? ''}</p><p>${notices.join('</p><p>')}</p><p>${quotes}</p></body></html>`);
  };
}

describe('policy watch (T02 → T14)', () => {
  it('passes when dates, notices and quotes are unchanged online', async () => {
    const r = await checkPolicy(policyMd, site());
    expect(r.checks.filter(([, ok]) => !ok)).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it('the site shows both notices exactly as docs/policy.md §3 (src/legal.ts)', () => {
    expect(policyMd).toContain(RIOT_NOTICE);
    expect(policyMd).toContain(LEGAL_JIBBER_JABBER_NOTICE);
  });

  it('a changed date, a reworded notice or a removed quote is a drift', async () => {
    const general = POLICY_PAGES[0].url;
    const dated = await checkPolicy(policyMd, site({ [general]: (await site()(general)).replace('MAY 29, 2025', 'JANUARY 5, 2027') }));
    expect(dated.ok).toBe(false);
    expect(dated.checks.find(([n]) => n.includes('MAY 29, 2025'))?.[1]).toBe(false);

    const legal = POLICY_PAGES[3].url;
    const reworded = await checkPolicy(policyMd, site({ [legal]: (await site()(legal)).split('does not endorse').join('never endorses') }));
    expect(reworded.checks.find(([n]) => n === 'politique : avis Legal Jibber Jabber §6 présente mot pour mot en ligne')?.[1]).toBe(false);

    // Une citation qui n'est pas aussi un gabarit de mention (celui-ci reste présent via la mention elle-même).
    const quote = policyQuotes(policyMd).find((q) => !NOTICES.some((n) => n.template.includes(q))) as string;
    const fetchText = site();
    const pruned = await checkPolicy(policyMd, async (url) => (await fetchText(url)).split(quote).join(''));
    expect(pruned.staleQuotes).toContain(quote);
  });

  it('an unreachable page fails instead of passing silently', async () => {
    await expect(checkPolicy(policyMd, () => Promise.reject(new Error('HTTP 503')))).rejects.toThrow(/503/);
  });

  it('extracts comparable text from HTML and Markdown', () => {
    expect(htmlToText('<p>Riot&nbsp;Games&#39; <b>“Legal”</b> &amp; co</p><script>x()</script>').trim()).toBe('Riot Games\' “Legal” & co');
    expect(markdownToText('**Note:** Files are [sometimes](https://x) `reorganized` by _Riot_.')).toBe('Note: Files are sometimes reorganized by Riot.');
    expect(pageText('https://x/assets.md', '# Title\n**A** b')).toBe('Title A b');
    expect(pageText('https://x/page', '<h1>A</h1>')).toBe(' A ');
  });
});
