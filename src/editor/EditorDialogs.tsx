import { type RefObject, useCallback, useImperativeHandle, useRef, useState } from 'react';
import type { Catalog, CardKey, Draft, SkinId } from '../domain/index.ts';
import { ExportDialog } from './ExportDialog.tsx';
import { MoveDialog, type MoveTarget } from './MoveDialog.tsx';
import { ResetDialog } from './ResetDialog.tsx';
import { SkinsResetDialog } from './SkinsResetDialog.tsx';
import { SkinPicker } from './SkinPicker.tsx';
import { TierMenu, type TierMenuActions } from './TierMenu.tsx';

/** Ouverture des dialogues de l'éditeur, appelée depuis les cartes, les rangs et l'en-tête. */
export interface DialogsHandle {
  openMove: (key: CardKey) => void;
  openPicker: (key: CardKey) => void;
  openMenu: (tierId: string) => void;
  closeMenu: () => void;
  openReset: (from: Draft) => void;
  /** Export en image (T16), sur le brouillon au moment de l'ouverture. */
  openExport: (from: Draft) => void;
  /** Mode Best : confirmation avant de remettre tous les skins de base (29/11). */
  openResetSkins: (from: Draft) => void;
}

interface EditorDialogsProps {
  ref: RefObject<DialogsHandle | null>;
  draft: Draft;
  catalog: Catalog;
  /** Appelés une fois le dialogue fermé. */
  onMove: (key: CardKey, target: MoveTarget) => void;
  onChoose: (key: CardKey, skinId: SkinId) => void;
  menuActions: TierMenuActions;
  onConfirmReset: () => void;
  onConfirmResetSkins: () => void;
  /** Où poser le focus à la fermeture du TierMenu, si ce n'est pas son bouton ⋮ (rang supprimé). */
  menuFocusRef: RefObject<string | null>;
  focusCard: (key: CardKey) => void;
  focusSelector: (selector: string) => void;
}

/**
 * État des dialogues de l'éditeur (Move to…, galerie de skins, TierMenu, Reset), isolé de l'éditeur (T12) :
 * ouvrir ou fermer un dialogue ne re-rend plus le tableau. Avec un rang de 500 cartes, chaque rendu de
 * l'éditeur re-rendait toutes les cartes (contexte de dnd-kit).
 */
export function EditorDialogs({ ref, draft, catalog, onMove, onChoose, menuActions, onConfirmReset, onConfirmResetSkins, menuFocusRef, focusCard, focusSelector }: EditorDialogsProps) {
  const [move, setMove] = useState<{ key: CardKey | null; open: boolean }>({ key: null, open: false });
  const [pick, setPick] = useState<{ key: CardKey | null; open: boolean }>({ key: null, open: false });
  /** Le sélecteur passe la main à MoveDialog : pas de retour du focus sur la carte à sa fermeture. */
  const pickHandoff = useRef(false);
  const [menu, setMenu] = useState<{ tierId: string | null; open: boolean }>({ tierId: null, open: false });
  const [reset, setReset] = useState<{ from: Draft | null; open: boolean }>({ from: null, open: false });
  const [resetSkins, setResetSkins] = useState<{ from: Draft | null; open: boolean }>({ from: null, open: false });
  const [exporting, setExporting] = useState<{ from: Draft | null; open: boolean; n: number }>({ from: null, open: false, n: 0 });

  const openMove = useCallback((key: CardKey) => {
    setMove({ key, open: true });
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      openMove,
      openPicker: (key) => {
        pickHandoff.current = false;
        setPick({ key, open: true });
      },
      openMenu: (tierId) => {
        setMenu({ tierId, open: true });
      },
      closeMenu: () => {
        setMenu((m) => ({ ...m, open: false }));
      },
      openReset: (from) => {
        setReset({ from, open: true });
      },
      openResetSkins: (from) => {
        setResetSkins({ from, open: true });
      },
      openExport: (from) => {
        setExporting((e) => ({ from, open: true, n: e.n + 1 }));
      },
    }),
    [openMove],
  );

  // Le focus revient explicitement à l'élément d'origine : la restauration native du <dialog> n'est pas
  // garantie partout, et la carte a pu changer de nœud DOM (déplacée dans un autre conteneur).
  const closeMove = useCallback(() => {
    setMove((m) => ({ ...m, open: false }));
    if (move.key !== null) focusCard(move.key);
  }, [move.key, focusCard]);

  const closePicker = useCallback(() => {
    setPick((p) => ({ ...p, open: false }));
    if (pickHandoff.current) {
      pickHandoff.current = false;
      return;
    }
    if (pick.key !== null) focusCard(pick.key);
  }, [pick.key, focusCard]);

  // Le focus est posé après l'événement `close` : la restauration native du <dialog> (vers un bouton
  // peut-être supprimé) a déjà eu lieu et ne peut plus le reprendre.
  const closeMenu = useCallback(() => {
    setMenu((m) => ({ ...m, open: false }));
    const target = menuFocusRef.current ?? (menu.tierId === null ? null : `[data-tier-menu="${menu.tierId}"]`);
    menuFocusRef.current = null;
    if (target) focusSelector(target);
  }, [menu.tierId, menuFocusRef, focusSelector]);

  const closeReset = useCallback(() => {
    setReset((r) => ({ ...r, open: false }));
    focusSelector('#editor-reset');
  }, [focusSelector]);

  const closeResetSkins = useCallback(() => {
    setResetSkins((r) => ({ ...r, open: false }));
    focusSelector('#pool-reset-skins');
  }, [focusSelector]);

  const closeExport = useCallback(() => {
    setExporting((e) => ({ ...e, open: false }));
    focusSelector('#editor-export');
  }, [focusSelector]);

  return (
    <>
      {exporting.from && <ExportDialog key={exporting.n} open={exporting.open} draft={exporting.from} catalog={catalog} onClose={closeExport} />}
      {draft.mode === 'best' && (
        <SkinPicker
          open={pick.open}
          cardKey={pick.key}
          draft={draft}
          catalog={catalog}
          onChoose={(key, skinId) => {
            setPick((p) => ({ ...p, open: false }));
            onChoose(key, skinId);
          }}
          onMove={(key) => {
            pickHandoff.current = true;
            setPick((p) => ({ ...p, open: false }));
            openMove(key);
          }}
          onClose={closePicker}
        />
      )}
      <MoveDialog
        open={move.open}
        cardKey={move.key}
        draft={draft}
        catalog={catalog}
        onMove={(key, target) => {
          setMove((m) => ({ ...m, open: false }));
          onMove(key, target);
        }}
        onClose={closeMove}
      />
      <TierMenu open={menu.open} tierId={menu.tierId} draft={draft} actions={menuActions} onClose={closeMenu} />
      {draft.mode === 'best' && (
        <SkinsResetDialog
          open={resetSkins.open}
          draft={resetSkins.from ?? draft}
          onConfirm={() => {
            setResetSkins((r) => ({ ...r, open: false }));
            onConfirmResetSkins();
          }}
          onClose={closeResetSkins}
        />
      )}
      <ResetDialog
        open={reset.open}
        draft={reset.from ?? draft}
        onConfirm={() => {
          setReset((r) => ({ ...r, open: false }));
          onConfirmReset();
        }}
        onClose={closeReset}
      />
    </>
  );
}
