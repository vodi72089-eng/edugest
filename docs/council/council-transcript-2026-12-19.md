# LLM Council — Transcript
**Date** : 2026-12-19 · **Question** : « Qu'est-ce qui manque à Kelasi 360 pour qu'elle vaille vraiment son prix, et quelle note lui donner ? »

## Question cadrée

Kelasi 360 (ex-EduGest), SaaS de gestion scolaire multi-tenant (Next.js 16, Prisma/Postgres, Cloudflare Workers, desktop Electron, mini-service WhatsApp), écoles d'Afrique francophone.
Prix : Freemium 0 $, Essentiel 100 $/mois, Standard 250 $, Premium 500 $, Entreprise 1000 $, Corporate sur devis.
État vérifié : build OK (174 routes), TypeScript 0 erreur. Revue indépendante 26/11 : 6,5/10 (sécurité API 8,5 ; architecture 5/10 pour le monolithe page.tsx ~10 500 lignes ; config 5,5 ; 75 erreurs lint react-hooks ; dépôt encombré ~545 Mo). Sécurité : critiques corrigés, moyens ouverts. Tests : suite sécurité CI, pas de suite produit automatisée visible.

---

## Conseillers (5)

### Le Contrarien
Le défaut fatal probable n'est pas dans les fonctionnalités : il est dans la promesse implicite du prix. Une école à 250 $/mois achète la certitude que le bulletin sera juste, que le reçu M-Pesa correspondra, et que personne ne verra les notes d'une autre école. Or cette preuve n'existe pas. Manquent : e2e des parcours critiques, réconciliation des paiements, résilience RDC (coupures, offline, retries WhatsApp, backup/restore testé), conformité mineurs, architecture découpée. Freemium 0 $ = piège support. **Note : 6/10, 8,5 possible. Je paierais 100 $, pas 500 $.**

### Le Penseur Premiers Principes
Une école achète trois choses : l'argent encaissé et tracé sans fuite, des données jamais perdues, des heures admin gagnées. Ce qui manque n'est pas médical/bibliothèque/convocations mais l'infrastructure de confiance : restore testé et affiché, connectivité instable gérée, boucle paiement complète, onboarding/import, support SLA. La dette technique est un multiplicateur de risque commercial. **Note : 7/10 produit, 5/10 sur la justification du prix haut.**

### L'Expansionniste
À 0,2 $/élève/mois, vous sous-facturez. Le meilleur actif : compte parent QR + WhatsApp (le parent est le payeur et vit sur WhatsApp). Manquent : portail parent mobile-first démontrable, offline réel, exports ministère, segmentation nette des paliers, métriques visibles. **Note : 7/10, potentiel 9 si le pari parent est exécuté avant un concurrent local.**

### L'Externe
Un directeur ne paie pas pour une liste de modules mais pour une promesse tenue trois fois : bulletin du trimestre, reçu fidèle, réponse aux contestations. Manquent : onboarding autonome, français simple, tolérance connexion instable, reprise des données, différence claire entre paliers. **Note : 6/10.**

### L'Exécutant
Le manque est la preuve que ça tient seul. Par retour sur effort : 1) restore de sauvegarde avec RPO/RTO ; 2) e2e du parcours payant (Playwright, 5 scénarios) ; 3) onboarding autonome ; 4) un seul lockfile ; 5) découpage progressif du monolithe. **Note : 7/10, 8,5 dès restore prouvé + tests + onboarding autonome.**

---

## Revue croisée (anonymisée à l'envoi)

Mapping : A = Expansionniste, B = Externe, C = Contrarien, D = Exécutant, E = Premiers Principes.

### Relecteur 1
1. Plus forte : **E** (recadre l'achat réel, sépare 7/10 produit et 5/10 tarif). D suit de près.
2. Angle mort : **B** — déclare n'avoir aucun contexte alors que tout était fourni ; généralités ; 6/10 = impression.
3. Raté par tous : **l'économie unitaire** (marge, support, commissions Mobile Money, conversations WhatsApp à 100 $/mois) ; le ROI chiffré ; tarification par élève ou annuelle alignée au cycle scolaire.

### Relecteur 2
1. Plus forte : **D** (classée par retour sur effort, sépare vendre et maintenir). C la plus complète.
2. Angle mort : **B** (posture persona sans priorité ni chiffre, n'aborde ni multi-tenant ni mineurs ni paliers hauts).
3. Raté : économie unitaire ; segment corporate où vit le 1000 $ ; aucune preuve côté client (churn, renouvellement, pilote) avant de fixer le prix.

### Relecteur 3
1. Plus forte : **C** (relie le prix à la promesse vendue, tranche, identifie le piège freemium).
2. Angle mort : **B** (invérifiable, pas de verdict par palier ; intuition de renouvellement = hypothèse).
3. Raté : test réel du consentement à payer (pilote payant, palier testé sur 2-3 écoles) ; comparaison au concurrent réel ; segment corporate ; le float Mobile Money sans question réglementaire.

### Relecteur 4
1. Plus forte : **C** (chaque manque relié à un bug coûteux ; position assumée).
2. Angle mort : **A** (pari réseau parents non prouvé ; la fiabilité est la condition du pari).
3. Raté : saisonnalité et trésorerie de l'école (qui paie en juillet-août ?) ; sécurité du compte parent QR ; qui encaisse l'abonnement (USD/CDF, Mobile Money business, impayés) ; contenu réel des paliers.

### Relecteur 5
1. Plus forte : **E** (recadre l'achat, sépare produit et prix, relie dette et coût commercial).
2. Angle mort : **B** (généralités, pas de hiérarchie ni de chemin au-delà de 6). A seconde plus faible, note surévaluée.
3. Raté : volonté de payer et marge non testées ; saisonnalité ; absence de vrai acheteur à 1000 $ ; n'osent pas proposer tarif par élève ou pilote payant. Quatre sur cinq convergent sur tests + sauvegarde : c'est un verdict.

---

## Verdict du président du conseil

### Où le conseil est d'accord
- Le manque n'est pas fonctionnel : c'est la **preuve de fiabilité** (e2e des parcours critiques, **restauration de sauvegarde testée**, réconciliation Mobile Money, webhooks observables, isolation multi-tenant).
- **100 $ se défend** dès la fiabilité prouvée ; **250–500 $ exige la preuve opérationnelle** ; **1000 $ n'a pas d'acheteur prouvé** (corporate seul candidat).
- Onboarding autonome, import/export des données, clause de sortie.
- La dette technique (monolithe, lockfiles, hooks) est un **coût commercial**, pas esthétique.

### Où le conseil se divise
- **Fiabilité d'abord** (4 conseillers) **contre Expansion d'abord** (Expansionniste : réseau parents/WhatsApp, potentiel 9). Résolution : la fiabilité est la condition du pari, pas son concurrent.
- **Prix trop bas ou trop haut ?** 0,2 $/élève est presque donné ; mais 250 $ pour une promesse non prouvée est trop cher. Le problème n'est pas le prix, c'est la preuve.
- **L'Externe** : 5/5 relecteurs la jugent la plus faible (généralités, pas de hiérarchie).

### Angles morts attrapés par la revue
- **Économie unitaire** jamais calculée : support, commissions Mobile Money, frais WhatsApp Business, agent IA, face à 100 $/mois.
- **Le 1000 $ vit dans le corporate** (consolidation multi-écoles) : personne ne l'a détaillé.
- **Saisonnalité et trésorerie** : les écoles paient à la rentrée, souvent en CDF ; qui paie en juillet-août ?
- **Qui encaisse l'abonnement lui-même** (devise, Mobile Money business, impayés).
- **Sécurité du compte parent QR** (jeton partagé, données de mineurs).
- **Aucune preuve de consentement à payer** : pas de pilote payant, pas de churn observé ; notes « au fauteuil » convergente 6–7/10 (comme la revue du 26/11).

### La recommandation
**Note du conseil : 6,5/10 aujourd'hui** (convergence 6–7), **potentiel 8–8,5/10**. Ne pas ajouter de fonctionnalités. Prouver d'abord, vendre ensuite :
- **100 $** : dès tests + restore + réconciliation.
- **250–500 $** : après un cycle scolaire prouvé, onboarding autonome, métriques de recouvrement.
- **1000 $** : uniquement en corporate avec besoin de consolidation démontré.

### La seule chose à faire en premier
Faire un **vrai exercice de restauration** de la base multi-tenant (backup → restore complet) et publier le **RPO/RTO** documenté.

---

# Deuxième passe (19/12/2026) — « Qu'est-ce qu'il reste encore à ajouter ? »

Contexte transmis : moteur Rust vérifié (160 combinaisons), suite sécurité 31/31, restore SQLite prouvé, restore Postgres NON vérifié, dette existante inchangée.

## Convergences (citées par plusieurs conseillers)
| Ajout | Cité par |
|---|---|
| Import des données existantes à l'onboarding (CSV/Excel : élèves, classes, soldes, notes en cours) | Contrarien, Expansionniste, Externe |
| Observabilité de production (traces, erreurs, métriques par école) + page de statut publique | Contrarien, Premiers Principes, Expansionniste |
| Restore Postgres réellement prouvé, chiffré et hors site | Contrarien, Expansionniste |
| Journal d'audit visible côté école + verrouillage des notes après publication | Contrarien, Exécutant, Externe |
| Facturation self-serve complète (Mobile Money local, dunning, proration, essai, factures/reçus) | Contrarien, Premiers Principes |

## Ajouts uniques par conseiller
- **Exécutant** : rapprochement Mobile Money (relevés M-Pesa/Orange/Airtel, doublons, remboursements) ; mode dégradé réseau web (file locale + rejeu idempotent) ; relance des impayés (WhatsApp/SMS en masse, échéanciers) ; export complet des données par école.
- **Premiers Principes** : tableau de bord de valeur pour le directeur (recouvrement, temps gagné, effectifs) ; documentation/formation en français par rôle.
- **Contrarien** : politique de conflits offline (Electron : deux enseignants qui saisissent les mêmes notes) ; cohérence entre le moteur de permissions Rust et l'état d'abonnement (l'expiration doit être dans le moteur, sinon un chemin la contourne).
- **Expansionniste** : cycle de fin d'année (passage de classe automatique, archivage pluriannuel, comparaison N vs N-1) ; multilingue WhatsApp (swahili, lingala) et messages vocaux ; API publique + webhooks ; benchmarks anonymisés entre écoles (Premium).
- **Externe** : comptes séparés par rôle au sein d'une même école (aujourd'hui souvent un seul identifiant partagé) ; documents vérifiables (numéro unique, QR, signature sur bulletins/reçus) ; canal de secours pour les parents (SMS ou coupon papier) ; saisie des notes par téléphone ; écoles pilotes citées + support avec délai promis.

## Synthèse de priorité du président
- **P0** : restore Postgres prouvé (seul échec irréversible), observabilité, import à l'onboarding.
- **P1** : facturation self-serve, audit/verrouillage des notes, rapprochement Mobile Money, relances impayés, export des données, mode dégradé + conflits offline.
- **P2** : tableau de bord de valeur, cycle de fin d'année, documents vérifiables, canal de secours parents, saisie notes mobile, multilingue WhatsApp, API publique, benchmarks, formation par rôle, écoles pilotes.

Aucun conseiller n'a proposé d'ajouter des modules métier avant ces points.

