import { useEffect } from 'react';
import { PRODUCT_NAME } from '../legal.ts';

/** « Page — League of Skins ». Le layout annonce ce titre à chaque changement de page. */
export function useDocumentTitle(page: string): void {
  useEffect(() => {
    document.title = `${page} — ${PRODUCT_NAME}`;
  }, [page]);
}
