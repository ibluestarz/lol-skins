import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * T12 — Manifeste du catalogue publié au moment du build : valeur initiale de la pastille du patch, du pied de
 * page et des chiffres de l'accueil (affichés sans attendre le réseau, donc sans décalage de mise en page).
 * Chaque publication d'un catalogue redéploie le site (T14) ; à l'exécution, `current.json` reste la référence.
 */
const catalogManifest = readFileSync(new URL('./public/catalog/current.json', import.meta.url), 'utf8');

export default defineConfig({
  plugins: [react()],
  define: { __CATALOG_MANIFEST__: JSON.stringify(catalogManifest) },
  build: { target: 'es2022' },
  preview: { port: 4173, strictPort: true },
});
