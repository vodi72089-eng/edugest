# Déployer le serveur WhatsApp BAILYS sur Pterodactyl

> **Panneau NodeJS 22 (hostkita.xyz) :** lire en priorité [`README-node22.md`](./README-node22.md)
> et utiliser le dossier [`node22-deploy/`](./node22-deploy/) (bundle autonome, sans Bun ni npm install).
> Le guide ci-dessous décrit l'option egg/Bun pour un panel admin.

**Réponse courte : oui.** Pterodactyl exécute n'importe quel conteneur Docker via un « egg ».
Ce serveur est léger (Bun + Baileys, **pas de Chromium**) : il tient sans peine sur un serveur Pterodactyl.

Fichiers fournis :
- `egg-bailys-whatsapp.json` — egg prêt à importer dans le panel.

---

## 1. Importer l'egg (admin du panel)

1. Panel admin → **Nests** → créer/choisir une nest → **Import Egg** → sélectionner `egg-bailys-whatsapp.json`.
2. L'egg utilise l'image Docker `oven/bun:1` (elle doit être autorisée sur le nœud).

## 2. Créer le serveur

- Egg : **Bailys WhatsApp Server (EduGest)**
- Allouez **un port** (ex : 3001). Le port est injecté automatiquement dans `WA_PORT`.
- Le champ de démarrage peut rester par défaut.

## 3. Envoyer les fichiers

Dans le gestionnaire de fichiers du serveur, uploadez **le contenu de `mini-services/whatsapp-server/`**
(`index.ts`, `package.json`, `bun.lock`, `patch.mjs`) **sans `node_modules/` ni `.env`**.

Puis, dans la console du serveur :

```bash
bun install
bun patch.mjs
# ou : relancer le serveur, l'egg installe au premier démarrage
```

> Vous pouvez aussi lancer ce serveur en local avec `bun run whatsapp` et ne déployer ensuite.

## 4. Variables d'environnement (onglet Startup)

| Variable | Valeur |
|---|---|
| `WA_HOST` | `0.0.0.0` — **obligatoire**, sinon le port alloué reste injoignable |
| `WHATSAPP_API_KEY` | `openssl rand -hex 24` (même valeur que côté EduGest) |
| `WHATSAPP_CORS_ORIGINS` | l'origine de l'app, ex. `https://app.kelasi360.com` (jamais `*` en prod) |
| `WHATSAPP_AUTH_DIR` | `/home/container/whatsapp-auth` (volume du serveur) |

## 5. Démarrer et appairer

1. Cliquez **Start**. Le serveur doit afficher `démarré sur 0.0.0.0:<port>`.
2. Appairez WhatsApp (le pairing code / QR se fait depuis l'écran « Connexion WhatsApp » d'EduGest, ou via les routes du serveur).

## 6. Brancher EduGest dessus

Côté app (`.env.local` ou secrets Cloudflare) :

```bash
WHATSAPP_SERVER_URL=https://wa.votre-domaine.com   # ou http://IP:PORT
WHATSAPP_API_KEY=<la même clé>
```

## Points d'attention

- **HTTPS** : si l'app est servie en HTTPS, le navigateur/Worker bloquera un appel `http://` (contenu mixte).
  Pterodactyl ne gère pas TLS : placez le serveur derrière un reverse proxy (Caddy/Nginx) avec un domaine.
  Exception : les appels serveur à serveur (Next.js → WhatsApp) ne sont pas bloqués par le navigateur.
- **Une seule instance** : deux processus partageant le même `WHATSAPP_AUTH_DIR` se déconnectent mutuellement.
  Pendant une migration, arrêtez l'ancien serveur avant de démarrer le nouveau.
- **Sauvegardes** : planifiez une sauvegarde Pterodactyl du volume (la session WhatsApp en fait partie),
  sinon un serveur recréé demandera un nouvel appairage.
- **Redémarrages** : la session survit aux restarts tant que `WHATSAPP_AUTH_DIR` est dans `/home/container`.

## Dépannage : message non envoyé / non reçu

`{"ok":true}` signifie « accepté par WhatsApp », pas « livré ». Si un message n'arrive pas :
1. **Reconnecter le numéro** : `/status?session=<école>` doit être `connected` avec un `connectedPhone`. Sinon, ré-appairez depuis l'app (code valable ~2 minutes).
2. **Numéro restreint** : WhatsApp limite les clients non officiels (Baileys) ; le message part sans erreur mais n'est pas livré (ou fermetures répétées 401/403). Changez de numéro et réduisez les envois.

Détail complet dans `README-node22.md`.
