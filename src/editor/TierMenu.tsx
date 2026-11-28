import { useCallback, useId, useRef, useState } from 'react';
import { Dialog, DialogHeader } from '../components/Dialog.tsx';
import { type Draft, type Tier, TIER_COLORS, TIER_INK, TIER_LABEL_MAX } from '../domain/index.ts';

/** Noms lus des 8 couleurs (TIER_COLORS, même ordre). */
const COLOR_NAMES: Readonly<Record<string, string>> = {
  '#E9A07A': 'Peach',
  '#E6C36A': 'Gold',
  '#B6D58F': 'Green',
  '#86C8DA': 'Sky',
  '#B4ACE3': 'Lavender',
  '#E6A3C8': 'Pink',
  '#8ED6B8': 'Mint',
  '#C9C1B1': 'Stone',
};

export interface TierMenuActions {
  rename: (tierId: string, label: string) => void;
  recolor: (tierId: string, color: string) => void;
  move: (tierId: string, toIndex: number) => void;
  remove: (tierId: string) => void;
}

interface TierMenuProps {
  open: boolean;
  /** Rang édité ; gardé après la fermeture pour l'animation de sortie. */
  tierId: string | null;
  draft: Draft;
  actions: TierMenuActions;
  onClose: () => void;
}

/**
 * Réglages d'un rang (prototype : tier menu) : nom, couleur, monter, descendre, supprimer. La suppression d'un
 * rang qui contient des cartes demande une confirmation dans le dialogue ; le dernier rang ne se supprime pas.
 */
export function TierMenu({ open, tierId, draft, actions, onClose }: TierMenuProps) {
  const titleId = useId();
  const index = draft.tiers.findIndex((t) => t.id === tierId);
  const tier = draft.tiers[index];
  return (
    <Dialog open={open && tier !== undefined} onClose={onClose} labelledBy={titleId}>
      {tier && (
        <TierMenuBody
          key={`${tier.id}:${String(open)}`}
          titleId={titleId}
          tier={tier}
          index={index}
          total={draft.tiers.length}
          actions={actions}
          onClose={onClose}
        />
      )}
    </Dialog>
  );
}

interface BodyProps {
  titleId: string;
  tier: Tier;
  index: number;
  total: number;
  actions: TierMenuActions;
  onClose: () => void;
}

const Check = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

function TierMenuBody({ titleId, tier, index, total, actions, onClose }: BodyProps) {
  const nameId = useId();
  const [name, setName] = useState(tier.label);
  const [confirming, setConfirming] = useState(false);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const count = tier.items.length;
  const cards = count === 1 ? '1 card' : `${count} cards`;
  const lastTier = total < 2;
  // Identité stable : la ref ne rejoue qu'à l'apparition de l'alerte, pas à chaque rendu.
  const focusConfirm = useCallback((el: HTMLButtonElement | null) => {
    el?.focus();
  }, []);

  const remove = () => {
    if (lastTier) return;
    if (count > 0 && !confirming) {
      setConfirming(true);
      return;
    }
    actions.remove(tier.id);
  };

  return (
    <>
      <DialogHeader titleId={titleId} title={<>Edit tier {tier.label}</>} onClose={onClose} />

      <label className="los-label" htmlFor={nameId} style={{ marginTop: 14 }}>
        Name
      </label>
      <input
        id={nameId}
        className="los-input"
        type="text"
        value={name}
        maxLength={TIER_LABEL_MAX}
        autoComplete="off"
        spellCheck={false}
        data-autofocus
        onChange={(e) => {
          setName(e.target.value);
          // Renommage en direct : le rang se met à jour sous le dialogue. Un nom vide n'est jamais enregistré.
          if (e.target.value.trim()) actions.rename(tier.id, e.target.value);
        }}
        onBlur={() => {
          if (!name.trim()) setName(tier.label);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onClose();
          }
        }}
      />

      <fieldset className="los-fieldset">
        <legend className="los-label">Colour</legend>
        <div className="los-swatches">
          {TIER_COLORS.map((color) => {
            const on = tier.color === color;
            return (
              <button
                key={color}
                type="button"
                className="los-sw"
                style={{ background: color, color: TIER_INK }}
                aria-pressed={on}
                aria-label={COLOR_NAMES[color] ?? color}
                onClick={() => {
                  actions.recolor(tier.id, color);
                }}
              >
                {on && <Check />}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="los-actions">
        <button
          type="button"
          className="los-btn"
          aria-disabled={index === 0 || undefined}
          onClick={() => {
            if (index > 0) actions.move(tier.id, index - 1);
          }}
        >
          Move tier up
        </button>
        <button
          type="button"
          className="los-btn"
          aria-disabled={index === total - 1 || undefined}
          onClick={() => {
            if (index < total - 1) actions.move(tier.id, index + 1);
          }}
        >
          Move tier down
        </button>
        <button
          ref={deleteRef}
          type="button"
          className="los-btn los-btn-danger"
          aria-disabled={lastTier || undefined}
          title={lastTier ? 'A tier list keeps at least one tier' : undefined}
          onClick={remove}
        >
          Delete tier
        </button>
      </div>

      {confirming && (
        <div className="los-warn" role="alert">
          <p style={{ margin: 0 }} id={`${titleId}-warn`}>
            {cards} will return to Unranked. You can undo this right after.
          </p>
          <div className="los-actions" style={{ marginTop: 10 }}>
            {/* Focus sur l'action à confirmer, posé à l'apparition de l'alerte. */}
            <button
              type="button"
              className="los-btn los-btn-danger"
              aria-describedby={`${titleId}-warn`}
              ref={focusConfirm}
              onClick={remove}
            >
              Delete and unrank cards
            </button>
            <button
              type="button"
              className="los-btn los-btn-quiet"
              onClick={() => {
                setConfirming(false);
                deleteRef.current?.focus();
              }}
            >
              Keep tier
            </button>
          </div>
        </div>
      )}
    </>
  );
}
