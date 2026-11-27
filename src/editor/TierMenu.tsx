import { useCallback, useId, useState } from 'react';
import { Dialog, DialogHeader } from '../components/Dialog.tsx';
import { type Draft, type Tier, TIER_COLORS, TIER_INK, TIER_LABEL_MAX } from '../domain/index.ts';
import './TierMenu.css';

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

/** Renommer, recolorer, monter, descendre, supprimer (avec confirmation si le rang contient des cartes). */
export function TierMenu({ open, tierId, draft, actions, onClose }: TierMenuProps) {
  const titleId = useId();
  const index = draft.tiers.findIndex((t) => t.id === tierId);
  const tier = draft.tiers[index];
  return (
    <Dialog open={open && tier !== undefined} onClose={onClose} labelledBy={titleId} className="tier-menu">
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

function TierMenuBody({ titleId, tier, index, total, actions, onClose }: BodyProps) {
  const nameId = useId();
  const [name, setName] = useState(tier.label);
  const [confirming, setConfirming] = useState(false);
  // Passer d'une vue à l'autre retire le bouton qui avait le focus : on le pose sur l'équivalent de l'autre vue.
  const [moved, setMoved] = useState(false);
  // Identité stable : la ref ne rejoue qu'au montage d'une vue, pas à chaque frappe dans le champ.
  const focusOnMount = useCallback(
    (el: HTMLButtonElement | null) => {
      if (el && moved) el.focus();
    },
    [moved],
  );
  const count = tier.items.length;
  const cards = count === 1 ? '1 card' : `${count} cards`;

  const remove = () => {
    if (count > 0 && !confirming) {
      setConfirming(true);
      setMoved(true);
      return;
    }
    actions.remove(tier.id);
  };

  if (confirming) {
    return (
      <div className="tier-menu__confirm">
        <DialogHeader titleId={titleId} title={<>Delete tier {tier.label}?</>} onClose={onClose}>
          <p className="dialog__lead" id={`${titleId}-warn`}>
            {cards} will return to Unranked.
          </p>
        </DialogHeader>
        <footer className="dialog__foot">
          <button
            type="button"
            className="button"
            ref={focusOnMount}
            onClick={() => {
              setConfirming(false);
            }}
          >
            Keep tier
          </button>
          <button type="button" className="button button--danger" aria-describedby={`${titleId}-warn`} onClick={remove}>
            Delete tier
          </button>
        </footer>
      </div>
    );
  }

  return (
    <>
      <DialogHeader titleId={titleId} title={<>Edit tier {tier.label}</>} onClose={onClose}>
        <p className="dialog__lead">
          Position {index + 1} of {total} · {count === 0 ? 'empty' : cards}
        </p>
      </DialogHeader>

      <div className="dialog__body">
        <div className="tier-menu__field">
          <label className="dialog__legend" htmlFor={nameId}>
            Name
          </label>
          <input
            id={nameId}
            className="tier-menu__input"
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
        </div>

        <fieldset>
          <legend className="dialog__legend">Colour</legend>
          <div className="tier-menu__swatches">
            {TIER_COLORS.map((color) => (
              <label key={color} className="swatch" style={{ '--swatch': color, '--tier-ink': TIER_INK }}>
                <input
                  type="radio"
                  name="tier-color"
                  value={color}
                  checked={tier.color === color}
                  onChange={() => {
                    actions.recolor(tier.id, color);
                  }}
                />
                <span className="visually-hidden">{COLOR_NAMES[color] ?? color}</span>
                <svg className="swatch__check" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
                  <path d="M3.5 8.5 6.5 11.5 12.5 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="tier-menu__row" role="group" aria-label="Order">
          <OrderButton
            label="Move up"
            disabled={index === 0}
            onPress={() => {
              actions.move(tier.id, index - 1);
            }}
            path="M10 15V5M5.5 9.5 10 5l4.5 4.5"
          />
          <OrderButton
            label="Move down"
            disabled={index === total - 1}
            onPress={() => {
              actions.move(tier.id, index + 1);
            }}
            path="M10 5v10M5.5 10.5 10 15l4.5-4.5"
          />
        </div>
      </div>

      <footer className="dialog__foot tier-menu__foot">
        <button type="button" className="button button--danger-ghost" ref={focusOnMount} onClick={remove}>
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
            <path d="M4 6h12M8 6V4.5h4V6M6 6l.8 10h6.4L14 6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Delete tier
        </button>
        <button type="button" className="button button--primary" onClick={onClose}>
          Done
        </button>
      </footer>
    </>
  );
}

function OrderButton({ label, disabled, onPress, path }: { label: string; disabled: boolean; onPress: () => void; path: string }) {
  return (
    <button
      type="button"
      className="button tier-menu__order"
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (!disabled) onPress();
      }}
    >
      <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
        <path d={path} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {label}
    </button>
  );
}
