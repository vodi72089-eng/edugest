import type { NextConfig } from "next";
import { VIEW_PATHS } from "./src/lib/view-paths";

// L'application est une SPA rendue par une seule page. Ces rewrites font que
// les URLs réelles (/login, /dashboard, /students…) servent l'application au
// lieu d'un 404 lors d'un rafraîchissement ou d'un lien direct. Les routes
// filesystem (API, /find-child, /verify/…) restent prioritaires : Next les
// évalue AVANT ces rewrites (afterFiles).
const SPA_REWRITES = [
  // Sous-onglets de Config. Paiements : /payment-config/transactions,
  // /payment-config/currency… (deep links + refresh)
  { source: "/payment-config/:tab*", destination: "/" },
  ...Object.values(VIEW_PATHS)
    .filter((p) => p !== "/")
    .map((p) => ({ source: p, destination: "/" })),
];

const nextConfig: NextConfig = {
  output: "standalone",
  // better-sqlite3 est un module natif : ne pas le bundler (import de BDD)
  // pdfkit charge ses métriques de polices (.afm) depuis le FS : externe aussi
  serverExternalPackages: ["better-sqlite3", "pdfkit"],
  // Le tracing nftw suit les lectures fs dynamiques (process.cwd() + chemin
  // variable) et embarquerait sinon tout le repo — dont desktop/dist* (les
  // exes + win-unpacked ≈ 1 Go, récursion qui remplit le disque et fait
  // exploser l'installeur). Ces dossiers ne sont jamais requis au runtime.
  // ⚠️ Ne JAMAIS exclure ./.next/** : le serveur standalone en a besoin
  // (chunks SSR, manifests) — build cassé sinon.
  // (Next 16 : outputFileTracingExcludes est une option de premier niveau,
  // plus sous `experimental`.)
  outputFileTracingExcludes: {
    "*": [
      "./desktop/**",
      "./mini-services/**/node_modules/**",
      "./whatsapp-auth/**",
      "./.sessions/**",
      "./upload/**",
      "./download/**",
      "./rust/target/**",
    ],
  },
  // Le serveur charge le moteur de permissions Rust depuis native/permissions
  // (addon .node et/ou WASM) via require dynamique : sans cette inclusion
  // explicite, le standalone ne les embarque pas → MODULE_NOT_FOUND.
  outputFileTracingIncludes: {
    "*": ["./native/permissions/**"],
  },
  /* config options here */
  typescript: {
    ignoreBuildErrors: false,
  },
  reactStrictMode: false,
  async rewrites() {
    return SPA_REWRITES;
  },
  // Security headers — non-breaking hardening (no CSP to avoid breaking
  // inline styles/scripts used by the app).
  //
  // ⚠️ PAS de X-Frame-Options ici : le panneau de preview du sandbox embarque
  // l'application via une iframe servie depuis un domaine dynamique
  // (preview-chat-<id>.space-z.ai) dont l'origine diffère de celle du panneau.
  // X-Frame-Options: SAMEORIGIN faisait bloquer ce frame par le navigateur
  // (« n'autorise pas la connexion »). Les domaines de preview étant générés
  // dynamiquement, aucune allowlist fixe n'est possible — on ne renvoie donc
  // pas ce header (les protections X-Content-Type-Options et Referrer-Policy
  // restent en place). Pour un déploiement de production sur un domaine
  // maîtrisé, ajouter plutôt CSP `frame-ancestors` avec la liste des origines
  // autorisées (X-Frame-Options est ignoré quand frame-ancestors est présent).
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-DNS-Prefetch-Control", value: "on" },
        ],
      },
    ];
  },
  // Turbopack est le bundler par défaut de `next build` en Next 16. Sans cette
  // clé, la présence de la config `webpack` ci-dessous fait échouer le build
  // (« This build is using Turbopack, with a `webpack` config and no
  // `turbopack` config »). Les deux configs coexistent : Turbopack ignore la
  // clé webpack, et vice-versa.
  turbopack: {},
  // ── Résolution du builtin « crypto » (webpack) ────────────────────────────
  // web-push fait `require('crypto')` (bare, sans préfixe node:) dans
  // encryption-helper.js. Turbopack (next build) le résout normalement, mais
  // le bundler webpack de `next dev --webpack` échouait à le résoudre dans le
  // bundle d'instrumentation → « Module not found: Can't resolve 'crypto' »
  // → 500 sur TOUTES les pages (constaté le 27/11/2026). On remappe le nom
  // bare vers le builtin officiel 'node:crypto' (supporté par les runtimes
  // Node ET le sous-ensemble Edge de Next). Sans effet sur Turbopack, qui
  // ignore cette clé webpack.
  webpack(config) {
    config.resolve.fallback = {
      ...config.resolve.fallback,
      crypto: "node:crypto",
    };
    return config;
  },
};

export default nextConfig;
