import { useEffect } from 'react';
import { PRODUCT_NAME } from '../legal.ts';

/** Titre de l'accueil, choisi par le porteur du projet (01/12) ; le même que le `<title>` d'index.html. */
export const HOME_TITLE = 'LoS - League Of Skins';

/** « Page — League of Skins », ou le titre de l'accueil sans argument. Le layout annonce ce titre à chaque changement de page. */
export function useDocumentTitle(page?: string): void {
  useEffect(() => {
    document.title = page === undefined ? HOME_TITLE : `${page} — ${PRODUCT_NAME}`;
  }, [page]);
}
