import {
  type Announcements,
  closestCenter,
  closestCorners,
  type CollisionDetection,
  defaultDropAnimationSideEffects,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  type DropAnimation,
  KeyboardSensor,
  MeasuringStrategy,
  MouseSensor,
  pointerWithin,
  rectIntersection,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { useCallback, useDeferredValue, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { RARITY_IDS } from '../catalog/schema.ts';
import {
  addTier,
  type Catalog,
  type CardKey,
  type CardView,
  chooseSkin,
  deleteTier,
  type Draft,
  eligibleFor,
  indexCatalog,
  moveTier,
  place,
  pool,
  type PoolRarityFilter,
  rankedKeys,
  recolorTier,
  renameTier,
  reset,
  resolveCard,
  restoreTier,
  scopeStats,
  type Selection,
  type SkinId,
  unrank,
  DEFAULT_TIERS,
  draftKey,
} from '../domain/index.ts';
import { useAnnounce, useToast } from '../feedback/context.ts';
import { scrollBehavior, useReducedMotion, withViewTransition } from '../ui/motion.ts';
import { CardFace } from './Card.tsx';
import { CardBadgeContext } from './cardBadge.ts';
import { cardText, familyBadge } from './cardText.ts';
import { commitDrop, containerOf, describePlace, describePosition, parseDndId, previewOver } from './dnd.ts';
import { takeRestoreNotice, useDraft, useHistory } from './draftStore.ts';
import { HistoryBar } from './HistoryBar.tsx';
import { ResetDialog } from './ResetDialog.tsx';
import { MoveDialog, type MoveTarget } from './MoveDialog.tsx';
import { Pool, POOL_RESULTS_ID } from './Pool.tsx';
import { DEFAULT_POOL_STATE, isFiltering, type PoolState } from './poolState.ts';
import { PoolToolbar } from './PoolToolbar.tsx';
import { ScopeBar } from './ScopeBar.tsx';
import { SkinPicker } from './SkinPicker.tsx';
import { choiceMessage, currentSkinId } from './skinPicker.ts';
import { TierMenu, type TierMenuActions } from './TierMenu.tsx';
import { TierRow } from './TierRow.tsx';
import './Editor.css';

/** Le clic qui suit un dépôt (souris, tactile, Espace) n'ouvre pas l'action principale. */
const CLICK_GUARD_MS = 250;
/** Durée du rebond de dépôt (design.md : 420 ms). */
const DROP_MS = 420;
/** Durée du retour de la carte flottante à sa place ; le rebond part ensuite, sinon il serait caché dessous. */
const OVERLAY_DROP_MS = 220;

const dropAnimation: DropAnimation = {
  duration: OVERLAY_DROP_MS,
  easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
  sideEffects: defaultDropAnimationSideEffects({ styles: { active: { opacity: '0.35' } } }),
};

const fmt = (n: number): string => n.toLocaleString('en');

/** Brouillon déjà dans l'état de « Reset » : rangs par défaut, vides, aucun choix. Le bouton est alors désactivé. */
const isPristine = (d: Draft): boolean =>
  Object.keys(d.choice).length === 0 &&
  d.tiers.length === DEFAULT_TIERS.length &&
  d.tiers.every((t, i) => {
    const u = DEFAULT_TIERS[i];
    return u?.id === t.id && u.label === t.label && u.color === t.color && t.items.length === 0;
  });

const sameRanking = (a: Draft, b: Draft): boolean =>
  a.tiers.length === b.tiers.length &&
  a.tiers.every((t, i) => {
    const u = b.tiers[i];
    return u?.id === t.id && u.items.length === t.items.length && t.items.every((k, j) => u.items[j] === k);
  });

interface DragState {
  readonly key: CardKey;
  /** Brouillon tel qu'il serait si l'on déposait maintenant (la carte est déjà dans le conteneur visé). */
  readonly preview: Draft;
}

interface EditorProps {
  catalog: Catalog;
  selection: Selection;
}

/**
 * Éditeur d'une tier list : rangs, réserve, glisser-déposer (souris, tactile, clavier), « Move to… » et TierMenu.
 * Toute modification passe par une opération pure du domaine (place, unrank, moveTier, deleteTier…).
 */
export function Editor({ catalog, selection }: EditorProps) {
  const [draft, update] = useDraft(catalog, selection);
  const key = draftKey(selection);
  const history = useHistory(key);
  const announce = useAnnounce();
  const toast = useToast();
  const reduced = useReducedMotion();
  const [resetFrom, setResetFrom] = useState<Draft | null>(null);
  const [resetOpen, setResetOpen] = useState(false);

  const [drag, setDrag] = useState<DragState | null>(null);
  const previewRef = useRef<Draft>(draft);
  const lastDragEnd = useRef(0);
  const [dropped, setDropped] = useState<CardKey | null>(null);
  const [moveKey, setMoveKey] = useState<CardKey | null>(null);
  const [moveOpen, setMoveOpen] = useState(false);
  const [pickKey, setPickKey] = useState<CardKey | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  /** Le sélecteur passe la main à MoveDialog : pas de retour du focus sur la carte à sa fermeture. */
  const pickHandoff = useRef(false);
  const [menuTier, setMenuTier] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  /** Où poser le focus à la fermeture du TierMenu, si ce n'est pas son bouton ⋮ (rang supprimé). */
  const menuFocus = useRef<string | null>(null);
  const [reveal, setReveal] = useState<CardKey | null>(null);

  // Recherche, tri, filtre et groupement de la réserve : temporaires, jamais stockés (T09). La valeur différée
  // garde la saisie fluide sur 2 140 cartes.
  const [poolState, setPoolState] = useState<PoolState>(DEFAULT_POOL_STATE);
  const options = useDeferredValue(poolState);
  const shown = drag?.preview ?? draft;
  const view = useMemo(() => pool(shown, catalog, options), [shown, catalog, options]);
  const viewKey = `${options.search.trim()}|${options.sort}|${options.group}|${options.rarity ?? ''}`;

  /** Valeurs du filtre de rareté présentes dans le périmètre (en `best`, toutes : le skin affiché peut changer). */
  const rarityChoices = useMemo<readonly PoolRarityFilter[]>(() => {
    if (selection.mode === 'best') return [...RARITY_IDS, 'base'];
    const { skins } = indexCatalog(catalog);
    const present = new Set<PoolRarityFilter>();
    for (const k of eligibleFor(catalog, selection)) {
      const s = skins.get(k);
      if (s) present.add(s.isBase ? 'base' : (s.rarityId ?? 'base'));
    }
    return [...RARITY_IDS, 'base' as const].filter((r) => present.has(r));
  }, [catalog, selection]);

  /** Badge de gamme : Skin Lines à plusieurs familles seulement (scénario Star Guardian + PROJECT). */
  const badgeFamilies = useMemo(() => {
    if (selection.mode !== 'lines' || selection.scope.length < 2) return null;
    const { families } = indexCatalog(catalog);
    return selection.scope.map((id) => ({ id, name: families.get(id)?.name ?? id }));
  }, [catalog, selection]);
  const badgeOf = useCallback((v: CardView) => (badgeFamilies ? familyBadge(v.skin.familyIds, badgeFamilies) : null), [badgeFamilies]);
  const stats = useMemo(() => scopeStats(catalog, selection), [catalog, selection]);
  const ranked = rankedKeys(draft).length;

  const nameOf = useCallback(
    (d: Draft, key: CardKey): string => {
      const v = resolveCard(catalog, d, key);
      return v.available ? cardText(d.mode, v).short : 'Unavailable entry';
    },
    [catalog],
  );

  /** Libellé d'un déplacement, pour le toast et l'historique (« Ahri moved to S, 2 of 3 »). */
  const movedLabel = useCallback(
    (d: Draft, key: CardKey): string =>
      containerOf(d, key).kind === 'pool' ? `${nameOf(d, key)} returned to Unranked` : `${nameOf(d, key)} moved to ${describePosition(d, key)}`,
    [nameOf],
  );

  // Toast « Draft restored » à la première ouverture d'un brouillon stocké (une fois par session).
  useEffect(() => {
    const report = takeRestoreNotice(key);
    if (!report) return;
    const n = report.unavailable;
    const patch = report.fromCatalog
      ? n > 0
        ? ` · ${n === 1 ? '1 entry is' : `${fmt(n)} entries are`} no longer in patch ${catalog.version}`
        : ` · updated to patch ${catalog.version}`
      : '';
    toast({ id: 'restore', message: `Draft restored — ${fmt(report.ranked)} ${report.ranked === 1 ? 'card' : 'cards'} ranked${patch}` });
  }, [key, catalog.version, toast]);

  // ------------------------------------------------------------ retours visuels

  useEffect(() => {
    if (dropped === null) return;
    const t = window.setTimeout(() => {
      setDropped(null);
    }, DROP_MS + 30);
    return () => {
      window.clearTimeout(t);
    };
  }, [dropped]);

  /** Focus (et défilement doux) sur une carte, où qu'elle soit maintenant : l'id `data-card-key` est stable. */
  const focusCard = useCallback((key: CardKey) => {
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-card-key="${key}"]`);
      if (!el) return;
      el.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
      el.focus({ preventScroll: true });
    });
  }, []);

  const focusSelector = useCallback((selector: string) => {
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(selector);
      if (!el) return;
      el.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
      el.focus({ preventScroll: true });
    });
  }, []);

  const suppressClick = useCallback(() => performance.now() - lastDragEnd.current < CLICK_GUARD_MS, []);

  // ------------------------------------------------------------ glisser-déposer

  const sensors = useSensors(
    // Souris : 6 px avant de glisser, un clic reste un clic.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Tactile : appui de 200 ms (tolérance 8 px), sinon la page défile normalement.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    // Clavier : Espace soulève (Entrée reste l'action principale), flèches, Espace/Entrée dépose, Échap annule.
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] },
    }),
  );

  /**
   * La carte sous le point visé, sinon le conteneur (rang ou réserve) ; dans un rang non vide, la carte
   * la plus proche, pour que le fantôme s'insère à l'endroit exact. Point visé : le pointeur (souris,
   * tactile) ou, au clavier, le centre de la carte flottante. Sinon : coins les plus proches.
   */
  const collision = useCallback<CollisionDetection>((args) => {
    const r = args.collisionRect;
    const point = args.pointerCoordinates ?? { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    const hits = pointerWithin({ ...args, pointerCoordinates: point });
    const card = hits.find((h) => String(h.id).startsWith('card:'));
    if (card) return [card];
    const container = hits[0] ?? (args.pointerCoordinates ? rectIntersection(args)[0] : undefined);
    if (!container) return closestCorners(args);
    const target = parseDndId(container.id);
    if (target?.kind === 'tier') {
      const tier = previewRef.current.tiers.find((t) => t.id === target.tierId);
      const ids = new Set(tier?.items.map((k) => `card:${k}`));
      if (ids.size) {
        const nearest = closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => ids.has(String(c.id))) })[0];
        if (nearest) return [nearest];
      }
    }
    return [container];
  }, []);

  const keyOf = (id: string | number): CardKey | null => {
    const t = parseDndId(id);
    return t?.kind === 'card' ? t.key : null;
  };

  const onDragStart = ({ active }: DragStartEvent) => {
    const key = keyOf(active.id);
    if (key === null) return;
    previewRef.current = draft;
    setDrag({ key, preview: draft });
    setReveal(null);
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    const key = keyOf(active.id);
    const target = parseDndId(over?.id);
    if (key === null || !target || !over) return;
    const rect = active.rect.current.translated;
    const after = rect ? rect.left + rect.width / 2 > over.rect.left + over.rect.width / 2 : false;
    const next = previewOver(previewRef.current, key, target, after);
    if (next === previewRef.current) return;
    previewRef.current = next;
    setDrag({ key, preview: next });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const key = keyOf(active.id);
    lastDragEnd.current = performance.now();
    setDrag(null);
    if (key === null || !over) return;
    const final = commitDrop(previewRef.current, key, parseDndId(over.id));
    // Sortie puis retour au même endroit : nouvel objet, même contenu. Rien à enregistrer ni à faire rebondir.
    if (sameRanking(final, draft)) return;
    update(() => final, { label: movedLabel(final, key), card: key });
    if (containerOf(final, key).kind === 'pool') setReveal(key);
    if (reduced) setDropped(key);
    else
      window.setTimeout(() => {
        setDropped(key);
      }, OVERLAY_DROP_MS);
  };

  const onDragCancel = () => {
    lastDragEnd.current = performance.now();
    previewRef.current = draft;
    setDrag(null);
  };

  // Annonces du glisser (région vivante de dnd-kit), calculées sur l'aperçu : pures, donc justes
  // quel que soit l'ordre entre ces rappels et les gestionnaires ci-dessus.
  const announcements = useMemo<Announcements>(() => {
    const where = (activeId: string | number, overId: string | number | undefined): string | undefined => {
      const key = keyOf(activeId);
      if (key === null) return undefined;
      const d = commitDrop(previewRef.current, key, parseDndId(overId));
      return describePlace(d, key);
    };
    return {
      onDragStart: ({ active }) => {
        const key = keyOf(active.id);
        return key === null ? undefined : `Picked up ${nameOf(draft, key)}, ${describePlace(draft, key)}.`;
      },
      onDragOver: ({ active, over }) => {
        // Au départ, la carte « survole » sa propre place : rien de neuf à dire après « Picked up ».
        if (over?.id === active.id) return undefined;
        const key = keyOf(active.id);
        const place = over ? where(active.id, over.id) : undefined;
        return key === null || !place ? undefined : `${nameOf(draft, key)} is over ${place}.`;
      },
      onDragEnd: ({ active, over }) => {
        const key = keyOf(active.id);
        if (key === null) return undefined;
        if (!over) return `${nameOf(draft, key)} dropped where it was, ${describePlace(draft, key)}.`;
        return `${nameOf(draft, key)} dropped in ${where(active.id, over.id) ?? 'place'}.`;
      },
      onDragCancel: ({ active }) => {
        const key = keyOf(active.id);
        return key === null ? undefined : `Move cancelled. ${nameOf(draft, key)} is back in ${describePlace(draft, key)}.`;
      },
    };
  }, [draft, nameOf]);

  // ------------------------------------------------------------ Move to…

  const openMove = useCallback((key: CardKey) => {
    setMoveKey(key);
    setMoveOpen(true);
  }, []);

  // Le focus revient explicitement à l'élément d'origine : la restauration native du <dialog> n'est pas
  // garantie partout, et la carte a pu changer de nœud DOM (déplacée dans un autre conteneur).
  const closeMove = useCallback(() => {
    setMoveOpen(false);
    if (moveKey !== null) focusCard(moveKey);
  }, [moveKey, focusCard]);

  const onMove = (key: CardKey, target: MoveTarget) => {
    const next = 'pool' in target ? unrank(draft, key) : place(draft, key, target.tierId, target.index);
    setMoveOpen(false);
    if (next === draft) return;
    update(() => next, { label: movedLabel(next, key), card: key });
    if ('pool' in target) setReveal(key);
    setDropped(key);
    // Le toast (role=status) est l'annonce : pas de doublon dans la région invisible.
    toast({
      id: 'move',
      message: movedLabel(next, key),
      duration: 4000,
    });
    focusCard(key);
  };

  // ------------------------------------------------------------ sélecteur de skin (mode best, T10)

  const openPicker = useCallback((key: CardKey) => {
    pickHandoff.current = false;
    setPickKey(key);
    setPickOpen(true);
  }, []);

  const closePicker = useCallback(() => {
    setPickOpen(false);
    if (pickHandoff.current) {
      pickHandoff.current = false;
      return;
    }
    if (pickKey !== null) focusCard(pickKey);
  }, [pickKey, focusCard]);

  /** Le skin change, la clé de carte non : le rang et la position restent les mêmes (D5). */
  const onChoose = (key: CardKey, skinId: SkinId) => {
    const before = currentSkinId(catalog, draft, key);
    setPickOpen(false);
    const next = chooseSkin(draft, catalog, key, skinId);
    if (next === draft || before === null) return;
    const view = resolveCard(catalog, next, key);
    const id = update(() => next, { label: view.available ? `${view.champion.name} shown as ${view.skin.isBase ? 'Base skin' : view.skin.name}` : 'Skin changed', card: key });
    setDropped(key);
    if (!view.available) return;
    // Le toast (role=status) est l'annonce : pas de doublon dans la région invisible.
    toast({
      id: 'skin',
      message: choiceMessage(view.champion.name, view.skin, describePosition(next, key)),
      action: {
        label: 'Undo',
        onAction: () => {
          if (id === null || !history.undoIfLast(id)) {
            update((d) => chooseSkin(d, catalog, key, before), { label: `${view.champion.name} skin restored`, card: key });
          }
          setDropped(key);
          const skin = indexCatalog(catalog).skins.get(before);
          announce(`${view.champion.name} back to ${!skin || skin.isBase ? 'Base skin' : skin.name}.`);
          focusCard(key);
        },
      },
    });
  };

  const onPickerMove = (key: CardKey) => {
    pickHandoff.current = true;
    setPickOpen(false);
    openMove(key);
  };

  const onActivate = selection.mode === 'best' ? openPicker : openMove;

  // ------------------------------------------------------------ rangs

  const openMenu = useCallback((tierId: string) => {
    setMenuTier(tierId);
    setMenuOpen(true);
  }, []);

  // Le focus est posé après l'événement `close` : la restauration native du <dialog> (vers un bouton
  // peut-être supprimé) a déjà eu lieu et ne peut plus le reprendre.
  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    const target = menuFocus.current ?? (menuTier === null ? null : `[data-tier-menu="${menuTier}"]`);
    menuFocus.current = null;
    if (target) focusSelector(target);
  }, [menuTier, focusSelector]);

  const menuActions: TierMenuActions = {
    rename: (tierId, label) => {
      update((d) => renameTier(d, tierId, label), { label: `Tier renamed to ${label.trim()}`, tag: `rename:${tierId}` });
    },
    recolor: (tierId, color) => {
      const label = draft.tiers.find((t) => t.id === tierId)?.label ?? '';
      update((d) => recolorTier(d, tierId, color), { label: `Tier ${label} recolored`, tag: `recolor:${tierId}` });
    },
    move: (tierId, toIndex) => {
      const label = draft.tiers.find((t) => t.id === tierId)?.label ?? '';
      void withViewTransition(() => {
        update((d) => moveTier(d, tierId, toIndex), { label: `Tier ${label} moved` });
      });
      announce(`Tier ${label} moved to position ${Math.min(Math.max(toIndex, 0), draft.tiers.length - 1) + 1} of ${draft.tiers.length}.`);
    },
    remove: (tierId) => {
      const at = draft.tiers.findIndex((t) => t.id === tierId);
      const tier = draft.tiers[at];
      if (!tier) return;
      const { draft: next, freed } = deleteTier(draft, tierId);
      // Le focus ira au rang suivant (ou précédent), sinon au bouton d'ajout, à la fermeture du menu.
      const neighbour = next.tiers[Math.min(at, next.tiers.length - 1)];
      menuFocus.current = neighbour ? `[data-tier-menu="${neighbour.id}"]` : '#add-tier';
      setMenuOpen(false);
      let id: number | null = null;
      void withViewTransition(() => {
        id = update(() => next, { label: `Tier ${tier.label} deleted` });
      });
      const n = freed.length;
      toast({
        id: 'tier-delete',
        message: n === 0 ? `Tier ${tier.label} deleted` : `Tier ${tier.label} deleted · ${n === 1 ? '1 card' : `${n} cards`} unranked`,
        action: {
          label: 'Undo',
          onAction: () => {
            let restoredId = tier.id;
            void withViewTransition(() => {
              // Dernière action : Undo de la pile. Sinon, restauration ciblée qui garde ce qui a été fait depuis.
              if (id !== null && history.undoIfLast(id)) return;
              update(
                (d) => {
                  const r = restoreTier(d, tier, at, freed);
                  restoredId = r.tiers[Math.min(at, r.tiers.length - 1)]?.id ?? tier.id;
                  return r;
                },
                { label: `Tier ${tier.label} restored` },
              );
            }).then(() => {
              focusSelector(`[data-tier-menu="${restoredId}"]`);
            });
            announce(`Tier ${tier.label} restored.`);
          },
        },
      });
    },
  };

  const onAddTier = () => {
    const next = addTier(draft);
    const added = next.tiers.at(-1);
    if (!added) return;
    void withViewTransition(() => {
      update(() => next, { label: `Tier ${added.label} added` });
    }).then(() => {
      focusSelector(`[data-tier-menu="${added.id}"]`);
    });
    announce(`Tier ${added.label} added at the bottom.`);
  };

  // ------------------------------------------------------------ historique et Reset (T11)

  /** Undo / Redo : l'état revient, la carte touchée rebondit et reprend le focus, le toast propose l'inverse. */
  const runHistory = (dir: 'undo' | 'redo', focus: boolean) => {
    let done: ReturnType<typeof history.undo> = null;
    void withViewTransition(() => {
      done = dir === 'undo' ? history.undo() : history.redo();
    }).then(() => {
      const entry = done;
      if (!entry) {
        announce(dir === 'undo' ? 'Nothing to undo.' : 'Nothing to redo.');
        return;
      }
      const card = entry.card;
      if (card !== undefined) {
        if (containerOf(entry.state, card).kind === 'pool') setReveal(card);
        setDropped(card);
        if (focus) focusCard(card);
      }
      const back = dir === 'undo' ? 'redo' : 'undo';
      // Le toast (role=status) est l'annonce.
      toast({
        id: 'history',
        message: `${dir === 'undo' ? 'Undone' : 'Redone'}: ${entry.label}`,
        duration: 5000,
        action: {
          label: back === 'redo' ? 'Redo' : 'Undo',
          onAction: () => {
            runHistory(back, true);
          },
        },
      });
    });
  };

  // Ctrl/⌘+Z, Ctrl+Shift+Z / Ctrl+Y. Hors champs de saisie (leur propre annulation), dialogues et glisser.
  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.altKey || !(event.ctrlKey || event.metaKey)) return;
    const k = event.key.toLowerCase();
    const dir = k === 'z' ? (event.shiftKey ? 'redo' : 'undo') : k === 'y' && !event.shiftKey ? 'redo' : null;
    if (!dir) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable]')) return;
    if (drag || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    runHistory(dir, false);
  });

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      onShortcut(event);
    };
    window.addEventListener('keydown', handler);
    return () => {
      window.removeEventListener('keydown', handler);
    };
  }, []);

  const resetDone = useRef(false);

  const openReset = () => {
    resetDone.current = false;
    setResetFrom(draft);
    setResetOpen(true);
  };

  const closeReset = useCallback(() => {
    setResetOpen(false);
    // Après Reset, le bouton est désactivé : le focus va sur Undo, la suite logique.
    focusSelector(resetDone.current ? '#history-undo' : '#history-reset');
  }, [focusSelector]);

  const confirmReset = () => {
    const before = draft;
    const n = rankedKeys(before).length;
    resetDone.current = true;
    setResetOpen(false);
    let id: number | null = null;
    void withViewTransition(() => {
      id = update(reset, { label: 'Tier list reset' });
    });
    toast({
      id: 'reset',
      message: n === 0 ? 'Tier list reset' : `Tier list reset · ${n === 1 ? '1 card' : `${fmt(n)} cards`} back in Unranked`,
      action: {
        label: 'Undo',
        onAction: () => {
          void withViewTransition(() => {
            if (id !== null && history.undoIfLast(id)) return;
            update(() => before, { label: 'Tier list restored' });
          });
          announce('Tier list restored.');
        },
      },
    });
  };

  // ------------------------------------------------------------ rendu

  const targetContainer = drag ? containerOf(drag.preview, drag.key) : null;
  const fromPool = drag ? containerOf(draft, drag.key).kind === 'pool' : false;
  const unit = selection.mode === 'best' ? 'champions' : stats.cards === 1 ? 'skin' : 'skins';
  const champions = `${fmt(stats.champions)} ${stats.champions === 1 ? 'champion' : 'champions'}`;

  return (
    <CardBadgeContext.Provider value={badgeOf}>
      <div className="editor" data-dragging={drag ? '' : undefined}>
        <header className="editor__head reveal">
          <div className="editor__heading">
            <p className="editor__eyebrow">Tier list</p>
            <h1 className="editor__title">{draft.title}</h1>
            <p className="editor__meta">
              <span>{selection.mode === 'best' ? champions : `${fmt(stats.cards)} ${unit} · ${champions}`}</span>
              <span className="editor__sep" aria-hidden="true">
                ·
              </span>
              <span className="editor__progress">
                <span className="editor__bar" aria-hidden="true">
                  <span style={{ inlineSize: `${stats.cards ? (ranked / stats.cards) * 100 : 0}%` }} />
                </span>
                {fmt(ranked)} ranked
              </span>
            </p>
          </div>
          <div className="editor__aside">
            <p className="editor__hint">
              {selection.mode === 'best' ? (
                <>
                  Drag cards into tiers, or select a card to <strong>choose its skin</strong>
                </>
              ) : (
                <>
                  Drag cards into tiers, or select a card to use <strong>Move to…</strong>
                </>
              )}
            </p>
            <HistoryBar
              history={history}
              canReset={!isPristine(draft)}
              onUndo={() => {
                runHistory('undo', false);
              }}
              onRedo={() => {
                runHistory('redo', false);
              }}
              onReset={openReset}
            />
          </div>
        </header>

        <ScopeBar catalog={catalog} selection={selection} draft={draft} />

        <DndContext
          sensors={sensors}
          collisionDetection={collision}
          measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
          autoScroll={{ threshold: { x: 0, y: 0.15 }, acceleration: 14 }}
          accessibility={{
            announcements,
            screenReaderInstructions: {
              draggable: `Press Enter to ${selection.mode === 'best' ? 'choose the skin shown on this card' : 'choose a tier and a position'}. To drag instead, press Space, use the arrow keys to move, then Space or Enter to drop, or Escape to cancel.`,
            },
          }}
          onDragStart={onDragStart}
          onDragOver={onDragOver}
          onDragEnd={onDragEnd}
          onDragCancel={onDragCancel}
        >
          <section className="board" aria-label="Tiers">
            <ol className="board__tiers">
              {shown.tiers.map((tier) => (
                <TierRow
                  key={tier.id}
                  tier={tier}
                  draft={shown}
                  catalog={catalog}
                  targeted={targetContainer?.kind === 'tier' && targetContainer.tierId === tier.id}
                  droppedKey={dropped}
                  onActivate={onActivate}
                  onOpenMenu={openMenu}
                  suppressClick={suppressClick}
                />
              ))}
            </ol>
            <button id="add-tier" type="button" className="board__add" onClick={onAddTier}>
              <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
                <path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
              </svg>
              Add tier
            </button>
          </section>

          <Pool
            mode={draft.mode}
            view={view}
            targeted={targetContainer?.kind === 'pool'}
            returning={targetContainer?.kind === 'pool' && !fromPool}
            droppedKey={dropped}
            reveal={reveal}
            onActivate={onActivate}
            suppressClick={suppressClick}
            viewKey={viewKey}
            filtering={isFiltering(options)}
            onClearFilters={() => {
              setPoolState((s) => ({ ...s, search: '', rarity: null }));
              focusSelector('#pool-search');
            }}
            toolbar={<PoolToolbar mode={draft.mode} state={poolState} onChange={setPoolState} rarities={rarityChoices} controls={POOL_RESULTS_ID} />}
          />

          <DragOverlay dropAnimation={reduced ? null : dropAnimation} zIndex={60}>
            {drag && (
              <div className="card card--overlay">
                <CardFace mode={draft.mode} view={resolveCard(catalog, draft, drag.key)} />
              </div>
            )}
          </DragOverlay>
        </DndContext>

        {selection.mode === 'best' && (
          <SkinPicker open={pickOpen} cardKey={pickKey} draft={draft} catalog={catalog} onChoose={onChoose} onMove={onPickerMove} onClose={closePicker} />
        )}
        <MoveDialog open={moveOpen} cardKey={moveKey} draft={draft} catalog={catalog} onMove={onMove} onClose={closeMove} />
        <TierMenu open={menuOpen} tierId={menuTier} draft={draft} actions={menuActions} onClose={closeMenu} />
        <ResetDialog open={resetOpen} draft={resetFrom ?? draft} onConfirm={confirmReset} onClose={closeReset} />
      </div>
    </CardBadgeContext.Provider>
  );
}
