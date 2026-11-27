import { LEGAL_JIBBER_JABBER_NOTICE, RIOT_NOTICE, SOURCE_CREDITS } from '../legal.ts';
import './Footer.css';

/** Mentions de docs/policy.md §3, à l'identique, sur toutes les pages et dans les deux thèmes. */
export function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <p>{RIOT_NOTICE}</p>
        <p>{LEGAL_JIBBER_JABBER_NOTICE}</p>
        <p>{SOURCE_CREDITS}</p>
      </div>
    </footer>
  );
}
