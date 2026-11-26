# Revue du site Kelasi 360 (EduGest) — 26 novembre 2026

**Méthode** : lancement réel de `next dev` + navigation dans le navigateur, tests des API publiques et authentifiées, `tsc --noEmit`, ESLint complet (382 fichiers), lecture ciblée du code critique (auth, webhooks, seed, feature-gate).

**Note globale : 6,5/10** — bon produit fonctionnel avec une sécurité solide, mais le site était **totalement cassé au moment de la revue** (page 500 sur toutes les URLs), et l'architecture/configuration montrent des fragilités sérieuses.

| Axe | Note | Commentaire |
|-----|------|-------------|
| Sécurité API | 8,5/10 | 401/403 systématiques, anti-énumération, clés protégées — vérifié en exécution |
| Fiabilité / état actuel | 5/10 | Landing = HTTP 500 avant correction ; config PostCSS supprimée |
| Qualité du code | 7,5/10 | 0 erreur TS dans `src/`, 4 erreurs ESLint seulement |
| Architecture | 5/10 | `page.tsx` monolithe de 10 491 lignes / 645 Ko |
| Configuration & build | 5,5/10 | 3 lockfiles concurrents, `.env` incohérent, script `start` non portable |
| Données / contenu | 6/10 | Écoles de test « AUDIT-* » visibles publiquement, fiches vides (« fondée — ») |

---

## Erreurs trouvées (par gravité)

### 🔴 CRITIQUE — le site ne chargeait pas du tout (HTTP 500)

**1. `postcss.config.mjs` supprimé de l'arbre de travail.**
`git status` montrait `D postcss.config.mjs` (fichier tracké, supprimé localement). Sans la config PostCSS, Tailwind v4 ne compile plus et `next dev` renvoyait **500 sur toutes les pages** :
```
./src/app/globals.css:3:2 — Module not found: Can't resolve 'tw-animate-css'
```
Le module existe pourtant dans `node_modules` ; c'est la chaîne PostCSS entière qui était morte. **Corrigé pendant la revue** (restauré via `git checkout -- postcss.config.mjs`) — le site fonctionne à nouveau.
👉 À retenir : avant de supprimer un fichier de config « inutile », vérifier le rendu. Un simple `git status` l'aurait montré.

### 🟠 ÉLEVÉ

**2. Configuration d'environnement incohérente.**
- [.env](.env) pointe vers `DATABASE_URL=file:/home/z/my-project/db/custom.db` — un **chemin Linux** sur une machine **Windows**, et le fichier `db/custom.db` n'existe pas (seul `db/desktop-template.db` est présent). Ce `.env` ne peut pas fonctionner ; tout dépend du `.env.local` (Neon Postgres). Un simple renommage de `.env.local` casserait la connexion DB sans message clair.
- Trois **lockfiles concurrents** : `bun.lock`, `pnpm-lock.yaml` et `package-lock.json`. `node_modules` est installé par **pnpm** (junctions), mais les scripts utilisent `bun` (`start`) et `npm/npx` est utilisé au quotidien. Résultat concret déjà observé : `.next/types/validator.ts` généré par une autre version de Next → **4 erreurs `tsc` fantômes** (`AppRoutes`, `LayoutRoutes`, `ParamMap`, `AppRouteHandlerRoutes` non exportés) alors que `src/` est à 0 erreur.
- Le script `start` (`NODE_ENV=production bun .next/standalone/server.js`) utilise une syntaxe d'env Unix + bun : **ne fonctionne pas en cmd/PowerShell Windows** sans adaptation.

**3. Écoles de test exposées publiquement sur la landing.**
L'annuaire public affiche **« AUDIT-SUB MUZFYZJ6 », « AUDIT-TOK MUZDPEK6 », « AUDIT-SYNC MUYTNA93 »**, « complexe ebrillam » — des comptes de test créés par les scripts d'audit, avec des données vides (« 0 élèves », « fondée — », « — · avis »). Sur un vrai déploiement, ces fiches décrédibilisent le produit (et confirment que le seed d'audit ne nettoie pas après lui).

### 🟡 MOYEN

**4. Monolithe `page.tsx` : 10 491 lignes / 645 Ko.**
Toute l'application (landing + auth + dashboards + ~30 vues) est un unique composant client (`'use client'`). Conséquences mesurées : Babel « deoptimised » le fichier (>500 Ko), bundle client massif, rendu 100 % client (SEO de la landing inexistant pour un crawler classique), maintenance risquée (chaque fonctionnalité touche le même fichier). Les vues sont déjà découpées dans `src/components/views/` — le fichier racine reste le goulot.

**5. Erreurs ESLint — `react-hooks/set-state-in-effect` (4).**
- [src/app/page.tsx:4851](src/app/page.tsx) — `setIsMobileDevice()` appelé synchro dans un effet (double rendu au montage).
- [src/components/views/AttendanceView.tsx:124](src/components/views/AttendanceView.tsx) et `:149` — `setTeachersLoading(true)` / `setHistoryLoading(true)` synchro dans les effets de chargement.
- [src/hooks/useCurrency.ts:49](src/hooks/useCurrency.ts) — `setLoading(true)` synchro.
Ce sont des anti-patterns de performance (rendus en cascade), pas des bugs bloquants. + 3 directives `eslint-disable` devenues inutiles ([find-child/page.tsx:108](src/app/find-child/page.tsx), [StudentCardModal.tsx:110](src/components/views/StudentCardModal.tsx) et `:168`).

**6. Secret partagé par défaut dans `.env.example` (fichier suivi par git).**
`WHATSAPP_API_KEY` contient une **vraie valeur** (11 caractères) dans le template committé — le commentaire précise « OBLIGATOIRE de le changer en production », mais un défaut connu publiable reste une porte d'entrée si quelqu'un déploie sans le changer. `.env.production.example` (non tracké) contient aussi des valeurs réelles sur disque. Recommandation : remplacer par `changeme-generé-via-openssl` dans l'exemple tracké.

**7. Racine du dépôt encombrée : ~545 Mo hors `node_modules`.**
Une trentaine de logs (`dev-err.log`, `server.log`, `wa-log.txt`…), des dizaines de captures d'écran, des `.bak`, 6 rapports d'audit texte, des dossiers annexes entiers (`gbwhatsapp-desktop/`, `vidar-ai/`, `mobile-expo/`, `download/`, `upload/`) au même niveau que `src/`. Risques : fuite d'informations dans les logs, lenteur des outils de recherche/indexation, confusion sur ce qui est livrable.

### ⚪ MINEUR

**8. Incohérences d'affichage.**
- Vue Notes (super admin, vue plateforme) : l'en-tête annonce « 16 Notes » mais le tableau affiche « Aucune note » (le compteur est global, la liste exige un filtre école/classe).
- Landing : le filtre « Publique » est affiché avec le compteur 0 ; les fiches affichent « fondée — · avis » avec des tirets nus quand les données manquent.
- `/api/subscription-requests` retourne 404 alors que la lib `src/lib/subscription-requests.ts` existe (endpoint non monté ou renommé — à vérifier si l'UI l'appelle).

---

## Points forts vérifiés (pour être juste)

- **TypeScript** : 0 erreur dans `src/` (82 041 lignes, 383 fichiers) — les 4 erreurs restantes viennent uniquement de `.next/types` périmées.
- **ESLint** : 4 erreurs + 3 warnings sur 382 fichiers — très propre.
- **Sécurité vérifiée en exécution** : 20+ endpoints testés sans session → 401/403 partout où il faut (`/api/users`, `/api/students`, `/api/bulletins/[id]`, `/api/school/export-payload`, `/api/sync/*`…) ; `/api/reports/scheduler-run` exige sa clé ; `/api/sync/activate` réservé au client desktop ; `/api/schools` public n'expose que les champs d'annuaire ; anti-énumération du login (message identique « Invalid credentials » pour email inconnu et mauvais mot de passe) ; le seed génère des mots de passe forts uniques par compte ; `env.local` correctement gitigné.
- **Correctifs de l'audit interne réellement appliqués** (vérifiés dans le code, pas crus sur parole) : conversion de devise au webhook paiement (`convertedAmount` fait foi, `src/app/api/payments/webhook/route.ts:261-264`) ; paywall avec vérification d'expiration (`src/lib/feature-gate.ts:41`).
- **Fonctionnel** : landing, login, `/dashboard` super admin (stats, sidebar ~30 sections), vues Élèves/Notes, `/find-child` — tous navigués sans erreur JS console.
- **Documentation** rarement aussi bonne : README précis, PRODUCTION.md, RAPPORT-BUGS.md avec fichier:ligne et correctifs, CORRECTIONS.md.

## Plan d'action recommandé (ordre)

1. Committer la restauration de `postcss.config.mjs` (fait localement, à pousser).
2. Nettoyer la toolchain : garder **un seul** lockfile (pnpm), régénérer `.next` pour éliminer les erreurs tsc fantômes, rendre `start` portable (`cross-env` ou script npm sans `bun`).
3. Corriger `.env` (chemin Windows ou suppression du doublon au profit de `.env.local` documenté).
4. Nettoyer/archiver les écoles AUDIT-* et ne pas les exposer dans l'annuaire public.
5. Corriger les 4 `set-state-in-effect` (déplacer le flag loading dans le `.then`/`finally`).
6. Remplacer la clé WHATSAPP_API_KEY de `.env.example` par un placeholder.
7. Déplacer logs/captures/rapports vers `docs/archive/` + `.gitignore` dédié ; prévoir le découpage de `page.tsx` (commencer par la landing).

---

## Addendum — corrections appliquées le 26/11/2026 (commit `085e60b2`)

| # | Erreur | État |
|---|--------|------|
| 1 | `postcss.config.mjs` supprimé → 500 partout | ✅ Restauré (déjà identique à HEAD après restauration) |
| 2 | `.env` chemin Linux incohérent | ✅ Pointe désormais vers la même base Neon que `.env.local` (fichier gitigné) |
| 2b | `.env` **suivi par git** (découvert en corrigeant) | ✅ `git rm --cached .env` — plus aucun secret local ne peut être committé |
| 2c | 3 lockfiles concurrents | ⏸ Non traité (choix d'outil à trancher : garder pnpm, supprimer `bun.lock` + `package-lock.json`) |
| 3 | Écoles de test AUDIT-* publiques | ✅ Désactivées via l'API super admin (`isActive=false`, réversible) — annuaire public : 9 écoles |
| 5 | 4 erreurs ESLint `set-state-in-effect` | ✅ Corrigées (lazy init dans `page.tsx`, fetch en async dans AttendanceView/useCurrency) |
| 5b | 3 directives eslint-disable inutiles | ✅ Supprimées |
| 6 | Clé réelle dans `.env.example` | ✅ Remplacée par un placeholder + consigne de génération |
| 8 | Erreurs tsc fantômes (`.next/types`) | ✅ Disparues après régénération par `next build` (cause : `routes.d.ts` généré par vinext écrasé par next) |
| — | Script `start` non portable (bun + env Unix) | ✅ `node .next/standalone/server.js` (server.js pose NODE_ENV lui-même) |
| 4 | Monolithe `page.tsx` 10 491 lignes | ⏸ Non traité (refactor à planifier) |
| 7 | Racine du dépôt encombrée (~545 Mo) | ⏸ Non traité (ménage à faire) |

**Vérifications après corrections** : `tsc --noEmit` exit 0 (0 erreur, y compris `.next/types`), ESLint 0/0 sur les 5 fichiers modifiés, `next build` **exit 0** (174 routes), landing HTTP 200 sans école AUDIT, dashboard et session OK dans le navigateur.

⚠️ Resté remarqué pendant la build (non bloquant, exit 0) : ~33 fichiers API déclenchent l'avertissement Turbopack « Ecmascript file had an error » sur `import crypto from 'crypto'` — non fatale, mais migrer vers `node:crypto` éliminerait le bruit. Un ancien commit (`5ace0b43`) a mis une clé WhatsApp dans l'historique git de `.env` : faire la rotation du secret en production.
