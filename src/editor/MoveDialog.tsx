import { type ReactNode, type SyntheticEvent, useId, useState } from 'react';
import { Dialog, DialogHeader } from '../components/Dialog.tsx';
import { type Catalog, type CardKey, type Draft, locate, resolveCard, TIER_INK } from '../domain/index.ts';
import { cardText } from './cardText.ts';
import { describePosition } from './dnd.ts';
import './MoveDialog.css';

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

/** « Move to… » : choisir un rang et une position, ou renvoyer la carte en réserve, sans glisser. */
export function MoveDialog({ open, cardKey, draft, catalog, onMove, onClose }: MoveDialogProps) {
  const titleId = useId();
  return (
    <Dialog open={open} onClose={onClose} labelledBy={titleId} className="move-dialog">
      {cardKey !== null && (
        <MoveForm key={`${cardKey}:${String(open)}`} titleId={titleId} cardKey={cardKey} draft={draft} catalog={catalog} onMove={onMove} onClose={onClose} />
      )}
    </Dialog>
  );
}

const POOL = 'pool';

function MoveForm({ titleId, cardKey, draft, catalog, onMove, onClose }: Omit<MoveDialogProps, 'open' | 'cardKey'> & { titleId: string; cardKey: CardKey }) {
  const from = locate(draft, cardKey);
  const [dest, setDest] = useState<string>(from?.tierId ?? draft.tiers[0]?.id ?? POOL);
  const tier = draft.tiers.find((t) => t.id === dest);
  // Positions possibles dans le rang choisi : la carte compte une fois, qu'elle y soit déjà ou non.
  const slots = tier ? tier.items.filter((k) => k !== cardKey).length + 1 : 0;
  const [index, setIndex] = useState<number>(from?.tierId === dest ? from.index : slots - 1);
  const at = Math.min(Math.max(index, 0), Math.max(slots - 1, 0));

  const view = resolveCard(catalog, draft, cardKey);
  const text = view.available ? cardText(draft.mode, view) : null;
  const name = text?.title ?? 'Unavailable entry';
  const unchanged = dest === POOL ? from === null : from?.tierId === dest && from.index === at;

  const choose = (id: string) => {
    setDest(id);
    const t = draft.tiers.find((x) => x.id === id);
    const n = t ? t.items.filter((k) => k !== cardKey).length + 1 : 0;
    // Le rang actuel garde la position actuelle ; un autre rang propose la dernière place.
    setIndex(from?.tierId === id ? from.index : n - 1);
  };

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (unchanged) {
      onClose();
      return;
    }
    onMove(cardKey, dest === POOL ? { pool: true } : { tierId: dest, index: at });
  };

  return (
    <form onSubmit={submit}>
      <DialogHeader titleId={titleId} title={<>Move {name}</>} onClose={onClose}>
        <p className="dialog__lead">
          {text?.subtitle && <>{text.subtitle} · </>}Now: {describePosition(draft, cardKey)}
        </p>
      </DialogHeader>

      <div className="dialog__body">
        <fieldset>
          <legend className="dialog__legend">Tier</legend>
          <div className="move-tiers">
            {draft.tiers.map((t) => {
              const others = t.items.filter((k) => k !== cardKey).length;
              return (
                <label key={t.id} className="move-tier" style={{ '--tier': t.color, '--tier-ink': TIER_INK }}>
                  <input
                    type="radio"
                    name="move-tier"
                    value={t.id}
                    checked={dest === t.id}
                    data-autofocus={dest === t.id || undefined}
                    onChange={() => {
                      choose(t.id);
                    }}
                  />
                  <span className="move-tier__chip" aria-hidden="true">
                    {t.label}
                  </span>
                  <span className="move-tier__text">
                    <span className="move-tier__name">{t.label}</span>
                    <span className="move-tier__count">{others === 1 ? '1 card' : `${others} cards`}</span>
                  </span>
                </label>
              );
            })}
            <label className="move-tier move-tier--pool">
              <input
                type="radio"
                name="move-tier"
                value={POOL}
                checked={dest === POOL}
                data-autofocus={dest === POOL || undefined}
                onChange={() => {
                  choose(POOL);
                }}
              />
              <span className="move-tier__chip" aria-hidden="true">
                <svg viewBox="0 0 20 20" width="18" height="18" focusable="false">
                  <path d="M8 5.5 3.5 10 8 14.5M4 10h8.5a4 4 0 0 1 0 8H11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span className="move-tier__name">Back to Unranked</span>
            </label>
          </div>
        </fieldset>

        <fieldset disabled={!tier} className="move-position">
          <legend className="dialog__legend">Position</legend>
          <div className="move-stepper">
            <StepButton label="First" disabled={at === 0} onPress={() => { setIndex(0); }} />
            <StepButton label="Earlier" icon disabled={at === 0} onPress={() => { setIndex(at - 1); }}>
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
                <path d="M3.5 8h9" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
              </svg>
            </StepButton>
            <output className="move-stepper__value" aria-live="polite">
              {tier ? (
                <>
                  <strong>{at + 1}</strong> of {slots}
                </>
              ) : (
                '—'
              )}
            </output>
            <StepButton label="Later" icon disabled={at >= slots - 1} onPress={() => { setIndex(at + 1); }}>
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
                <path d="M3.5 8h9M8 3.5v9" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
              </svg>
            </StepButton>
            <StepButton label="Last" disabled={at >= slots - 1} onPress={() => { setIndex(slots - 1); }} />
          </div>
        </fieldset>
      </div>

      <footer className="dialog__foot">
        <button type="button" className="button" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="button button--primary" aria-disabled={unchanged || undefined}>
          {dest === POOL ? 'Return to Unranked' : `Move to ${tier?.label ?? ''}`}
        </button>
      </footer>
    </form>
  );
}

interface StepButtonProps {
  label: string;
  /** Bouton icône : `label` devient son nom accessible. */
  icon?: boolean;
  disabled: boolean;
  onPress: () => void;
  children?: ReactNode;
}

/**
 * `aria-disabled` plutôt que `disabled` : un bouton qui se désactive sous le doigt (« First » une fois en
 * première place) garde le focus au lieu de le renvoyer au début du dialogue.
 */
function StepButton({ label, icon = false, disabled, onPress, children }: StepButtonProps) {
  return (
    <button
      type="button"
      className={icon ? 'move-stepper__btn move-stepper__btn--icon' : 'move-stepper__btn'}
      aria-label={icon ? label : undefined}
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (!disabled) onPress();
      }}
    >
      {icon ? children : label}
    </button>
  );
}
