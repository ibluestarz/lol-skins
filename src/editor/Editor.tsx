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
import { useCallback, useDeferredValue, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
  poolSorts,
  rankedKeys,
  releaseOf,
  recolorTier,
  renameTier,
  defaultTitle,
  reset,
  resolveCard,
  retitle,
  TITLE_MAX,
  restoreTier,
  scopeStats,
  type Selection,
  type SkinId,
  unrank,
  draftKey,
  chosenSkinCount,
  resetChoices,
} from '../domain/index.ts';
import { useAnnounce, useToast } from '../feedback/context.ts';
import { scrollBehavior, useReducedMotion, withViewTransition } from '../ui/motion.ts';
import { CardFace } from './Card.tsx';
import { CardBadgeContext, CardReleaseContext } from './cardBadge.ts';
import { cardText, familyBadge, releaseLabel } from './cardText.ts';
import {
  commitDrop,
  containerOf,
  containerOfTarget,
  describePlace,
  describePosition,
  isBounce,
  leave,
  parseDndId,
  type Point,
  POOL_DND_ID,
  previewOver,
  sameContainer,
  tierDndId,
  type Trail,
} from './dnd.ts';
import { takeCarryNotice, takeRestoreNotice, useDraft, useHistory } from './draftStore.ts';
import { type DialogsHandle, EditorDialogs } from './EditorDialogs.tsx';
import type { MoveTarget } from './MoveDialog.tsx';
import { Pool, POOL_RESULTS_ID } from './Pool.tsx';
import { DEFAULT_POOL_STATE, isFiltering, type PoolState } from './poolState.ts';
import { PoolToolbar } from './PoolToolbar.tsx';
import { ScopeBar } from './ScopeBar.tsx';
import { choiceMessage, currentSkinId } from './skinPicker.ts';
import type { TierMenuActions } from './TierMenu.tsx';
import { TierRow } from './TierRow.tsx';

/** Le clic qui suit un dépôt (souris, tactile, Espace) n'ouvre pas l'action principale. */
/** Appui long avant un glisser tactile (comme les applications natives). */
const TOUCH_HOLD_MS = 500;
const CLICK_GUARD_MS = 250;
/** Durée du rebond de dépôt (design.md : 420 ms). */
const DROP_MS = 420;
/** Durée du retour de la carte flottante à sa place ; le rebond part ensuite, sinon il serait caché dessous. */
const OVERLAY_DROP_MS = 220;

/**
 * Props de DndContext définies une fois (T12) : un objet recréé à chaque rendu changeait la valeur du contexte
 * de dnd-kit, et les 500 cartes d'un rang très rempli (`useSortable`) se re-rendaient à chaque clic.
 */
/**
 * Mesure des zones de dépôt avant, pendant et après le glisser (T08). T12 a essayé `WhileDragging` : la réserve
 * était alors mesurée trop tôt au démarrage, et un glisser d'un rang vers la réserve la manquait une fois sur trois.
 */
const MEASURING = { droppable: { strategy: MeasuringStrategy.Always } };
const AUTO_SCROLL = { threshold: { x: 0, y: 0.15 }, acceleration: 14 };

const dropAnimation: DropAnimation = {
  duration: OVERLAY_DROP_MS,
  easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
  sideEffects: defaultDropAnimationSideEffects({ styles: { active: { opacity: '0.35' } } }),
};

/** Champ où le joueur tape (hors dialogue) : un retour de focus différé ne doit pas l'interrompre. */
function isTypingTarget(el: Element | null): boolean {
  if (!(el instanceof HTMLElement) || el.closest('dialog')) return false;
  if (el instanceof HTMLTextAreaElement || el.isContentEditable) return true;
  return el instanceof HTMLInputElement && ['text', 'search', 'email', 'url', 'tel', 'number', 'password'].includes(el.type);
}

/** Nombres sans séparateur de milliers, comme la maquette (« 2140 cards »). */
const fmt = (n: number): string => String(n);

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
  /** Dialogues (Move to…, galerie, TierMenu, Reset) : leur état vit dans EditorDialogs, hors du tableau (T12). */
  const dialogs = useRef<DialogsHandle>(null);

  const [drag, setDrag] = useState<DragState | null>(null);
  const previewRef = useRef<Draft>(draft);
  /** Point visé au dernier calcul de cible, et conteneurs déjà quittés depuis ce point (`isBounce`). */
  const pointRef = useRef<Point>({ x: 0, y: 0 });
  const trailRef = useRef<Trail | null>(null);
  const lastDragEnd = useRef(0);
  const [dropped, setDropped] = useState<CardKey | null>(null);
  /** Où poser le focus à la fermeture du TierMenu, si ce n'est pas son bouton ⋮ (rang supprimé). */
  const menuFocus = useRef<string | null>(null);
  const [reveal, setReveal] = useState<CardKey | null>(null);

  // Recherche, tri, filtre et groupement de la réserve : temporaires, jamais stockés (T09). La valeur différée
  // garde la saisie fluide sur 2 140 cartes.
  const [poolState, setPoolState] = useState<PoolState>(DEFAULT_POOL_STATE);
  const options = useDeferredValue(poolState);
  const shown = drag?.preview ?? draft;
  const view = useMemo(() => pool(shown, catalog, options), [shown, catalog, options]);
  const viewKey = `${options.search.trim()}|${options.sort}|${options.group}|${options.rarity ?? ''}|${options.gender ?? ''}|${String(options.teams)}|${options.itemMode ?? ''}|${options.period}`;
  const sorts = useMemo(() => poolSorts(catalog, selection.mode), [catalog, selection.mode]);
  const releaseLabelOf = useCallback(
    (v: CardView) => {
      const r = releaseOf(catalog, v);
      return r && releaseLabel(r);
    },
    [catalog],
  );

  /** Badge de gamme : Skin Lines à plusieurs familles seulement (scénario Star Guardian + PROJECT). */
  const badgeFamilies = useMemo(() => {
    if (selection.mode !== 'lines' || selection.scope.length < 2) return null;
    const { families } = indexCatalog(catalog);
    return selection.scope.map((id) => ({ id, name: families.get(id)?.name ?? id }));
  }, [catalog, selection]);
  const badgeOf = useCallback((v: CardView) => (badgeFamilies && v.kind === 'skin' ? familyBadge(v.skin.familyIds, badgeFamilies) : null), [badgeFamilies]);
  const stats = useMemo(() => scopeStats(catalog, selection), [catalog, selection]);
  /** Cartes classées qui comptent encore dans le périmètre (une entrée indisponible n'avance pas la jauge). */
  const eligibleSet = useMemo(() => new Set(eligibleFor(catalog, selection)), [catalog, selection]);
  const rankedEligible = rankedKeys(draft).filter((k) => eligibleSet.has(k)).length;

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
      containerOf(d, key).kind === 'pool' ? `${nameOf(d, key)} returned to Unranked` : `${nameOf(d, key)} moved to ${describePlace(d, key)}`,
    [nameOf],
  );

  // Toasts d'ouverture (une fois par session) : brouillon reporté d'une autre sélection, ou restauré du stockage.
  useEffect(() => {
    // Sélection inédite : rangs et placements communs repris de la précédente (texte du prototype).
    if (takeCarryNotice(key)) {
      toast({ id: 'restore', message: 'New selection: your tiers and shared placements were carried over.' });
      return;
    }
    const report = takeRestoreNotice(key);
    if (!report) return;
    const n = report.unavailable;
    const patch = report.fromCatalog
      ? n > 0
        ? ` ${n === 1 ? '1 entry is' : `${fmt(n)} entries are`} no longer in patch ${catalog.version}.`
        : ` Updated to patch ${catalog.version}.`
      : '';
    toast({ id: 'restore', message: `Draft restored — ${fmt(report.ranked)} ${report.ranked === 1 ? 'card' : 'cards'} ranked.${patch}` });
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

  /**
   * Focus (et défilement doux) sur un élément, à l'image suivante. Si entre-temps le joueur a pris un champ de
   * saisie (recherche de la réserve, titre), on ne le lui reprend pas : T13 a vu, sur WebKit, le retour du focus
   * après « Move to… » voler la recherche qu'on venait de commencer à taper.
   */
  const focusLater = useCallback((find: () => HTMLElement | null) => {
    const before = document.activeElement;
    requestAnimationFrame(() => {
      const el = find();
      if (!el) return;
      const now = document.activeElement;
      if (now !== before && now !== el && isTypingTarget(now)) return;
      el.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
      el.focus({ preventScroll: true });
    });
  }, []);

  /** Focus sur une carte, où qu'elle soit maintenant : l'id `data-card-key` est stable. */
  const focusCard = useCallback(
    (key: CardKey) => {
      focusLater(() => document.querySelector<HTMLElement>(`[data-card-key="${key}"]`));
    },
    [focusLater],
  );

  const focusSelector = useCallback(
    (selector: string) => {
      focusLater(() => document.querySelector<HTMLElement>(selector));
    },
    [focusLater],
  );

  const suppressClick = useCallback(() => performance.now() - lastDragEnd.current < CLICK_GUARD_MS, []);

  // ------------------------------------------------------------ glisser-déposer

  const sensors = useSensors(
    // Souris : 6 px avant de glisser, un clic reste un clic.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Tactile : appui long de 500 ms, doigt immobile (tolérance 6 px) ; sinon la page défile. À 200 ms, poser le doigt un
    // instant avant de balayer (geste courant pour défiler) démarrait un glisser vers le haut : le défilement
    // automatique faisait remonter la page (retour du 29/11, iPhone et Android). « Move to… » reste le chemin garanti.
    useSensor(TouchSensor, { activationConstraint: { delay: TOUCH_HOLD_MS, tolerance: 6 } }),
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
    const find = () => {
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
    };
    const found = find();
    pointRef.current = point;
    // Pointeur immobile : la carte ne revient pas dans un conteneur qu'elle vient de quitter (`isBounce`), elle
    // reste où l'aperçu la montre, et c'est là que le dépôt la mettra.
    const active = parseDndId(String(args.active.id));
    const target = parseDndId(found[0]?.id);
    const to = target && containerOfTarget(previewRef.current, target);
    if (active?.kind !== 'card' || !to) return found;
    const here = containerOf(previewRef.current, active.key);
    if (sameContainer(here, to) || !isBounce(trailRef.current, point, to)) return found;
    return [{ id: here.kind === 'pool' ? POOL_DND_ID : tierDndId(here.tierId) }];
  }, []);

  const keyOf = (id: string | number): CardKey | null => {
    const t = parseDndId(id);
    return t?.kind === 'card' ? t.key : null;
  };

  const onDragStart = ({ active, activatorEvent }: DragStartEvent) => {
    const key = keyOf(active.id);
    if (key === null) return;
    // Retour haptique au toucher (Android) : la carte est soulevée, le glisser commence.
    if (typeof TouchEvent !== 'undefined' && activatorEvent instanceof TouchEvent && 'vibrate' in navigator) navigator.vibrate(12);
    previewRef.current = draft;
    trailRef.current = null;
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
    trailRef.current = leave(trailRef.current, pointRef.current, containerOf(previewRef.current, key));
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
  // quel que soit l'ordre entre ces rappels et les gestionnaires ci-dessus. Le brouillon est lu par une
  // référence (T12) : l'objet reste le même d'un déplacement à l'autre, sans re-rendre toutes les cartes.
  const draftRef = useRef(draft);
  useLayoutEffect(() => {
    draftRef.current = draft;
  }, [draft]);
  const announcements = useMemo<Announcements>(() => {
    const current = () => draftRef.current;
    const where = (activeId: string | number, overId: string | number | undefined): string | undefined => {
      const key = keyOf(activeId);
      if (key === null) return undefined;
      const d = commitDrop(previewRef.current, key, parseDndId(overId));
      return describePlace(d, key);
    };
    return {
      onDragStart: ({ active }) => {
        const key = keyOf(active.id);
        return key === null ? undefined : `Picked up ${nameOf(current(), key)}, ${describePlace(current(), key)}.`;
      },
      onDragOver: ({ active, over }) => {
        // Au départ, la carte « survole » sa propre place : rien de neuf à dire après « Picked up ».
        if (over?.id === active.id) return undefined;
        const key = keyOf(active.id);
        const place = over ? where(active.id, over.id) : undefined;
        return key === null || !place ? undefined : `${nameOf(current(), key)} is over ${place}.`;
      },
      onDragEnd: ({ active, over }) => {
        const key = keyOf(active.id);
        if (key === null) return undefined;
        if (!over) return `${nameOf(current(), key)} dropped where it was, ${describePlace(current(), key)}.`;
        return `${nameOf(current(), key)} dropped in ${where(active.id, over.id) ?? 'place'}.`;
      },
      onDragCancel: ({ active }) => {
        const key = keyOf(active.id);
        return key === null ? undefined : `Move cancelled. ${nameOf(current(), key)} is back in ${describePlace(current(), key)}.`;
      },
    };
  }, [nameOf]);

  const instructions = `Press Enter to ${selection.mode === 'best' ? 'choose the skin shown on this card' : 'choose a tier and a position'}. To drag instead, press Space, use the arrow keys to move, then Space or Enter to drop, or Escape to cancel.`;
  const accessibility = useMemo(() => ({ announcements, screenReaderInstructions: { draggable: instructions } }), [announcements, instructions]);

  // ------------------------------------------------------------ Move to…

  const openMove = useCallback((key: CardKey) => {
    dialogs.current?.openMove(key);
  }, []);

  /** Appelé par MoveDialog, une fois fermé. */
  const onMove = (key: CardKey, target: MoveTarget) => {
    const next = 'pool' in target ? unrank(draft, key) : place(draft, key, target.tierId, target.index);
    if (next === draft) return;
    update(() => next, { label: movedLabel(next, key), card: key });
    if ('pool' in target) setReveal(key);
    setDropped(key);
    // Prototype : le déplacement est annoncé (région invisible), sans toast.
    announce(`${movedLabel(next, key)}.`);
    focusCard(key);
  };

  // ------------------------------------------------------------ sélecteur de skin (mode best, T10)

  const openPicker = useCallback((key: CardKey) => {
    dialogs.current?.openPicker(key);
  }, []);

  /** Le skin change, la clé de carte non : le rang et la position restent les mêmes (D5). Appelé galerie fermée. */
  const onChoose = (key: CardKey, skinId: SkinId) => {
    const before = currentSkinId(catalog, draft, key);
    const next = chooseSkin(draft, catalog, key, skinId);
    if (next === draft || before === null) return;
    const view = resolveCard(catalog, next, key);
    const id = update(() => next, { label: view.available && view.kind === 'skin' ? `${view.champion.name} shown as ${view.skin.isBase ? 'Base skin' : view.skin.name}` : 'Skin changed', card: key });
    setDropped(key);
    if (!view.available || view.kind !== 'skin') return;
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

  const onActivate = selection.mode === 'best' ? openPicker : openMove;

  // ------------------------------------------------------------ rangs

  const openMenu = useCallback((tierId: string) => {
    dialogs.current?.openMenu(tierId);
  }, []);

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
      dialogs.current?.closeMenu();
      let id: number | null = null;
      void withViewTransition(() => {
        id = update(() => next, { label: `Tier ${tier.label} deleted` });
      });
      const n = freed.length;
      toast({
        id: 'tier-delete',
        message: `Tier ${tier.label} deleted.${n ? ` ${n === 1 ? '1 card' : `${n} cards`} returned to Unranked.` : ''}`,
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

  /** Undo (bouton, Ctrl/⌘+Z) et Redo (raccourci) : l'état revient, la carte touchée rebondit et reprend le focus. */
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
      // Prototype : « Last change undone. », sans toast.
      announce(dir === 'undo' ? `Last change undone: ${entry.label}.` : `Last change redone: ${entry.label}.`);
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

  const openExport = () => {
    if (rankedEligible === 0) {
      toast({ id: 'export', message: 'Rank at least one card to export your tier list.' });
      return;
    }
    dialogs.current?.openExport(draft);
  };

  const openReset = () => {
    dialogs.current?.openReset(draft);
  };

  /** Reset (prototype `doReset`) : les cartes retournent en réserve ; rangs, titre et choix de skin restent. Dialogue fermé. */
  const confirmReset = () => {
    const before = draft;
    let id: number | null = null;
    void withViewTransition(() => {
      id = update(reset, { label: 'Tier list reset' });
    });
    announce('Tier list reset.');
    toast({
      id: 'reset',
      message: 'Tier list reset. Every card is back in Unranked.',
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

  /** « Reset skins » (mode Best, 29/11) : confirmation d'abord ; sans skin choisi, on explique au lieu d'ouvrir. */
  const openResetSkins = () => {
    if (chosenSkinCount(draft) === 0) {
      toast({ id: 'reset-skins', message: 'Every champion already shows its base skin.' });
      return;
    }
    dialogs.current?.openResetSkins(draft);
  };

  const confirmResetSkins = () => {
    const before = draft;
    const n = chosenSkinCount(draft);
    let id: number | null = null;
    id = update(resetChoices, { label: 'Skins reset to base' });
    announce(`Skins reset: ${n} ${n === 1 ? 'champion is' : 'champions are'} back to the base skin.`);
    toast({
      id: 'reset-skins',
      message: `${n} ${n === 1 ? 'champion is' : 'champions are'} back to the base skin. Ranks are unchanged.`,
      action: {
        label: 'Undo',
        onAction: () => {
          if (id !== null && history.undoIfLast(id)) return;
          update(() => before, { label: 'Skins restored' });
          announce('Skins restored.');
        },
      },
    });
  };

  /** Titre de la tier list (champ de l'en-tête) : une seule entrée d'historique par saisie. */
  const onTitle = (value: string) => {
    update((d) => retitle(d, value), { label: 'Title changed', tag: 'title' });
  };

  const onTitleBlur = () => {
    if (draft.title.trim()) return;
    update((d) => retitle(d, defaultTitle(catalog, selection)), { label: 'Title changed', tag: 'title' });
  };

  // ------------------------------------------------------------ rendu

  const targetContainer = drag ? containerOf(drag.preview, drag.key) : null;
  const progress = stats.cards ? Math.round((rankedEligible / stats.cards) * 100) : 0;

  return (
    <CardBadgeContext.Provider value={badgeOf}>
      <CardReleaseContext.Provider value={releaseLabelOf}>
      <section className="los-ed" aria-labelledby="editor-title" data-dragging={drag ? '' : undefined}>
        <div className="los-ed-head">
          <h1 id="editor-title" className="los-sr">
            {draft.title || defaultTitle(catalog, selection)}
          </h1>
          <label className="los-sr" htmlFor="draft-title">
            Tier list title
          </label>
          <input
            id="draft-title"
            className="los-title"
            value={draft.title}
            maxLength={TITLE_MAX}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => {
              onTitle(e.target.value);
            }}
            onBlur={onTitleBlur}
          />
          <p className="los-progress">
            <strong>{rankedEligible}</strong> / {stats.cards} ranked
          </p>
          <span className="los-meter" aria-hidden="true">
            <span style={{ width: `${progress}%` }} />
          </span>
          <div className="los-tools">
            <button
              id="editor-undo"
              type="button"
              className="los-btn"
              aria-disabled={!history.canUndo || undefined}
              aria-keyshortcuts="Control+Z Meta+Z"
              title={history.undoLabel ? `Undo: ${history.undoLabel}` : 'Nothing to undo'}
              onClick={() => {
                if (history.canUndo) runHistory('undo', false);
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <path d="M9 7 4.5 11.5 9 16" />
                <path d="M5 11.5h9.5a5 5 0 0 1 0 10H11" />
              </svg>
              Undo
            </button>
            <button id="add-tier" type="button" className="los-btn" onClick={onAddTier}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
                <path d="M12 5v14M5 12h14" />
              </svg>
              Add tier
            </button>
            <button
              id="editor-export"
              type="button"
              className="los-btn"
              aria-haspopup="dialog"
              aria-disabled={rankedEligible === 0 || undefined}
              title={rankedEligible === 0 ? 'Rank at least one card to export' : 'Download or copy this tier list as an image'}
              onClick={openExport}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" />
                <path d="M5 19.5h14" />
              </svg>
              <span className="los-btn-label">Export</span>
            </button>
            <button id="editor-reset" type="button" className="los-btn los-btn-quiet" aria-haspopup="dialog" onClick={openReset}>
              Reset
            </button>
          </div>
        </div>

        <ScopeBar catalog={catalog} selection={selection} draft={draft} />

        <DndContext
          sensors={sensors}
          collisionDetection={collision}
          measuring={MEASURING}
          autoScroll={AUTO_SCROLL}
          accessibility={accessibility}
          onDragStart={onDragStart}
          onDragOver={onDragOver}
          onDragEnd={onDragEnd}
          onDragCancel={onDragCancel}
        >
          <ol className="los-board" aria-label="Tiers">
            {shown.tiers.map((tier) => (
              <TierRow
                key={tier.id}
                tier={tier}
                draft={shown}
                catalog={catalog}
                targeted={targetContainer?.kind === 'tier' && targetContainer.tierId === tier.id}
                droppedKey={dropped}
                onActivate={onActivate}
                onMove={openMove}
                onOpenMenu={openMenu}
                suppressClick={suppressClick}
              />
            ))}
          </ol>

          <Pool
            mode={draft.mode}
            view={view}
            targeted={targetContainer?.kind === 'pool'}
            droppedKey={dropped}
            reveal={reveal}
            onActivate={onActivate}
            onMove={openMove}
            suppressClick={suppressClick}
            viewKey={viewKey}
            search={options.search}
            filtering={isFiltering(options)}
            onClearFilters={() => {
              setPoolState((st) => ({ ...st, search: '', rarity: null, gender: null, teams: false, itemMode: null, period: 'all' }));
              focusSelector('#pool-search');
            }}
            toolbar={
              <PoolToolbar
                mode={draft.mode}
                sorts={sorts}
                state={poolState}
                onChange={setPoolState}
                controls={POOL_RESULTS_ID}
                chosenSkins={chosenSkinCount(draft)}
                onResetSkins={openResetSkins}
              />
            }
          />

          <DragOverlay dropAnimation={reduced ? null : dropAnimation} zIndex={60}>
            {drag && (
              <div className="los-card is-overlay">
                <span className="los-card-main">
                  <CardFace mode={draft.mode} view={resolveCard(catalog, draft, drag.key)} />
                </span>
              </div>
            )}
          </DragOverlay>
        </DndContext>

        <EditorDialogs
          ref={dialogs}
          draft={draft}
          catalog={catalog}
          onMove={onMove}
          onChoose={onChoose}
          menuActions={menuActions}
          onConfirmReset={confirmReset}
          onConfirmResetSkins={confirmResetSkins}
          menuFocusRef={menuFocus}
          focusCard={focusCard}
          focusSelector={focusSelector}
        />
      </section>
      </CardReleaseContext.Provider>
    </CardBadgeContext.Provider>
  );
}
