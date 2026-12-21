# BAILYS sur le panneau NodeJS 22 (hostkita.xyz)

Votre serveur a été créé en **NodeJS 22**. Le plus simple : utiliser le **bundle autonome** ci-dessous.
Toutes les dépendances Baileys sont déjà incluses dans `index.mjs` : **aucun `npm install`, aucun Bun, aucun Chromium**.

## Fichiers à uploader

Dossier : `mini-services/whatsapp-server/pterodactyl/node22-deploy/`

| Fichier | Rôle |
|---|---|
| `index.mjs` | serveur complet (bundle Node 22, ~9,4 Mo) |
| `index.js` | point d'entrée `import './index.mjs'` (compatibilité egg `node index.js`) |
| `package.json` | `"type": "module"` + script `start` |
| `.env.example` | modèle des variables |

Uploader les 3 premiers fichiers à la **racine de /home/container** du serveur (gestionnaire de fichiers du panneau, ou SFTP).
Si l'upload de 9,4 Mo échoue, zippers le dossier et utiliser « Extract » du gestionnaire de fichiers.

## Commande de démarrage

Onglet **Startup** → champ *Startup Command* :

```bash
cd /home/container && node index.js
```

(Le champ peut être pré-rempli par l'hébergeur ; le remplacer. Si le panneau n'affiche pas ce champ,
les fichiers `index.js` + `package.json` couvrent les commandes `node index.js` et `npm start`.)

## Variables d'environnement (onglet Startup)

| Variable | Valeur |
|---|---|
| `WA_HOST` | `0.0.0.0` — obligatoire, sinon le port alloué est injoignable (automatique si `SERVER_PORT` est injecté) |
| `WHATSAPP_API_KEY` | secret aléatoire : `openssl rand -hex 24` — **la même valeur** côté application |
| `WHATSAPP_CORS_ORIGINS` | `https://app.kelasi360.com` (ou l'origine réelle ; jamais `*` en production) |
| `WHATSAPP_AUTH_DIR` | `/home/container/whatsapp-auth` (dossier créé automatiquement au premier lancement) |
| `NODE_ENV` | `production` |

Le port alloué par le panneau est injecté dans `SERVER_PORT` : le code le lit automatiquement.
Si votre panneau ne l'injecte pas, ajouter `WA_PORT=<port affiché dans le panneau>`.

## Démarrage et vérification

1. Cliquer **Start**. La console doit afficher :
   `[WhatsApp Server] natsu-baileys-v10 démarré sur 0.0.0.0:<port>`
2. Tester depuis le navigateur : `http://<IP-du-node>:<port>/status`
   → `{"status":"disconnected",...,"server":"natsu-baileys-v10"}`.
   (Cette route est publique ; les autres routes exigent l'en-tête `x-api-key`.)
3. Appairer WhatsApp depuis l'écran **Connexion WhatsApp** de Kelasi 360 / EduGest.

## Brancher l'application

Côté application (secrets Cloudflare / `.env.local`) :

```bash
WHATSAPP_SERVER_URL=http://<IP-du-node>:<port>
WHATSAPP_API_KEY=<la même clé que ci-dessus>
```

⚠️ Si l'application est en **HTTPS**, un appel `http://` depuis le navigateur est bloqué (contenu mixte).
Deux solutions : (a) appels serveur-à-serveur uniquement (Next.js → WhatsApp, pas bloqué), ou
(b) placer le serveur WhatsApp derrière un reverse proxy avec TLS (Caddy/Nginx) et utiliser `https://…`.

## Points d'attention

- **Une seule instance** par dossier de session : deux processus partageant `WHATSAPP_AUTH_DIR` se déconnectent mutuellement.
- **Sauvegardes du panneau** : elles incluent `whatsapp-auth/` ; sans elles, un serveur recréé demandera un nouvel appairage.
- Le bundle a été testé localement sous Node : `/status` répond et la logique anti-logout natsu tourne.
- Pour un egg admin (si vous avez accès au panel admin) : `egg-bailys-whatsapp-node22.json` est fourni.
