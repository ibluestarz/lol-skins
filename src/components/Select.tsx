import { type KeyboardEvent, type ReactNode, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

export interface SelectOption<T extends string> {
  readonly value: T;
  readonly label: string;
  /** Icône facultative avant le libellé (gemme de rareté). */
  readonly icon?: ReactNode;
  /** Libellé long : n'élargit le champ que lorsqu'il est choisi (sinon la barre garde la largeur de la maquette). */
  readonly wide?: boolean;
}

interface SelectProps<T extends string> {
  /** Libellé visible dans le champ (« Sort », « Rarity »), comme la maquette. */
  label: string;
  /** Nom accessible, qui contient le libellé visible (WCAG 2.5.3) : « Sort unranked cards ». */
  ariaLabel: string;
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (value: T) => void;
  /** Zone mise à jour par le choix (`aria-controls` du bouton). */
  controls?: string;
}

/**
 * Liste déroulante dans la DA du site (remplace le <select> natif, dont la liste système s'ouvrait en blanc sur le
 * thème sombre, retour du 29/11). Fermée : le champ de la maquette (.los-field). Motif ARIA « select-only combobox » :
 * le focus reste sur le bouton (aria-activedescendant) ; flèches, Home/End, Page, saisie d'une lettre, Entrée/Espace,
 * Échap, Tab. Le panneau s'ouvre vers le bas, ou vers le haut s'il manque de place (barre collante en bas d'écran).
 */
export function Select<T extends string>({ label, ariaLabel, value, options, onChange, controls }: SelectProps<T>) {
  const uid = useId();
  const listId = `${uid}-list`;
  const optId = (i: number): string => `${uid}-opt-${i}`;
  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(selectedIndex);
  const [placement, setPlacement] = useState<'below' | 'above'>('below');
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: '', at: 0 });
  const current = options[selectedIndex];
  /** Des options ont une icône : les autres gardent sa place, les libellés restent alignés. */
  const withIcons = options.some((o) => o.icon !== undefined);

  const openAt = useCallback(
    (index: number) => {
      const rect = root.current?.getBoundingClientRect();
      const wanted = Math.min(320, options.length * 40 + 12);
      setPlacement(rect && rect.bottom + wanted + 8 > window.innerHeight && rect.top > wanted + 8 ? 'above' : 'below');
      setActive(Math.min(Math.max(index, 0), options.length - 1));
      setOpen(true);
    },
    [options.length],
  );

  const commit = (index: number): void => {
    const option = options[index];
    setOpen(false);
    if (option && option.value !== value) onChange(option.value);
    button.current?.focus({ preventScroll: true });
  };

  // Clic ou toucher hors du champ : fermeture sans changement.
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent): void => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away, true);
    return () => {
      document.removeEventListener('pointerdown', away, true);
    };
  }, [open]);

  // L'option active reste visible dans le panneau.
  useLayoutEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  /** Saisie d'une lettre : première option dont le libellé commence par le texte tapé (en moins d'une seconde). */
  const typeahead = (key: string): number | null => {
    const now = performance.now();
    typed.current = { text: now - typed.current.at < 1000 ? typed.current.text + key.toLowerCase() : key.toLowerCase(), at: now };
    const start = open ? active : selectedIndex;
    for (let k = 1; k <= options.length; k++) {
      const i = (start + k) % options.length;
      if (options[i]?.label.toLowerCase().startsWith(typed.current.text)) return i;
    }
    return null;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    const last = options.length - 1;
    const move = (to: number): void => {
      event.preventDefault();
      setActive(Math.min(Math.max(to, 0), last));
    };
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
        event.preventDefault();
        openAt(selectedIndex);
      } else if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        openAt(event.key === 'Home' ? 0 : last);
      } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const hit = typeahead(event.key);
        if (hit !== null) {
          event.preventDefault();
          openAt(hit);
        }
      }
      return;
    }
    switch (event.key) {
      case 'ArrowDown':
        if (event.altKey) break;
        move(active + 1);
        return;
      case 'ArrowUp':
        if (event.altKey) {
          event.preventDefault();
          commit(active);
          return;
        }
        move(active - 1);
        return;
      case 'Home':
        move(0);
        return;
      case 'End':
        move(last);
        return;
      case 'PageDown':
        move(active + 8);
        return;
      case 'PageUp':
        move(active - 8);
        return;
      case 'Enter':
      case ' ':
        event.preventDefault();
        commit(active);
        return;
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        return;
      case 'Tab':
        commit(active);
        return;
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          const hit = typeahead(event.key);
          if (hit !== null) move(hit);
        }
    }
  };

  return (
    <div ref={root} className={open ? 'los-field los-select is-open' : 'los-field los-select'}>
      <span className="los-select-label" aria-hidden="true">
        {label}
      </span>
      <button
        ref={button}
        type="button"
        role="combobox"
        className="los-select-btn"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${listId}${controls ? ` ${controls}` : ''}` : controls}
        aria-activedescendant={open ? optId(active) : undefined}
        onClick={() => {
          if (open) setOpen(false);
          else openAt(selectedIndex);
        }}
        onKeyDown={onKeyDown}
      >
        {current?.icon}
        {/* Largeur fixe, celle de l'option la plus longue (comme un <select> natif, donc comme la maquette) : toutes les
            options sont empilées dans la même case, seule la valeur courante est visible. */}
        <span className="los-select-value">
          {options.filter((o) => !o.wide || o.value === current?.value).map((o) => (
            <span key={o.value} className="los-select-sizer" aria-hidden={o.value !== current?.value || undefined} data-current={o.value === current?.value || undefined}>
              {o.label}
            </span>
          ))}
        </span>
        <svg className="los-select-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div ref={list} id={listId} role="listbox" aria-label={ariaLabel} className={`los-select-list is-${placement}`} tabIndex={-1}>
          {options.map((o, i) => (
            // Clavier : géré par le bouton combobox (aria-activedescendant), comme le veut le motif ARIA.
            // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus
            <div
              key={o.value}
              id={optId(i)}
              role="option"
              aria-selected={i === selectedIndex}
              data-index={i}
              className={i === active ? 'los-select-opt is-active' : 'los-select-opt'}
              // Le focus reste sur le bouton (sinon le panneau se fermerait avant le clic).
              onPointerDown={(e) => {
                e.preventDefault();
              }}
              onPointerMove={() => {
                if (i !== active) setActive(i);
              }}
              onClick={() => {
                commit(i);
              }}
            >
              {o.icon ?? (withIcons && <span className="los-select-gem" aria-hidden="true" />)}
              <span>{o.label}</span>
              {i === selectedIndex && (
                <svg className="los-select-check" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
