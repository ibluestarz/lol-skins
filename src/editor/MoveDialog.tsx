import { type ReactNode, useId, useState } from 'react';
import { Dialog, DialogHeader } from '../components/Dialog.tsx';
import { type Catalog, type CardKey, type Draft, locate, resolveCard, TIER_INK } from '../domain/index.ts';
import { cardText } from './cardText.ts';

/** Destination : un rang et un index final (sémantique de `place`), ou la réserve. */
export type MoveTarget = { readonly tierId: string; readonly index: number } | { readonly pool: true };

interface MoveDialogProps {
  open: boolean;
  /** Carte déplacée ; gardée après la fermeture pour l'animation de sortie. */
  cardKey: CardKey | null;
  draft: Draft;
  catalog: Catalog;
  onMove: (key: CardKey, target: MoveTarget) => void;
  onClose: () => void;
}

/**
 * « Move to… » (maquette : Mobile — Move to… sheet) : un rang, une position au pas à pas, puis « Move here » ;
 * ou « Back to Unranked ». Sans glisser. Panneau bas sous 700 px.
 */
export function MoveDialog({ open, cardKey, draft, catalog, onMove, onClose }: MoveDialogProps) {
  const titleId = useId();
  return (
    <Dialog open={open} onClose={onClose} labelledBy={titleId}>
      {cardKey !== null && (
        <MoveForm key={`${cardKey}:${String(open)}`} titleId={titleId} cardKey={cardKey} draft={draft} catalog={catalog} onMove={onMove} onClose={onClose} />
      )}
    </Dialog>
  );
}


function MoveForm({ titleId, cardKey, draft, catalog, onMove, onClose }: Omit<MoveDialogProps, 'open' | 'cardKey'> & { titleId: string; cardKey: CardKey }) {
  const from = locate(draft, cardKey);
  const [dest, setDest] = useState<string>(from?.tierId ?? draft.tiers[0]?.id ?? '');
  const tier = draft.tiers.find((t) => t.id === dest);
  // Positions possibles dans le rang choisi : la carte compte une fois, qu'elle y soit déjà ou non.
  const slots = tier ? tier.items.filter((k) => k !== cardKey).length + 1 : 1;
  const [index, setIndex] = useState<number>(from?.tierId === dest ? from.index : slots - 1);
  const at = Math.min(Math.max(index, 0), slots - 1);

  const view = resolveCard(catalog, draft, cardKey);
  const name = view.available ? cardText(draft.mode, view).short : 'Unavailable entry';
  const fromTier = from ? draft.tiers.find((t) => t.id === from.tierId) : undefined;
  const current = from && fromTier ? `Currently in tier ${fromTier.label}, position ${from.index + 1} of ${fromTier.items.length}` : 'Currently in Unranked';
  const unchanged = from?.tierId === dest && from.index === at;

  const choose = (id: string) => {
    setDest(id);
    const t = draft.tiers.find((x) => x.id === id);
    const n = t ? t.items.filter((k) => k !== cardKey).length + 1 : 1;
    // Le rang actuel garde la position actuelle ; un autre rang propose la dernière place.
    setIndex(from?.tierId === id ? from.index : n - 1);
  };

  const confirm = () => {
    if (unchanged || !tier) {
      onClose();
      return;
    }
    onMove(cardKey, { tierId: dest, index: at });
  };

  return (
    <>
      <DialogHeader titleId={titleId} title={<>Move {name}</>} onClose={onClose}>
        <p className="los-muted">{current}</p>
      </DialogHeader>

      <fieldset className="los-fieldset">
        <legend className="los-label">Tier</legend>
        <div className="los-tier-pick">
          {draft.tiers.map((t) => {
            const n = t.items.length;
            const count = n === 1 ? '1 card' : `${n} cards`;
            return (
              <button
                key={t.id}
                type="button"
                className="los-tp"
                aria-pressed={dest === t.id}
                data-autofocus={dest === t.id || undefined}
                onClick={() => {
                  choose(t.id);
                }}
              >
                <span className="los-tp-sw" style={{ background: t.color, color: TIER_INK }}>
                  {t.label}
                </span>
                {/* Nom accessible = texte visible (WCAG 2.5.3) : « S 2 cards ». L'espace est sans effet dans la grille. */}{' '}
                <span className="los-tp-n">{count}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="los-stepper" role="group" aria-label="Position">
        <span className="los-label" style={{ margin: 0 }} aria-hidden="true">
          Position
        </span>
        <StepButton label="First position" disabled={at === 0} onPress={() => { setIndex(0); }} path="M17 18l-6-6 6-6M7 6v12" />
        <StepButton label="One position earlier" disabled={at === 0} onPress={() => { setIndex(at - 1); }} path="M15 5l-7 7 7 7" />
        <output aria-live="polite">
          Position {at + 1} of {slots}
        </output>
        <StepButton label="One position later" disabled={at >= slots - 1} onPress={() => { setIndex(at + 1); }} path="M9 5l7 7-7 7" />
        <StepButton label="Last position" disabled={at >= slots - 1} onPress={() => { setIndex(slots - 1); }} path="M7 6l6 6-6 6M17 6v12" />
      </div>

      <div className="los-actions">
        <button type="button" className="los-btn los-btn-primary" onClick={confirm}>
          Move here
        </button>
        <button
          type="button"
          className="los-btn"
          aria-disabled={from === null || undefined}
          onClick={() => {
            if (from !== null) onMove(cardKey, { pool: true });
          }}
        >
          Back to Unranked
        </button>
        <button type="button" className="los-btn los-btn-quiet" onClick={onClose}>
          Cancel
        </button>
      </div>
    </>
  );
}

interface StepButtonProps {
  label: string;
  disabled: boolean;
  onPress: () => void;
  path: string;
  children?: ReactNode;
}

/**
 * `aria-disabled` plutôt que `disabled` : un bouton qui se désactive sous le doigt (« First position » une fois
 * en première place) garde le focus au lieu de le renvoyer au début du dialogue.
 */
function StepButton({ label, disabled, onPress, path }: StepButtonProps) {
  return (
    <button
      type="button"
      className="los-icon-btn"
      aria-label={label}
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (!disabled) onPress();
      }}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d={path} />
      </svg>
    </button>
  );
}
