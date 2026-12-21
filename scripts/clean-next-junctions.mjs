/**
 * Kelasi 360 — supprime les junctions/symlinks laissés par le build précédent
 * dans `.next/` AVANT de relancer `next build`.
 *
 * Pourquoi : le traceur Next (mode standalone, node_modules pnpm) crée des
 * junctions Windows — ex. `.next/node_modules/@prisma/client-<hash>`,
 * `.next/standalone/node_modules/.pnpm/node_modules/@img/colour` — pointant
 * via des chemins device (`\??\Global\C:\...`). Au build suivant, `next build`
 * essaie de nettoyer `.next/` mais `fs.unlink` échoue sur ces junctions avec
 * `EPERM: operation not permitted` → **un build sur deux échouait**
 * (vérifié le 27/11/2026 sur les deux chemins ci-dessus).
 *
 * Ce script parcourt `.next/` en profondeur et retire chaque reparse point avec
 * `fs.rmdirSync`, qui supprime le lien lui-même — jamais la cible réelle dans
 * `node_modules/`. Sans effet si rien à nettoyer.
 *
 * Usage : `node scripts/clean-next-junctions.mjs` (appelé par `npm run build`).
 */
import { existsSync, readdirSync, rmdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, '.next');

function clean(dir) {
  let removed = 0;
  let entries;
  try {
    if (!existsSync(dir)) return 0;
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return 0; // dossier verrouillé ou disparu entre-temps : ignoré
  }
  for (const ent of entries) {
    const p = join(dir, ent.name);
    // isSymbolicLink couvre junctions et symlinks (reparse points Windows) ;
    // on retire le lien AVANT de descendre dedans (il n'a rien à explorer).
    if (ent.isSymbolicLink()) {
      try {
        rmdirSync(p); // retire le lien, pas le contenu cible
        removed++;
        console.log(`[clean-next-junctions] junction retirée : ${p}`);
      } catch (e) {
        console.warn(`[clean-next-junctions] impossible de retirer ${p} (${e.code}) — ignoré`);
      }
    } else if (ent.isDirectory()) {
      removed += clean(p);
    }
  }
  return removed;
}

const n = clean(target);
console.log(`[clean-next-junctions] ${n} junction(s) nettoyée(s) dans .next/`);
