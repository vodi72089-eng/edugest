# Inventaire complet des occurrences de « edugest / EduGest »

> Genere le 2026-10-11 23:45 sur le commit 8c03508f.
> Fichier de travail : **ne pas committer** (comme CORRECTIONS.md).

## 1. Synthese

| Zone | Fichiers | Occurrences |
|---|---:|---:|
| 0-BRUIT (artefacts, hors perimetre) | 105 | 447 |
| 1-BACKEND (routes API + lib serveur) | 76 | 257 |
| 2-FRONTEND (pages + composants) | 50 | 201 |
| 3-PRISMA (commentaires schéma) | 3 | 9 |
| 4-DESKTOP (EXE Electron) | 7 | 87 |
| 6-OUTILS (scripts, CI, service worker) | 27 | 103 |
| 7-CFG (wrangler, vite, .env.example) | 3 | 13 |
| 8-DOCS | 9 | 42 |

## 2. Points de vigilance AVANT le renommage

| Occurrence | Ou | Risque si change a tort |
|---|---|---|
| domaine `edugest.eluymas82.workers.dev` → `kelasi360.eluymas82.workers.dev` | URLs de prod (3 occ.) | **Renommé le 2026-10-12 sur demande** (worker `kelasi360`, voir `wrangler.jsonc:3`) |
| cookie `edugest_token` (httpOnly) | `src/lib/auth.ts:228` | Deconnecte tous les sessions en cours (ancien cookie ignore) - acceptable mais a connaitre |
| localStorage `edugest_session` | `src/lib/store.ts:9` | Meme effet cote web : reconnexion apres maj |
| variables `EDUGEST_*` (59 occ.) | serveur + EXE + CI | Casserait la config deployee si les valeurs ne sont pas renommees PARTOUT (Cloudflare + .env + EXE) - a faire en dernier, ou garder |
| protocole `edugest://` (17 occ.) | EXE : deep-link, registre Windows | Un deep link deja enregistre ne fonctionnerait plus - garder ou ajouter un 2e protocole |
| `useEduGestStore` / `EduGestStore` (197 occ.) | `src/lib/store.ts` + tous les imports | Renommage mecanique et sur (tsc detecte toute cible manquee) |
| appId `cd.edugest.desktop`, nom `edugest-desktop`, artifacts `EduGest-*` | `desktop/package.json` | Change l'identite de l'installateur Windows (maj traitee comme une autre app) - a valider |
| domaines `@edugest.app` (87 occ.) | e-mails expediteurs, VAPID, comptes test | Domaine reellement utilise pour l'envoi - changer necessite de le posseder |
| worker Cloudflare `"name": "kelasi360"` (renommé le 2026-10-12) | `wrangler.jsonc:3` | **Nouvelle URL** `kelasi360.eluymas82.workers.dev` → recopier les secrets sur le nouveau worker avant de supprimer l'ancien |
| shims `edugest-node-shim` / `__edugest_value` | `vite.config.ts` | Interne au build, renommage cosmétique sur |

## 3. Detail complet (zone par zone, fichier par fichier)

Occurrence non classable = `identifiant technique (chemin/id/nom)`.
Le bruit (artefacts .mimosa, logs, ecrans upload/screens, memory-bank...) est exclu du detail : 104 fichiers / 446 occurrences.

### 1-BACKEND (routes API + lib serveur)

#### `src/app/api/auth/forgot-password/route.ts` - 2 occurrence(s)
- L63 : `const WA_API_KEY = process.env.WHATSAPP_API_KEY || (process.env.NODE_ENV !== 'production' ? 'edugest-wa-dev-key' : '')`
- L81 : `const smsResult = await sendSmsViaProvider(normalizedPhone, `EduGest : code de réinitialisation ${code}. Valable 15 minutes.`)`

#### `src/app/api/auth/google/callback/route.ts` - 3 occurrence(s)
- L44 : `const expected = request.cookies.get('edugest_oauth_state')?.value;`
- L105 : `response.cookies.set('edugest_token', token, {`
- L113 : `response.cookies.set('edugest_oauth_state', '', {`

#### `src/app/api/auth/google/route.ts` - 1 occurrence(s)
- L33 : `response.cookies.set('edugest_oauth_state', state, {`

#### `src/app/api/auth/logout/route.ts` - 2 occurrence(s)
- L17 : `response.cookies.set('edugest_token', '', {`
- L32 : `response.cookies.set('edugest_token', '', {`

#### `src/app/api/auth/route.ts` - 3 occurrence(s)
- L31 : `((globalThis as unknown as { __edugestLoginAttempts?: Map<string, { count: number; lockedUntil: number; lastLockSeconds: number; lastAttempt: number }> }).__edu…`
- L32 : `(globalThis as unknown as { __edugestLoginAttempts?: Map<string, { count: number; lockedUntil: number; lastLockSeconds: number; lastAttempt: number }> }).__edug…`
- L359 : `response.cookies.set('edugest_token', token, {`

#### `src/app/api/auth/send-otp/route.ts` - 3 occurrence(s)
- L7 : `const WA_API_KEY = process.env.WHATSAPP_API_KEY || (process.env.NODE_ENV !== 'production' ? 'edugest-wa-dev-key' : '');`
- L11 : `const message = `🔐 Code de vérification EduGest: ${code}\n\nCe code expire dans 10 minutes. Ne le partagez avec personne.`;`
- L97 : `const emailResult = await sendOtpEmail(user.email, otpResult.code, school?.name || 'EduGest');`

#### `src/app/api/auth/whatsapp/route.ts` - 3 occurrence(s)
- L7 : `const WA_API_KEY = process.env.WHATSAPP_API_KEY || (process.env.NODE_ENV !== 'production' ? 'edugest-wa-dev-key' : '');`
- L103 : `const message = `🔐 Code EduGest: ${verificationCode}\n⏱ Expire dans 10 min`;`
- L167 : `response.cookies.set('edugest_token', sessionToken, {`

#### `src/app/api/bulletins/[studentId]/whatsapp/route.ts` - 1 occurrence(s)
- L144 : ``_EduGest - ${bulletin.school.name}_`;`

#### `src/app/api/corporates/route.ts` - 3 occurrence(s)
- L121 : `const from = addresses.find(a => a.key === 'contact')?.address || 'contact@edugest.app';`
- L126 : `subject: 'Bienvenue sur EduGest — votre espace corporate',`
- L127 : `html: `<p>Bonjour ${user.name || ''},</p><p>Votre espace corporate <b>${corporate.name}</b> est prêt : ${corporate.schools.length} école(s) rattachée(s).</p><p>…`

#### `src/app/api/email-config/route.ts` - 4 occurrence(s)
- L67 : `fromName: (body.fromName || '').trim() || saved?.fromName || 'EduGest',`
- L79 : `'EduGest — Test de configuration Resend',`
- L85 : `Les emails EduGest (codes de vérification, notifications) partiront désormais via Resend.`
- L124 : `fromName: fromName || 'EduGest',`

#### `src/app/api/feature-grants/route.ts` - 2 occurrence(s)
- L102 : `subject: `EduGest — « ${featureLabel} » activé pour ${school.name}`,`
- L103 : `html: `<p>Bonjour ${a.name},</p><p>L'administrateur de la plateforme a activé <b>${featureLabel}</b> pour votre école <b>${school.name}</b>${activeUntil ? ` (ju…`

#### `src/app/api/medical/documents/[id]/pdf/route.ts` - 4 occurrence(s)
- L12 : `* + marqueur caché EDUGEST-ID:{docCode} pour l'import dans « Vérification ».`
- L113 : `// Logo EduGest via assets publics (jamais fs : compatible Workers)`
- L114 : `const edugestLogo = await fetchPublicLogo(request.url);`
- L128 : `edugestLogo ? edugestLogo.dataUrl : null`

#### `src/app/api/medical/visits/route.ts` - 1 occurrence(s)
- L201 : `parentMessage: `${student.firstName} ${student.lastName} a passé à l’infirmerie aujourd’hui. Détails dans EduGest.`,`

#### `src/app/api/parents/route.ts` - 1 occurrence(s)
- L9 : `* d'institut-gianelli, adaptée au style/data EduGest) :`

#### `src/app/api/payment-gateways/initiate-subscription/route.ts` - 3 occurrence(s)
- L9 : `// Un client (admin d'école) règle SON abonnement EduGest via une passerelle`
- L100 : `description: `Abonnement EduGest ${requestedTier} — ${school.name}`,`
- L146 : `message: `Votre demande d'abonnement ${requestedTier} (${amount}$ via ${GATEWAY_INFO[gatewayType as GatewayType].displayName}) a été transmise à l'administrateu…`

#### `src/app/api/payments/receipt/[id]/route.ts` - 16 occurrence(s)
- L115 : `/** Logo EduGest (via assets publics — compatible Node + Workers, jamais fs). */`
- L116 : `async function getEduGestLogoBase64(requestUrl: string): Promise<string | null> {`
- L122 : `// Double bordure décorative, logo école encadré d'or + logo EduGest en haut à`
- L176 : `edugestLogoBase64: string | null`
- L201 : `//  EN-TÊTE : logo école encadré d'or + logo EduGest en haut à droite`
- L245 : `// ── LOGO EDUGEST (haut droit) ──`
- L246 : `const edugestLogo = edugestLogoBase64;`
- L248 : `if (edugestLogo) {`
- L249 : `const edugestFormat = edugestLogo.startsWith('data:image/png') ? 'PNG' : 'JPEG';`
- L250 : `doc.addImage(edugestLogo, edugestFormat, W - mx - 26, y - 2, 24, 24);`
- L496 : `//  PIED DE PAGE : école + EduGest`
- L525 : `centerText(doc, `EDUGEST-RECU:${payment.id}`, H - 4, W);`
- L628 : `// Logo EduGest (assets publics — jamais fs, compatible Workers)`
- L629 : `const edugestLogoBase64 = await getEduGestLogoBase64(request.url);`
- L651 : `// Build PDF (design gianelli : logos école + EduGest, QR en bas)`
- L652 : `const pdfBuffer = buildReceiptPDF(payment, student, payment.school, schoolLogoBase64, qrCodeDataUrl, edugestLogoBase64);`

#### `src/app/api/platform/update/route.ts` - 1 occurrence(s)
- L59 : `const stash = await run('git stash push -m "auto-update-edugest"', { cwd, timeout: 30000 });`

#### `src/app/api/platform-emails/route.ts` - 3 occurrence(s)
- L9 : `//   noreply@edugest.app | support@edugest.app | contact@edugest.app`
- L109 : `subject: 'Test — emails officiels EduGest',`
- L110 : `html: `<p>Email de test envoyé depuis l'adresse officielle <b>${fromKey}@edugest.app</b>.</p><p>Si vous lisez ce message dans une vraie boîte mail, l'achemineme…`

#### `src/app/api/platform-payment-gateways/route.ts` - 1 occurrence(s)
- L8 : `// Les abonnements EduGest sont payés via CES passerelles (et non celles des`

#### `src/app/api/pricing/route.ts` - 1 occurrence(s)
- L12 : `description: 'Pour découvrir EduGest',`

#### `src/app/api/reports/pdf/route.ts` - 6 occurrence(s)
- L8 : `import { getEduGestLogoBuffer, fetchSchoolLogoBuffer } from '@/lib/pdf-brand';`
- L10 : `// ─── Rapport PDF au design EduGest (détaillé, nominatif) ────────────────────`
- L13 : `// Renvoie un PDF A4 (bandeau vert/or EduGest) contenant TOUT le détail de la`
- L69 : `const [schoolLogo, eduGestLogo] = await Promise.all([`
- L71 : `Promise.resolve(getEduGestLogoBuffer()),`
- L85 : `const pdf = await buildReportPdf(data, sealLabel, { schoolLogo, eduGestLogo, qrDataUrl });`

#### `src/app/api/reports/scheduler-run/route.ts` - 1 occurrence(s)
- L12 : `const SCHEDULER_KEY = process.env.REPORT_SCHEDULER_KEY || 'edugest-scheduler-key';`

#### `src/app/api/reports/send/route.ts` - 1 occurrence(s)
- L335 : ``_Généré par EduGest le ${fmtDate(isoDate(generatedAt))} à ${generatedAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}_`;`

#### `src/app/api/school/import-db/route.ts` - 7 occurrence(s)
- L43 : `const tmp = path.join(os.tmpdir(), `edugest-import-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.db`);`
- L68 : `fail(400, "Ce fichier ne contient ni compte ni école EduGest importable");`
- L156 : `* EduGest : élèves, classes, matières, notes, professeurs, frais scolaires).`
- L162 : `*  - file            : le fichier .db / .sqlite (base EduGest)`
- L179 : `return NextResponse.json({ error: "Import réservé à l'application de bureau EduGest (locale)." }, { status: 403 });`
- L290 : `tmpPath = path.join(os.tmpdir(), `edugest-import-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.db`);`
- L327 : `return NextResponse.json({ error: 'Ce fichier n\'est pas une base de données EduGest (tables élèves/classes absentes)' }, { status: 400 });`

#### `src/app/api/school/pull-platform/route.ts` - 5 occurrence(s)
- L26 : `const PLATFORM_BASE = (process.env.PLATFORM_BASE_URL || 'https://kelasi360.eluymas82.workers.dev').replace(/\/+$/, '');`
- L39 : `return NextResponse.json({ error: 'Réservé à l\'application desktop EduGest.' }, { status: 403 });`
- L43 : `return NextResponse.json({ error: 'Réservé à l\'application de bureau EduGest (locale).' }, { status: 403 });`
- L94 : `const tokenMatch = /edugest_token=([^;]+)/.exec(setCookie);`
- L107 : `headers: { cookie: `edugest_token=${token}` },`

#### `src/app/api/school-photos/search/route.ts` - 2 occurrence(s)
- L41 : `headers: { 'User-Agent': 'EduGest/1.0 (school-management)' },`
- L60 : `headers: { 'User-Agent': 'EduGest/1.0 (school-management)' },`

#### `src/app/api/seed/route.ts` - 1 occurrence(s)
- L325 : `email: 'admin@edugest.app',`

#### `src/app/api/sms-config/route.ts` - 1 occurrence(s)
- L96 : `const result = await sendSmsViaProvider(testPhone, 'EduGest : test de configuration SMS réussi. La vérification par SMS est active.', cfg);`

#### `src/app/api/sommation/route.ts` - 18 occurrence(s)
- L79 : `/** Logo EduGest (via assets publics — compatible Node + Workers, jamais fs). */`
- L80 : `async function getEduGestLogoBase64(requestUrl: string): Promise<string | null> {`
- L88 : `// logo EduGest en haut à droite, filets or, libellés de section en or,`
- L89 : `// lignes pointillées, QR code de vérification et pied de page EduGest.`
- L129 : `edugestLogoBase64: string | null,`
- L157 : `//  EN-TÊTE : logo école encadré d'or + logo EduGest en haut à droite`
- L200 : `// ── LOGO EDUGEST (haut droit) ──`
- L201 : `const edugestLogo = edugestLogoBase64`
- L203 : `if (edugestLogo) {`
- L204 : `const edugestFormat = edugestLogo.startsWith('data:image/png') ? 'PNG' : 'JPEG'`
- L205 : `doc.addImage(edugestLogo, edugestFormat, W - mx - 26, y - 2, 24, 24)`
- L210 : `doc.text('EduGest', W - mx - 4, y + 8, { align: 'right' })`
- L477 : `//  PIED DE PAGE : école + EduGest`
- L493 : `centerText(doc, 'Genere par EduGest - La plateforme de gestion scolaire', footerY + 9, W)`
- L506 : `centerText(doc, `EDUGEST-SOMMATION:${refNo}`, H - 4, W)`
- L615 : `// Logo EduGest (assets publics — jamais fs, compatible Workers)`
- L616 : `const edugestLogoBase64 = await getEduGestLogoBase64(request.url);`
- L627 : `edugestLogoBase64,`

#### `src/app/api/subscription/payment-methods/route.ts` - 1 occurrence(s)
- L7 : `// Moyens de paiement acceptés par la PLATEFORME pour les abonnements EduGest.`

#### `src/app/api/support/agent/route.ts` - 6 occurrence(s)
- L8 : `// Chatbot produit EduGest branché sur le LLM (backend uniquement). Il répond`
- L13 : `const SYSTEM_PROMPT = `Tu es « Agent EduGest », l'assistant IA du support client d'EduGest, la plateforme de gestion scolaire n°1 en République Démocratique du …`
- L16 : `- Répondre aux questions des clients (admins d'écoles, comptes corporates multi-écoles, parents) sur l'utilisation d'EduGest.`
- L19 : `- Si la question sort du périmètre produit (politique, hors-sujet), recentrer poliment sur EduGest.`
- L22 : `CE QUE TU DOIS CONNAÎTRE D'EDUGEST :`
- L28 : `6. Emails officiels EduGest : noreply@edugest.app (notifications), support@edugest.app (support client), contact@edugest.app (commercial/partenariats).`

#### `src/app/api/support/tickets/[id]/route.ts` - 1 occurrence(s)
- L111 : `html: `<p>Bonjour ${ticket.createdBy.name},</p><p>Le support a répondu à votre ticket <b>${ticket.ref}</b> :</p><blockquote>${text.slice(0, 500)}</blockquote><p…`

#### `src/app/api/support/tickets/route.ts` - 3 occurrence(s)
- L10 : `// Le support EduGest accomplit les tâches AVEC les clients (corporates et`
- L196 : `// Accusé de réception depuis « nos emails » (support@edugest.app)`
- L206 : `html: `<p>Bonjour ${user.name},</p><p>Votre demande <b>${ticket.ref}</b> a bien été enregistrée : « ${subject} ».</p><p>Notre support client la traite dans les …`

#### `src/app/api/sync/activate/route.ts` - 2 occurrence(s)
- L24 : `return NextResponse.json({ error: 'Réservé à l\'application desktop EduGest.' }, { status: 403 });`
- L28 : `return NextResponse.json({ error: 'Réservé à l\'application de bureau EduGest (locale).' }, { status: 403 });`

#### `src/app/api/sync/pulse/route.ts` - 1 occurrence(s)
- L27 : `const iso = (globalThis as { __edugestIso?: string }).__edugestIso || '?';`

#### `src/app/api/version/exe/route.ts` - 3 occurrence(s)
- L21 : `const REPO = 'vodi72089-eng/edugest';`
- L40 : `setup: `${base}/EduGest-Setup-${version}.exe`,`
- L41 : `portable: `${base}/EduGest-Portable-${version}.exe`,`

#### `src/app/api/whatsapp/usage/route.ts` - 1 occurrence(s)
- L8 : `// limit = -1 (illimité côté EduGest — le client n'est limité que par ses tokens Meta).`

#### `src/app/api/whatsapp-api/route.ts` - 2 occurrence(s)
- L11 : `// SON API → plus de limite mensuelle EduGest (limité par ses tokens Meta).`
- L154 : `// DELETE /api/whatsapp-api?schoolId=... — désactiver la config (retour à l'agent EduGest)`

#### `src/app/api/whatsapp-config/custom/route.ts` - 1 occurrence(s)
- L204 : `? 'Propre API WhatsApp activée avec succès. Aucune limite de messages sur EduGest.'`

#### `src/app/api/whatsapp-status/route.ts` - 1 occurrence(s)
- L5 : `const WA_API_KEY = process.env.WHATSAPP_API_KEY || (process.env.NODE_ENV !== 'production' ? 'edugest-wa-dev-key' : '');`

#### `src/instrumentation.ts` - 3 occurrence(s)
- L49 : `(globalThis as { __edugestIso?: string }).__edugestIso = crypto`
- L58 : ``[${(globalThis as { __edugestIso?: string }).__edugestIso}] promesse rejetee non geree:`,`
- L85 : ``[instrumentation] isolat ${(globalThis as { __edugestIso?: string }).__edugestIso} prêt — ` +`

#### `src/lib/audit.ts` - 3 occurrence(s)
- L12 : `//      signature HMAC-SHA256 (en-tête X-EduGest-Signature) pour vérification`
- L64 : `source: 'edugest',`
- L84 : `...(signature ? { 'X-EduGest-Signature': `sha256=${signature}` } : {}),`

#### `src/lib/auth.ts` - 5 occurrence(s)
- L19 : `// EDUGEST_SESSION_DAYS (ex: 30) pour rester connectée, MAJ incluses.`
- L24 : `(Number.parseInt(process.env.EDUGEST_SESSION_DAYS || '', 10) || 1) * 24 * 60 * 60 * 1000;`
- L228 : `const cookieToken = request.cookies?.get('edugest_token')?.value;`
- L577 : `// Support EduGest : l'admin d'école peut ouvrir des tickets et discuter`
- L588 : `// ── Support client EduGest : accomplit les tâches avec les corporates`

#### `src/lib/bulletin.ts` - 2 occurrence(s)
- L467 : `centerText(doc, `EDUGEST-DOC:${verifyUrl}`, H - 4, W);`
- L472 : `doc.text(`EDUGEST-ID:${docCode}`, mx, H - 3);`

#### `src/lib/db.ts` - 1 occurrence(s)
- L44 : `// %APPDATA%/EduGest/edugest.db).`

#### `src/lib/desktop-files.ts` - 3 occurrence(s)
- L4 : `//   principal dans `Documents/EduGest/<Catégorie>/` (ex. « Reçus de`
- L29 : `return (window as unknown as { __edugest?: { files?: FilesBridge } }).__edugest?.files || null;`
- L102 : `const where = saved.folder ? `« ${saved.folder} »` : 'le dossier EduGest';`

#### `src/lib/detect-device.ts` - 4 occurrence(s)
- L78 : `// Application de bureau EduGest (Electron) : marque affichée au lieu du moteur.`
- L82 : `browser = 'EduGest Desktop'`
- L155 : `// Ordinateur de bureau EduGest : la marque du PC est injectée dans le`
- L156 : `// user-agent par l'application Electron (« EduGestPC/… (Marque: Dell Inc.;`

#### `src/lib/doc-codes.ts` - 1 occurrence(s)
- L4 : `* Générateur de codes uniques pour les documents officiels EduGest.`

#### `src/lib/email.ts` - 1 occurrence(s)
- L60 : `fromOverride?: string, // adresse expéditeur spécifique (ex: support@edugest.app) — sinon la config Resend`

#### `src/lib/gateway-api-info.ts` - 3 occurrence(s)
- L7 : `*  1. quelle URL EduGest appelle réellement (base API, prod + sandbox —`
- L17 : `/** URL de base de l'API de production (celle qu'EduGest appelle en live) */`
- L25 : `/** Étapes concrètes pour obtenir les identifiants à saisir dans EduGest */`

#### `src/lib/notification-routing.ts` - 2 occurrence(s)
- L2 : `* Routage centralisé des notifications EduGest.`
- L38 : `// Équipe support EduGest : elle ne traite que la file de tickets.`

#### `src/lib/notification-service.ts` - 3 occurrence(s)
- L25 : `* (`__edugest.notifications`) ; le Web Push ouvre la bonne URL via sw.js.`
- L142 : `<h1 style="margin:0;color:#0a0f0d;font-size:20px;font-weight:800;">🎓 EduGest</h1>`
- L148 : `Connectez-vous à EduGest pour consulter le détail.`

#### `src/lib/notification-sound.ts` - 5 occurrence(s)
- L2 : `* NotificationSoundService — son de notification EduGest (Web + Electron).`
- L28 : `const ENABLE_KEY = 'edugest_notif_sound';`
- L29 : `const VOLUME_KEY = 'edugest_notif_volume';`
- L30 : `const TYPE_KEY = 'edugest_notif_soundtype';`
- L198 : `//    officiel EduGest. Les types DOUX / ALERTE doivent sonner`

#### `src/lib/passing-notify.ts` - 2 occurrence(s)
- L48 : `const brand = params.schoolName || 'EduGest';`
- L65 : `Notification automatique — EduGest, la plateforme de gestion scolaire`

#### `src/lib/payment-gateway.ts` - 9 occurrence(s)
- L8 : `* Paiements d'abonnement EduGest : passerelles configurées au niveau`
- L17 : `/** École sentinelle : passerelles de paiement de la PLATEFORME (abonnements EduGest) */`
- L182 : `*                       (ex: PLATFORM_SCHOOL_ID pour les abonnements EduGest)`
- L650 : `serviceCode: config.merchantId || 'EDUGEST',`
- L737 : `// côté EduGest à ce jour.`
- L818 : `email: request.customerEmail || 'client@edugest.app',`
- L819 : `name: request.customerName || 'Client EduGest',`
- L823 : `title: 'EduGest',`
- L897 : `name: request.customerName || 'Client EduGest',`

#### `src/lib/pdf-brand.ts` - 3 occurrence(s)
- L4 : `export function getEduGestLogoBuffer(): Buffer | null {`
- L7 : `path.join(process.cwd(), 'public', 'edugest-logo-pdf.jpg'),`
- L8 : `path.join(process.cwd(), 'public', 'edugest-logo.png'),`

#### `src/lib/pdf-logo.ts` - 2 occurrence(s)
- L31 : `*   ['edugest-logo-pdf.jpg', 'edugest-logo.png'].`
- L35 : `filenames: string[] = ['edugest-logo-pdf.jpg', 'edugest-logo.png']`

#### `src/lib/pdf-medical.ts` - 6 occurrence(s)
- L234 : `edugestLogoBase64: string | null = null`
- L297 : `// ── LOGO EDUGEST (haut droit) ── passé par la route via fetch des`
- L300 : `const edugestLogo = edugestLogoBase64;`
- L301 : `if (edugestLogo) {`
- L302 : `doc.addImage(edugestLogo, edugestLogo.startsWith('data:image/png') ? 'PNG' : 'JPEG', W - mx - 26, y - 2, 24, 24);`
- L593 : `doc.text(`EDUGEST-ID:${docData.docCode}`, mx, H - 4);`

#### `src/lib/platform-email.ts` - 7 occurrence(s)
- L8 : `//   • noreply@edugest.app  → notifications transactionnelles (OTP, welcome…)`
- L9 : `//   • support@edugest.app  → support client (réponses tickets, accompagne-`
- L11 : `//   • contact@edugest.app  → commercial / partenariats / passage d'école`
- L22 : `address: string;  // noreply@edugest.app`
- L30 : `{ key: 'noreply', address: 'noreply@edugest.app', label: 'Notifications', description: 'Codes de vérification, alertes, emails automatiques (pas de réponse huma…`
- L31 : `{ key: 'support', address: 'support@edugest.app', label: 'Support client', description: 'Réponses aux tickets et accompagnement des corporates.' },`
- L32 : `{ key: 'contact', address: 'contact@edugest.app', label: 'Commercial', description: 'Partenariats, démos, passage d\u2019école, contrats corporates.' },`

#### `src/lib/push.ts` - 2 occurrence(s)
- L6 : `* Sends real browser push notifications (visible even when EduGest is closed),`
- L19 : `process.env.VAPID_SUBJECT || 'mailto:contact@edugest.app',`

#### `src/lib/realtime.ts` - 4 occurrence(s)
- L3 : `import { authFetch, useEduGestStore } from '@/lib/store';`
- L9 : `// l'événement `edugest:db-changed` est diffusé et les vues qui y sont`
- L13 : `export const DB_CHANGE_EVENT = 'edugest:db-changed';`
- L25 : `if (!useEduGestStore.getState().userData) return;`

#### `src/lib/report-data.ts` - 1 occurrence(s)
- L516 : `lines.push(`_Généré par EduGest le ${d(isoDate(gen))} à ${gen.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}_`);`

#### `src/lib/report-pdf.ts` - 3 occurrence(s)
- L78 : `eduGestLogo?: Buffer | null;`
- L220 : `if (assets.eduGestLogo && assets.eduGestLogo.length) {`
- L222 : `doc.image(assets.eduGestLogo, PAGE_W - MARGIN - 24 * MM - 8, headerTop - 6, {`

#### `src/lib/report-scheduler.ts` - 9 occurrence(s)
- L10 : `import { getEduGestLogoBuffer, fetchSchoolLogoBuffer } from '@/lib/pdf-brand';`
- L20 : `// est échu, génère le rapport (texte WhatsApp + PDF au design EduGest) et`
- L82 : ``\n\n🤖 _Envoi automatique EduGest — tous les ${days} jour${days > 1 ? 's' : ''} à ` +`
- L99 : `// PDF joint (design EduGest)`
- L104 : `const [schoolLogo, eduGestLogo] = await Promise.all([`
- L106 : `Promise.resolve(getEduGestLogoBuffer()),`
- L119 : `const buf = await buildReportPdf(data, sealLabel, { schoolLogo, eduGestLogo, qrDataUrl });`
- L138 : `caption: `📋 ${periodTitleOf(days)} — ${data.school.name} (PDF EduGest)`,`
- L256 : `const SCHEDULER_GLOBAL_KEY = '__edugestReportSchedulerStarted';`

#### `src/lib/request-pin.ts` - 1 occurrence(s)
- L33 : `if ((globalThis as { __edugestIso?: string }).__edugestIso) {`

#### `src/lib/reset-tokens.ts` - 1 occurrence(s)
- L16 : `// L'ancien repli « edugest-reset-code-v1 » était une clé publique (commitée) :`

#### `src/lib/sqlite-schema-upgrade.ts` - 2 occurrence(s)
- L111 : `// EDUGEST_TEMPLATE_DB ; en dev on le construit depuis process.cwd()`
- L116 : `const templatePath = process.env.EDUGEST_TEMPLATE_DB || `${process.cwd()}/db/desktop-template.db`;`

#### `src/lib/store.ts` - 13 occurrence(s)
- L9 : `const STORAGE_KEY = 'edugest_session';`
- L117 : `const subTab = view === 'payment-config' ? useEduGestStore.getState().paymentConfigTab : null;`
- L123 : `window.history.pushState({ edugestView: view }, '', target);`
- L125 : `window.history.replaceState({ edugestView: view }, '', target);`
- L129 : `window.dispatchEvent(new CustomEvent('edugest:url'));`
- L135 : `useEduGestStore.setState({ currentView: resolved });`
- L224 : `interface EduGestStore {`
- L298 : `const s = useEduGestStore.getState();`
- L307 : `const store = useEduGestStore.getState();`
- L367 : `const store = useEduGestStore.getState();`
- L399 : `if (useEduGestStore.getState().userRole) {`
- L413 : `const store = useEduGestStore.getState();`
- L434 : `export const useEduGestStore = create<EduGestStore>((set, get) => ({`

#### `src/lib/subscription-requests.ts` - 3 occurrence(s)
- L119 : `html: `<p>${body}</p><p style="color:#64748b;font-size:12px">EduGest — gestion scolaire</p>`,`
- L135 : `? `EduGest : ${firstName}, votre formule ${label} pour ${schoolName} est ACTIVÉE. Merci !``
- L136 : `: `EduGest : ${firstName}, votre demande de formule ${label} pour ${schoolName} a été refusée. Votre école reste en ${subscriptionTierLabel(subRequest.currentTi…`

#### `src/lib/sync-auto.ts` - 4 occurrence(s)
- L24 : `export const SYNC_CONFIG_KEY = 'edugest_sync_auto';`
- L25 : `export const SYNC_LAST_KEY = 'edugest_sync_last';`
- L26 : `export const SYNC_HISTORY_KEY = 'edugest_sync_history';`
- L28 : `export const DEFAULT_PLATFORM_URL = 'https://kelasi360.eluymas82.workers.dev';`

#### `src/lib/sync-token.ts` - 1 occurrence(s)
- L16 : `const PURPOSE = 'edugest-sync-v1';`

#### `src/lib/url-search.ts` - 2 occurrence(s)
- L26 : `window.history.replaceState({ edugestQuery: q }, '', target);`
- L29 : `window.dispatchEvent(new CustomEvent('edugest:url'));`

#### `src/lib/whatsapp/client.ts` - 1 occurrence(s)
- L41 : `browser: ['EduGest', 'Safari', '3.0'],`

#### `src/lib/whatsapp-agent.ts` - 15 occurrence(s)
- L7 : `const WA_API_KEY = process.env.WHATSAPP_API_KEY || 'edugest-wa-dev-key';`
- L211 : `* si elle est configurée et active — sinon passe par l'agent partagé EduGest (Baileys).`
- L215 : `// 1) API WhatsApp personnelle de l'école → messages illimités côté EduGest`
- L226 : `// 2) Agent partagé EduGest (Baileys) — SOUMIS AU QUOTA MENSUEL DU FORFAIT.`
- L265 : `// 1) API WhatsApp personnelle de l'école → documents illimités côté EduGest`
- L283 : `// 2) Agent partagé EduGest (Baileys) — soumis au quota mensuel du forfait.`
- L351 : `// Si l'école a configuré sa propre API WhatsApp (ex: Meta Cloud API) → illimité côté EduGest`
- L425 : ``_EduGest - ${schoolName}_`;`
- L467 : ``_EduGest - ${schoolName}_`;`
- L511 : ``_EduGest - ${schoolName}_`;`
- L549 : ``_EduGest - ${schoolName}_`;`
- L596 : ``_EduGest - ${schoolName}_`;`
- L748 : ``_EduGest - ${schoolName}_`;`
- L878 : ``_Notification automatique sécurisée transmise par EduGest._`;`
- L909 : ``_EduGest — Notification automatique_`;`

#### `src/lib/whatsapp-api.ts` - 1 occurrence(s)
- L7 : `//   → plus de limite mensuelle EduGest`

#### `src/lib/whatsapp-usage.ts` - 7 occurrence(s)
- L6 : `// Chaque message envoyé via l'agent WhatsApp EduGest (Baileys) est journalisé`
- L15 : `/** Messages envoyés ce mois-ci via l'agent EduGest */`
- L25 : `/** true si l'école envoie via sa propre API WhatsApp (illimité côté EduGest) */`
- L38 : `/** Nombre de messages envoyés ce mois via l'agent EduGest pour une école */`
- L49 : `* mois, restant, pourcentage — et mode d'envoi actif (agent EduGest ou API perso).`
- L74 : `// API personnelle active → pas de limite EduGest`
- L95 : `* Vérifie que l'école peut encore envoyer un message via l'agent EduGest.`

### 2-FRONTEND (pages + composants)

#### `src/app/find-child/page.tsx` - 1 occurrence(s)
- L201 : `<img src="/edugest-logo-mark.png" alt="Logo Kelasi 360" className="w-10 h-10 object-contain" />`

#### `src/app/globals.css` - 4 occurrence(s)
- L45 : `/* EduGest custom colors */`
- L62 : `/* EduGest design tokens */`
- L160 : `/* EduGest custom utility classes */`
- L755 : `/* Adapted from Uiverse.io by anand_4957 — EduGest color scheme */`

#### `src/app/layout.tsx` - 1 occurrence(s)
- L51 : `icon: "/edugest-logo-mark.png",`

#### `src/app/page.tsx` - 86 occurrence(s)
- L4 : `import { useEduGestStore, ViewType, UserRole, UserData, authFetch, restoreSession,`
- L240 : `const { setCurrentView } = useEduGestStore()`
- L280 : `const { setCurrentView } = useEduGestStore()`
- L309 : `<li><Link001 href="mailto:support@edugest.app" className="hover:text-[oklch(72%_0.15_65)] transition-colors">support@edugest.app</Link001></li><li>+243 81 234 5…`
- L493 : `const { setCurrentView, setSelectedSchoolId } = useEduGestStore()`
- L519 : `if (typeof window !== 'undefined' && !useEduGestStore.getState().userData) {`
- L1058 : `const { setCurrentView, selectedSchoolId } = useEduGestStore()`
- L1270 : `const { setCurrentView, userRole } = useEduGestStore()`
- L1512 : `const { setCurrentView, login } = useEduGestStore()`
- L2126 : `const { setCurrentView, login } = useEduGestStore()`
- L2162 : `const [setupExeUrl, setSetupExeUrl] = useState('https://github.com/vodi72089-eng/edugest/releases/download/v1.4.12/__KEEP_TECH_4__')`
- L2182 : `sessionStorage.removeItem('edugest:pending-import-db')`
- L2183 : `const em = sessionStorage.getItem('edugest:pending-import-email') || ''`
- L2184 : `sessionStorage.removeItem('edugest:pending-import-email')`
- L2185 : `sessionStorage.removeItem('edugest:pending-import-uid')`
- L2191 : `window.addEventListener('edugest:open-import-db', openStandaloneImport)`
- L2193 : `if (sessionStorage.getItem('edugest:pending-import-db') === '1') {`
- L2197 : `return () => window.removeEventListener('edugest:open-import-db', openStandaloneImport)`
- L2319 : `sessionStorage.setItem('edugest_show_import_db', '1')`
- L2641 : `sessionStorage.setItem('edugest_show_import_db', '1')`
- L2880 : `const { userRole, userData, currentView, setCurrentView, logout, sidebarOpen, setSidebarOpen, setDisciplineTab, activeSchoolId, setActiveSchoolId } = useEduGest…`
- L3370 : `const { currentView, sidebarOpen, setSidebarOpen, setCurrentView, userData, userRole, setHighlightedId, activeSchoolName } = useEduGestStore()`
- L3373 : `// (boutons Retour/Avant) + événement 'edugest:url' émis par syncUrl()/`
- L3380 : `window.addEventListener('edugest:url', update)`
- L3381 : `return () => { window.removeEventListener('popstate', update); window.removeEventListener('edugest:url', update) }`
- L3477 : `const bridge = (window as any).__edugest?.notifications;`
- L3494 : `const bridge = (window as any).__edugest?.notifications;`
- L3663 : `setTimeout(() => window.dispatchEvent(new CustomEvent('edugest:open-ticket', { detail: { id: notif.relatedId } })), 60)`
- L4015 : `// moment (Paramètres) via l'événement global 'edugest:open-import-db'.`
- L4047 : `try { return (useEduGestStore.getState().userData as { email?: unknown } | null)?.email } catch { return null }`
- L4229 : `const [exeUrl, setExeUrl] = useState<string | null>('https://github.com/vodi72089-eng/edugest/releases/download/v1.4.12/__KEEP_TECH_5__')`
- L4238 : `const url = exeUrl || 'https://github.com/vodi72089-eng/edugest/releases/download/v1.4.12/__KEEP_TECH_6__'`
- L4251 : `// Ouvre l'application déjà installée via le protocole edugest:// (enregistré`
- L4264 : `let link = 'edugest://import-db'`
- L4266 : `const ud = (useEduGestStore.getState().userData as { email?: unknown; id?: unknown } | null)`
- L4520 : `if (sessionStorage.getItem('edugest_show_import_db') === '1') {`
- L4521 : `sessionStorage.removeItem('edugest_show_import_db')`
- L4533 : `if (sessionStorage.getItem('edugest_show_import_db') === '1') {`
- L4534 : `sessionStorage.removeItem('edugest_show_import_db')`
- L4541 : `// ouvrent le modal adapté via l'événement global 'edugest:open-import-db'`
- L4557 : `em = sessionStorage.getItem('edugest:pending-import-email') || ''`
- L4558 : `uid = sessionStorage.getItem('edugest:pending-import-uid') || ''`
- L4561 : `const cur = (useEduGestStore.getState().userData as { email?: unknown; id?: unknown } | null)`
- L4566 : `try { useEduGestStore.getState().logout() } catch {}`
- L4573 : `sessionStorage.removeItem('edugest:pending-import-db')`
- L4574 : `sessionStorage.removeItem('edugest:pending-import-email')`
- L4575 : `sessionStorage.removeItem('edugest:pending-import-uid')`
- L4581 : `window.addEventListener('edugest:open-import-db', openImportDb)`
- L4584 : `if (sessionStorage.getItem('edugest:pending-import-db') === '1') {`
- L4587 : `return () => window.removeEventListener('edugest:open-import-db', openImportDb)`
- L4627 : `const { userRole } = useEduGestStore()`
- L5087 : `const { currentView, userRole, userData, setCurrentView } = useEduGestStore()`
- L5138 : `const { userRole } = useEduGestStore()`
- L5208 : `const { userRole } = useEduGestStore()`
- L5222 : `const { userData, userRole, highlightedId } = useEduGestStore()`
- L5606 : `const { userData, setCurrentView } = useEduGestStore()`
- L5928 : `const { userData, setCurrentView, userRole, paymentConfigTab, setPaymentConfigTab } = useEduGestStore()`
- L6829 : `const { userData, userRole } = useEduGestStore()`
- L6935 : `const idMatch = text.match(/EDUGEST-ID:([a-z0-9-]+)/i)`
- L7101 : `// Desktop : rangé dans Documents/EduGest/Documents médicaux ; web : téléchargé.`
- L7269 : `// Desktop : rangé dans Documents/EduGest/Reçus de paiement ; web : téléchargé.`
- L7343 : `// Try to read embedded EDUGEST-ID from PDF`
- L7349 : `const idMatch = text.match(/EDUGEST-ID:([a-z0-9-]+)/i)`
- L7517 : `// Desktop : rangé dans Documents/EduGest/Documents médicaux ; web : téléchargé.`
- L7715 : `const { userData, userRole, highlightedId } = useEduGestStore()`
- L8140 : `const { userData, userRole, highlightedId } = useEduGestStore()`
- L8589 : `const { userData, userRole } = useEduGestStore()`
- L8739 : `Votre forfait le permet — l&apos;activation vous parviendra avec une notification et un email de contact@edugest.app.`
- L9047 : `const { userData, userRole, highlightedId, pendingStudentFocus, setPendingStudentFocus } = useEduGestStore()`
- L9078 : `const hid = useEduGestStore.getState().highlightedId`
- L9169 : `// Desktop : rangé dans Documents/EduGest/Bulletins ; web : téléchargé.`
- L9334 : `const { userData, userRole, highlightedId } = useEduGestStore()`
- L9747 : `const { userData } = useEduGestStore()`
- L9952 : `const { userData, setCurrentView } = useEduGestStore()`
- L10334 : `const { currentView, userRole, logout, setCurrentView, userData, setUserData } = useEduGestStore()`
- L10348 : `// Deep link edugest:// reçu par l'app desktop (protocole enregistré par`
- L10353 : `// (pas de bridge __edugest.deepLink).`
- L10355 : `const bridge = (window as any).__edugest?.deepLink`
- L10361 : `sessionStorage.setItem('edugest:pending-import-db', '1')`
- L10363 : `if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) sessionStorage.setItem('edugest:pending-import-email', em)`
- L10364 : `else sessionStorage.removeItem('edugest:pending-import-email')`
- L10366 : `if (/^[a-z0-9_-]{5,64}$/i.test(id)) sessionStorage.setItem('edugest:pending-import-uid', id)`
- L10367 : `else sessionStorage.removeItem('edugest:pending-import-uid')`
- L10369 : `window.dispatchEvent(new Event('edugest:open-import-db'))`
- L10392 : `const signalReady = () => { try { (window as any).__edugest?.ready?.() } catch {} }`
- L10434 : `const current = useEduGestStore.getState().userData`

#### `src/app/subscription-required/page.tsx` - 2 occurrence(s)
- L4 : `import { useEduGestStore } from '@/lib/store';`
- L14 : `const { userData, setCurrentView } = useEduGestStore();`

#### `src/app/verify/document/[code]/page.tsx` - 1 occurrence(s)
- L74 : `<img src="/edugest-logo-mark.png" alt="Logo Kelasi 360" className="w-10 h-10 object-contain" />`

#### `src/components/BrandLogo.tsx` - 4 occurrence(s)
- L7 : `*  - 'full' → emblème haute définition (/edugest-logo-new.png, 1200x849) —`
- L8 : `*    l'ancien /edugest-logo.png (1000x884, avec le lettrage « EDUC GEST »)`
- L10 : `*  - 'mark' → symbole seul, couronne + livre (/edugest-logo-mark.png, 512²),`
- L27 : `const src = variant === 'mark' ? '/edugest-logo-mark.png' : '/edugest-logo-new.png'`

#### `src/components/CurrentDeviceInfo.tsx` - 2 occurrence(s)
- L13 : `*    `window.__edugest.systemInfo()` fournit marque, hostname, IP locale/publique.`
- L122 : `const bridge = (window as any).__edugest`

#### `src/components/dashboards/CashierDashboard.tsx` - 2 occurrence(s)
- L4 : `import { useEduGestStore, authFetch } from '@/lib/store'`
- L13 : `const { userData, setCurrentView } = useEduGestStore()`

#### `src/components/dashboards/DisciplineDashboard.tsx` - 2 occurrence(s)
- L4 : `import { useEduGestStore, authFetch } from '@/lib/store'`
- L11 : `const { userData, userRole, setCurrentView, setDisciplineTab } = useEduGestStore()`

#### `src/components/dashboards/FreemiumAdminDashboard.tsx` - 2 occurrence(s)
- L3 : `import { useEduGestStore } from '@/lib/store';`
- L13 : `const { userData } = useEduGestStore();`

#### `src/components/dashboards/HeadTeacherDashboard.tsx` - 2 occurrence(s)
- L4 : `import { useEduGestStore, authFetch } from '@/lib/store'`
- L10 : `const { userData, setCurrentView } = useEduGestStore()`

#### `src/components/dashboards/ParentDashboard.tsx` - 2 occurrence(s)
- L4 : `import { useEduGestStore, authFetch, ViewType } from '@/lib/store'`
- L17 : `const { userData, setCurrentView, setSelectedStudentId, setPendingStudentFocus } = useEduGestStore()`

#### `src/components/dashboards/SchoolAdminDashboard.tsx` - 2 occurrence(s)
- L5 : `import { useEduGestStore } from '@/lib/store';`
- L16 : `const { userData, setCurrentView } = useEduGestStore();`

#### `src/components/dashboards/SecretaryDashboard.tsx` - 2 occurrence(s)
- L4 : `import { useEduGestStore, authFetch, ViewType } from '@/lib/store'`
- L13 : `const { setCurrentView, userData } = useEduGestStore()`

#### `src/components/dashboards/SuperAdminDashboard.tsx` - 3 occurrence(s)
- L4 : `import { useEduGestStore, authFetch, ViewType } from '@/lib/store'`
- L39 : `const { userData, setCurrentView, userRole } = useEduGestStore()`
- L132 : `<button key={a.label} onClick={() => useEduGestStore.getState().setCurrentView(a.view)} className="flex flex-col items-center gap-2 p-4 rounded-2xl border borde…`

#### `src/components/dashboards/TeacherDashboard.tsx` - 2 occurrence(s)
- L4 : `import { useEduGestStore, authFetch } from '@/lib/store'`
- L25 : `const { userData, setCurrentView } = useEduGestStore()`

#### `src/components/landing/LandingPage.tsx` - 2 occurrence(s)
- L4 : `import { useEduGestStore } from '@/lib/store'`
- L19 : `const { setCurrentView } = useEduGestStore()`

#### `src/components/landing/sections/Footer.tsx` - 1 occurrence(s)
- L122 : `src="/edugest-logo-new.png"`

#### `src/components/landing/sections/Nav.tsx` - 1 occurrence(s)
- L24 : `src="/edugest-logo-new.png"`

#### `src/components/ReceiptPreview.tsx` - 1 occurrence(s)
- L166 : `// Desktop : rangé dans Documents/EduGest/Reçus de paiement ; web : téléchargé.`

#### `src/components/SchoolMap.tsx` - 1 occurrence(s)
- L68 : `{ headers: { 'User-Agent': 'EduGest/1.0' } }`

#### `src/components/SecurityProtection.tsx` - 1 occurrence(s)
- L4 : `* EduGest — Protection frontend contre les accès faciles aux outils de développement.`

#### `src/components/UpdateBanner.tsx` - 1 occurrence(s)
- L16 : `return w.__edugest?.updates || null`

#### `src/components/views/AttendanceView.tsx` - 3 occurrence(s)
- L17 : `import { useEduGestStore, authFetch, getActiveSchoolId } from '@/lib/store'`
- L42 : `const { userRole } = useEduGestStore()`
- L223 : `// Desktop : rangé dans Documents/EduGest/Présences ; web : téléchargé.`

#### `src/components/views/DettesView.tsx` - 3 occurrence(s)
- L7 : `import { authFetch, useEduGestStore } from '@/lib/store'`
- L69 : `const { setPendingPaymentStudent } = useEduGestStore()`
- L366 : `// Desktop : rangé dans Documents/EduGest/Sommations ; web : téléchargé.`

#### `src/components/views/DisciplineView.tsx` - 5 occurrence(s)
- L4 : `import { useEduGestStore, authFetch, getActiveSchoolId } from '@/lib/store'`
- L21 : `const { userRole, userData, highlightedId, pendingStudentFocus, setPendingStudentFocus } = useEduGestStore()`
- L48 : `if (useEduGestStore.getState().highlightedId) {`
- L54 : `const { disciplineTab } = useEduGestStore()`
- L255 : `const hid = useEduGestStore.getState().highlightedId`

#### `src/components/views/DispensesView.tsx` - 2 occurrence(s)
- L21 : `import { authFetch, useEduGestStore } from '@/lib/store'`
- L93 : `const schoolId = useEduGestStore((s) => s.userData?.schoolId ?? '')`

#### `src/components/views/DocumentationView.tsx` - 5 occurrence(s)
- L79 : `'Les comptes corporate sont ouverts par notre équipe : écrivez à contact@edugest.app pour rattacher vos écoles.',`
- L82 : `{ kind: 'note', tone: 'gold', text: 'Vous gérez plusieurs écoles sous une même entité ? Contactez contact@edugest.app pour ouvrir un compte corporate.' },`
- L167 : `'noreply@edugest.app — notifications automatiques (reçus, invitations, réinitialisations). Ne pas répondre.',`
- L168 : `'support@edugest.app — support client : vos tickets et demandes d’aide.',`
- L169 : `'contact@edugest.app — commercial et partenariats (comptes corporate, démonstrations).',`

#### `src/components/views/EventsView.tsx` - 3 occurrence(s)
- L12 : `// Design EduGest : or/oklch, cartes arrondies, badges ambre/or/vert — pas de bleu.`
- L15 : `import { useEduGestStore, authFetch, getActiveSchoolId } from '@/lib/store'`
- L106 : `const { userRole } = useEduGestStore()`

#### `src/components/views/FinanceSituationView.tsx` - 2 occurrence(s)
- L4 : `import { useEduGestStore, authFetch, getActiveSchoolId } from '@/lib/store'`
- L77 : `const { userData } = useEduGestStore()`

#### `src/components/views/GradesView.tsx` - 4 occurrence(s)
- L4 : `import { useEduGestStore, authFetch, getActiveSchoolId } from '@/lib/store'`
- L21 : `const { userRole, userData, highlightedId, pendingStudentFocus, setPendingStudentFocus } = useEduGestStore()`
- L179 : `if (useEduGestStore.getState().highlightedId) {`
- L185 : `const hid = useEduGestStore.getState().highlightedId`

#### `src/components/views/HelpView.tsx` - 2 occurrence(s)
- L4 : `import { useEduGestStore, authFetch } from '@/lib/store'`
- L17 : `const { userData } = useEduGestStore()`

#### `src/components/views/MedicalRecordsView.tsx` - 4 occurrence(s)
- L4 : `import { useEduGestStore, authFetch, getActiveSchoolId } from '@/lib/store';`
- L43 : `const { userData, userRole } = useEduGestStore();`
- L131 : `// Desktop : rangé dans Documents/EduGest/Documents médicaux ; web : téléchargé.`
- L314 : `onClick={() => useEduGestStore.getState().setCurrentView('my-subscription' as any)}`

#### `src/components/views/MedicalView.tsx` - 2 occurrence(s)
- L4 : `import { useEduGestStore, getActiveSchoolId } from '@/lib/store';`
- L44 : `const { userData, userRole, setCurrentView } = useEduGestStore();`

#### `src/components/views/OnlinePaymentView.tsx` - 3 occurrence(s)
- L4 : `import { useEduGestStore, authFetch, getActiveSchoolId } from '@/lib/store'`
- L17 : `const { userData, pendingStudentFocus, setPendingStudentFocus } = useEduGestStore()`
- L362 : `// Desktop : rangé dans Documents/EduGest/Reçus de paiement ; web : téléchargé.`

#### `src/components/views/ParentQrView.tsx` - 3 occurrence(s)
- L4 : `import { useEduGestStore, authFetch } from '@/lib/store'`
- L35 : `const { userData, userRole } = useEduGestStore()`
- L39 : `const activeSchoolId = useEduGestStore((s) => s.activeSchoolId)`

#### `src/components/views/ParentsView.tsx` - 2 occurrence(s)
- L22 : `import { authFetch, useEduGestStore, getActiveSchoolId } from '@/lib/store'`
- L133 : `const userData = useEduGestStore((s) => s.userData)`

#### `src/components/views/PaymentsView.tsx` - 3 occurrence(s)
- L4 : `import { useEduGestStore, authFetch, getActiveSchoolId } from '@/lib/store'`
- L43 : `const { userData, userRole, highlightedId, pendingPaymentStudent, setPendingPaymentStudent } = useEduGestStore()`
- L350 : `// Desktop : rangé dans Documents/EduGest/Reçus de paiement ; web : téléchargé.`

#### `src/components/views/PersonalizationView.tsx` - 3 occurrence(s)
- L4 : `import { useEduGestStore, authFetch, getActiveSchoolId } from '@/lib/store'`
- L111 : `const { userData } = useEduGestStore()`
- L189 : `const { setUserData } = useEduGestStore()`

#### `src/components/views/PersonnelView.tsx` - 2 occurrence(s)
- L4 : `import { useEduGestStore, authFetch } from '@/lib/store'`
- L19 : `const { userData } = useEduGestStore()`

#### `src/components/views/ProfileView.tsx` - 2 occurrence(s)
- L4 : `import { useEduGestStore, authFetch } from '@/lib/store'`
- L60 : `const { userData, setUserData, userRole, setCurrentView } = useEduGestStore()`

#### `src/components/views/ReportsView.tsx` - 4 occurrence(s)
- L15 : `import { useEduGestStore, authFetch, getActiveSchoolId } from '@/lib/store'`
- L165 : `const { userRole, userData, setActiveSchoolId } = useEduGestStore()`
- L472 : `// Desktop : rangé dans Documents/EduGest/Rapports ; web : téléchargé.`
- L473 : `const saved = await savePdfBlob(blob, `rapport-edugest-${report?.period.to || new Date().toISOString().slice(0, 10)}.pdf`)`

#### `src/components/views/SettingsView.tsx` - 4 occurrence(s)
- L4 : `import { useEduGestStore, authFetch, getActiveSchoolId, isDesktopApp } from '@/lib/store'`
- L294 : `const { userRole, userData, setCurrentView } = useEduGestStore()`
- L325 : `const { userData, userRole, setCurrentView } = useEduGestStore()`
- L802 : `onClick={() => window.dispatchEvent(new CustomEvent('edugest:open-import-db'))}`

#### `src/components/views/StudentCardModal.tsx` - 1 occurrence(s)
- L305 : `{student.matricule ? `EDUGEST-ID:${student.matricule}` : ''}`

#### `src/components/views/StudentsView.tsx` - 2 occurrence(s)
- L4 : `import { useEduGestStore, authFetch, getActiveSchoolId } from '@/lib/store'`
- L70 : `const { userData, highlightedId } = useEduGestStore()`

#### `src/components/views/SupportView.tsx` - 4 occurrence(s)
- L4 : `import { useEduGestStore, authFetch } from '@/lib/store'`
- L290 : `const { userRole, userData } = useEduGestStore()`
- L328 : `window.addEventListener('edugest:open-ticket', openTicket)`
- L332 : `window.removeEventListener('edugest:open-ticket', openTicket)`

#### `src/components/views/TeacherConductView.tsx` - 1 occurrence(s)
- L4 : `import { useEduGestStore as useLookSchool360Store, authFetch, getActiveSchoolId } from '@/lib/store'`

#### `src/components/views/WhatsappUsageCard.tsx` - 2 occurrence(s)
- L6 : `import { useEduGestStore, authFetch } from '@/lib/store'`
- L26 : `const { userData } = useEduGestStore()`

#### `src/hooks/useFeatureAccess.ts` - 2 occurrence(s)
- L1 : `import { useEduGestStore } from '@/lib/store';`
- L14 : `const { userData, userRole } = useEduGestStore();`

### 3-PRISMA (commentaires schéma)

#### `prisma/schema.postgres.tmp.prisma` - 3 occurrence(s)
- L763 : `// numéro/SON token Meta → plus de limite mensuelle EduGest (limité uniquement`
- L781 : `// channel = 'agent' (agent WhatsApp EduGest, compté dans le quota)`
- L1166 : `// en texte WhatsApp + PDF au design EduGest, vers les numéros destinataires.`

#### `prisma/schema.prisma` - 3 occurrence(s)
- L764 : `// numéro/SON token Meta → plus de limite mensuelle EduGest (limité uniquement`
- L782 : `// channel = 'agent' (agent WhatsApp EduGest, compté dans le quota)`
- L1195 : `// en texte WhatsApp + PDF au design EduGest, vers les numéros destinataires.`

#### `prisma/schema.sqlite.prisma` - 3 occurrence(s)
- L748 : `// numéro/SON token Meta → plus de limite mensuelle EduGest (limité uniquement`
- L765 : `// channel = 'agent' (agent WhatsApp EduGest, compté dans le quota)`
- L1170 : `// en texte WhatsApp + PDF au design EduGest, vers les numéros destinataires.`

### 4-DESKTOP (EXE Electron)

#### `desktop/deep-link.js` - 5 occurrence(s)
- L2 : `* EduGest Desktop — parsing des deep links « edugest:// ».`
- L6 : `* Format accepté : edugest://import-db[?email=admin@ecole.cd&uid=cuid]`
- L27 : `if (!/^edugest:\/\//i.test(s)) continue;`
- L34 : `if (String(url.protocol || '').toLowerCase() !== 'edugest:') continue;`
- L35 : `// edugest://import-db?email=x&uid=y → host = 'import-db'`

#### `desktop/installer.nsh` - 4 occurrence(s)
- L1 : `; EduGest — personnalisation de l'assistant d'installation.`
- L5 : `; « Installation de EduGest ». Grammaire correcte : « d'EduGest ».`
- L8 : `Caption "Installation d'EduGest"`
- L9 : `UninstallCaption "Désinstallation d'EduGest"`

#### `desktop/main.js` - 44 occurrence(s)
- L6 : `*     le dossier de données de l'utilisateur (%APPDATA%/EduGest/edugest.db).`
- L9 : `*  3. Un SPLASH (vrai logo officiel EduGest) s'affiche INSTANTANÉMENT et`
- L13 : `*  4. AUCUNE barre de menu système (EduGest / Affichage / Édition supprimés).`
- L32 : `// ── SÉCURITÉ : clé de l'agent WhatsApp. Avant : 'edugest-wa-dev-key' en dur`
- L45 : `console.warn('[edugest-desktop] electron-updater indisponible :', e.message);`
- L57 : `// ─── Instance unique + protocole « edugest:// » (deep link) ──────────────────`
- L59 : `// l'application installée via edugest://import-db. Une deuxième instance`
- L72 : `if (link) mainWindow.webContents.send('edugest:deep-link', link);`
- L76 : `// Enregistre edugest:// dans le registre Windows (et équivalents macOS/Linux)`
- L78 : `app.setAsDefaultProtocolClient('edugest');`
- L80 : `// Parsing des deep links « edugest://import-db[?email=…] » (module pur testé) :`
- L90 : `ipcMain.handle('edugest:deep-link:consume', () => {`
- L107 : `/** Vrai logo officiel EduGest (complet « EDUC GEST », fond transparent) */`
- L116 : `? path.join(USER_DATA, 'edugest.db')`
- L131 : `const line = `[edugest-desktop] ${new Date().toISOString()} ${args.join(' ')}`;`
- L387 : `log('[edugest-desktop] Infos système :', JSON.stringify(SYSTEM_INFO));`
- L391 : `ipcMain.handle('edugest:system-info', () => SYSTEM_INFO || {});`
- L419 : `// Barre de menu système SUPPRIMÉE (EduGest / Affichage / Édition)`
- L434 : `if (tags) mainWindow.webContents.setUserAgent(`${uaBase} EduGestPC/${app.getVersion()} (${tags})`);`
- L461 : `// confiés au navigateur système. Tout le reste (file://, edugest:// non`
- L488 : `// Les données (%APPDATA%/EduGest/edugest.db) ne sont JAMAIS touchées.`
- L508 : `mainWindow.webContents.send('edugest-update', data);`
- L549 : `const expected = path.join(app.getPath('downloads'), `EduGest-Portable-${pendingPortableAsset.version}.exe`);`
- L590 : `// 3) au clic : restaure/focus la fenêtre puis lui envoie 'edugest:navigate'`
- L595 : `ipcMain.on('edugest:notify', (_e, payload) => {`
- L597 : `if (!Notification.isSupported()) { _e.reply('edugest:notify:result', false); return; }`
- L611 : `mainWindow.webContents.send('edugest:navigate', {`
- L622 : `_e.reply('edugest:notify:result', true);`
- L625 : `try { _e.reply('edugest:notify:result', false); } catch {}`
- L630 : `// ─── Sauvegarde des PDF générés → Documents/EduGest/<Catégorie>/ ───────────`
- L636 : `ipcMain.handle('edugest:save-pdf', async (_e, payload) => {`
- L641 : `const base = path.join(app.getPath('documents'), 'EduGest');`
- L650 : `ipcMain.handle('edugest:show-in-folder', (_e, p) => {`
- L724 : `const dest = path.join(app.getPath('downloads'), `EduGest-Portable-${asset.version}.exe`);`
- L856 : `const RELEASE_LATEST_BASE = 'https://github.com/vodi72089-eng/edugest/releases/latest/download';`
- L900 : `const sha512 = extractSha512ForFile(body, `EduGest-Portable-${latest}.exe`);`
- L902 : `log('latest.yml sans sha512 pour', `EduGest-Portable-${latest}.exe`, '— MAJ refusée (intégrité invérifiable).');`
- L909 : `pendingPortableAsset = { url: `${RELEASE_LATEST_BASE}/EduGest-Portable-${latest}.exe`, version: latest, sha512, file: null, verified: false };`
- L1059 : `// Sessions serveur persistantes : dans userData (%APPDATA%/EduGest), JAMAIS`
- L1091 : `EDUGEST_TEMPLATE_DB: TEMPLATE_DB,`
- L1097 : `EDUGEST_SESSIONS_DIR: SESSIONS_DIR,`
- L1098 : `EDUGEST_SESSION_DAYS: '30',`
- L1102 : `VAPID_SUBJECT: 'mailto:contact@edugest.app',`
- L1128 : `// Lancement venu d'un deep link edugest:// (app fermée) : mémorisé AVANT`

#### `desktop/package.json` - 6 occurrence(s)
- L2 : `"name": "edugest-desktop",`
- L18 : `"appId": "cd.edugest.desktop",`
- L73 : `"edugest"`
- L85 : `"artifactName": "EduGest-Setup-${version}.exe",`
- L93 : `"artifactName": "EduGest-Portable-${version}.exe"`
- L99 : `"repo": "edugest"`

#### `desktop/package-lock.json` - 2 occurrence(s)
- L2 : `"name": "edugest-desktop",`
- L8 : `"name": "edugest-desktop",`

#### `desktop/pdf-store.js` - 5 occurrence(s)
- L2 : `* EduGest Desktop — rangement des PDF générés par l'application.`
- L7 : `* Chaque PDF est rangé dans `<Documents>/EduGest/<Catégorie>/` selon son nom`
- L14 : `const EDUGEST_DOCS_DIR = 'EduGest';`
- L70 : `*   documentsDir = dossier « EduGest » parent (ex. `<Documents>/EduGest`).`
- L90 : `EDUGEST_DOCS_DIR,`

#### `desktop/preload.js` - 21 occurrence(s)
- L2 : `* EduGest Desktop — preload (pont sécurisé renderer → main).`
- L5 : `* - `window.__edugest.ready()` : l'interface prévient quand elle est peinte`
- L7 : `* - `window.__edugest.updates` : bannière de mise à jour in-app —`
- L10 : `* - `window.__edugest.notifications` : notifications natives Windows —`
- L14 : `* - `window.__edugest.files` : sauvegarde des PDF générés —`
- L16 : `*   Documents/EduGest/<Catégorie>/ et retourne son chemin,`
- L22 : `contextBridge.exposeInMainWorld('__edugest', {`
- L31 : `ipcRenderer.on('edugest-update', listener);`
- L32 : `return () => ipcRenderer.removeListener('edugest-update', listener);`
- L48 : `ipcRenderer.once('edugest:notify:result', (_e, ok) => resolve(!!ok));`
- L49 : `ipcRenderer.send('edugest:notify', payload || {});`
- L59 : `ipcRenderer.on('edugest:navigate', listener);`
- L60 : `return () => ipcRenderer.removeListener('edugest:navigate', listener);`
- L65 : `* - `savePdf({ filename, data })` : base64 → Documents/EduGest/<Catégorie>/`
- L74 : `return ipcRenderer.invoke('edugest:save-pdf', payload || {}).catch(() => ({ ok: false }));`
- L78 : `try { ipcRenderer.invoke('edugest:show-in-folder', p).catch(() => {}); } catch {}`
- L84 : `return ipcRenderer.invoke('edugest:system-info').catch(() => ({}));`
- L88 : `* Deep link « edugest:// » reçu du site web (ex. edugest://import-db) :`
- L96 : `return ipcRenderer.invoke('edugest:deep-link:consume').catch(() => null);`
- L101 : `ipcRenderer.on('edugest:deep-link', listener);`
- L102 : `return () => ipcRenderer.removeListener('edugest:deep-link', listener);`

### 6-OUTILS (scripts, CI, service worker)

#### `.github/workflows/build-desktop.yml` - 5 occurrence(s)
- L112 : `- **`EduGest-Setup-${{ steps.version.outputs.version }}.exe`** — installateur Windows (recommandé, démarrage rapide)`
- L113 : `- **`EduGest-Portable-${{ steps.version.outputs.version }}.exe`** — version portable (décompression à chaque lancement, plus lente)`
- L120 : `- ✅ Application **100 % hors ligne** — base de données SQLite locale connectée (`%APPDATA%\EduGest\edugest.db`)`
- L134 : `- La désinstallation ne supprime **pas** les données (`%APPDATA%\EduGest\`).`
- L153 : `name: EduGest-Windows`

#### `docker-compose.prod.yml` - 7 occurrence(s)
- L7 : `edugest:`
- L15 : `- edugest-sessions:/app/.sessions`
- L16 : `- edugest-upload:/app/upload`
- L27 : `EDUGEST_SESSIONS_DIR: ${EDUGEST_SESSIONS_DIR:-/app/.sessions}`
- L28 : `EDUGEST_SESSION_DAYS: ${EDUGEST_SESSION_DAYS:-}`
- L71 : `edugest-sessions:`
- L72 : `edugest-upload:`

#### `docker-compose.yml` - 3 occurrence(s)
- L2 : `edugest:`
- L15 : `- WHATSAPP_API_KEY=${WHATSAPP_API_KEY:-edugest-wa-dev-key}`
- L24 : `- WHATSAPP_API_KEY=${WHATSAPP_API_KEY:-edugest-wa-dev-key}`

#### `edugest-keepalive.sh` - 3 occurrence(s)
- L2 : `# Keep-alive du serveur de dev EduGest (port 3000)`
- L29 : `# Démarrer le serveur de dev edugest (le package.json à la racine est celui d'edugest)`
- L36 : `echo "[$(date '+%F %T')] EduGest dev server démarré (PID $PID)" >> "$LOG"`

#### `mini-services/report-scheduler/index.ts` - 3 occurrence(s)
- L1 : `// ─── Mini-service : planificateur agentique des rapports EduGest ────────────`
- L14 : `const SCHEDULER_KEY = process.env.REPORT_SCHEDULER_KEY || 'edugest-scheduler-key';`
- L99 : `JSON.stringify({ ok: true, service: 'edugest-report-scheduler', firedRecently: fired.size }),`

#### `mini-services/report-scheduler/package.json` - 2 occurrence(s)
- L2 : `"name": "edugest-report-scheduler",`
- L5 : `"description": "Mini-service planificateur : balaie les ReportSchedule échus et déclenche l'envoi des rapports via l'app EduGest (port 3000).",`

#### `mini-services/whatsapp-server/.env.example` - 2 occurrence(s)
- L1 : `# ── Serveur WhatsApp EduGest (mini-service Baileys) ──────────────────────────`
- L6 : `WHATSAPP_API_KEY=edugest-wa-dev-key`

#### `mini-services/whatsapp-server/index.ts` - 2 occurrence(s)
- L2 : `* EduGest WhatsApp Server — natsu-baileys-v10 edition`
- L44 : `: 'edugest-wa-dev-key');`

#### `mini-services/whatsapp-server/package.json` - 1 occurrence(s)
- L4 : `"description": "EduGest WhatsApp server — natsu-baileys-v10 (pairing code + anti-logout)",`

#### `public/receipt-demo.html` - 3 occurrence(s)
- L6 : `<title>EduGest — Reçu de Paiement</title>`
- L343 : `<p class="page-title">Aperçu du Reçu — EduGest</p>`
- L435 : `<div class="footer-brand">Généré par <strong>EduGest</strong> — La plateforme de gestion scolaire</div>`

#### `public/sw.js` - 9 occurrence(s)
- L1 : `/* EduGest Service Worker — Web Push notifications`
- L8 : `- E : son in-app EduGest (notification-sound.ts, côté page — PAS ici :`
- L11 : `EduGest ne prétend pas le remplacer — l'app joue SON son in-app quand`
- L28 : `title: 'EduGest',`
- L33 : `const title = data.title || 'EduGest';`
- L41 : `icon: data.icon || '/edugest-logo-mark.png',`
- L42 : `badge: data.badge || '/edugest-logo-mark.png',`
- L43 : `tag: data.tag || 'edugest-notification',`
- L58 : `// 1) Une fenêtre EduGest est déjà ouverte → FOCUS + NAVIGATION vers`

#### `scripts/build-wa-service.mjs` - 1 occurrence(s)
- L2 : `* EduGest — bundle le mini-service WhatsApp (Baileys) en un seul fichier JS`

#### `scripts/copy-standalone-assets.mjs` - 1 occurrence(s)
- L2 : `* EduGest — copie les assets statiques dans le build standalone.`

#### `scripts/hexstrike-pentest.py` - 6 occurrence(s)
- L4 : `HexStrike AI — Campagne de pentest offensive contre EduGest`
- L6 : `Cible : http://localhost:3000 (EduGest — Next.js 16 / Prisma SQLite)`
- L199 : `("admin@edugest.app", "SUPER_ADMIN_GLOBAL"),`
- L227 : `decoy = "bruteforce-probe@edugest.app"`
- L374 : `"admin@edugest.app' --",`
- L525 : `print("║   HEXSTRIKE AI — PENTEST OFFENSIF EDUGEST — v6.0            ║")`

#### `scripts/hexstrike-verify.py` - 1 occurrence(s)
- L55 : `# ── Sonde 4 : le serveur EduGest tient toujours debout ──`

#### `scripts/make-installer-icon.ps1` - 1 occurrence(s)
- L17 : `[string]$Source = (Join-Path $PSScriptRoot '..\public\edugest-logo-new.png'),`

#### `scripts/make-official-logo.cjs` - 10 occurrence(s)
- L2 : `* Génère tous les assets du logo officiel EduGest à partir de l'image fournie`
- L6 : `*  - public/edugest-logo.png       : logo complet (emblème + « EDUC GEST »)`
- L7 : `*  - public/edugest-logo-mark.png  : emblème seul (favicon, badges)`
- L8 : `*  - public/edugest-logo-pdf.jpg   : version JPG sur fond blanc (reçus PDF)`
- L141 : `// public/edugest-logo.png — logo complet`
- L143 : `fs.writeFileSync('public/edugest-logo.png', await sharp(full).png({ compressionLevel: 9 }).toBuffer());`
- L145 : `// public/edugest-logo-mark.png — emblème seul, carré`
- L146 : `fs.writeFileSync('public/edugest-logo-mark.png',`
- L151 : `// public/edugest-logo-pdf.jpg — reçu PDF : fond blanc`
- L152 : `fs.writeFileSync('public/edugest-logo-pdf.jpg',`

#### `scripts/security-tests/run-security-tests.mjs` - 12 occurrence(s)
- L3 : `* EduGest — Suite de tests sécurité API (RBAC, isolation multi-écoles, IDOR,`
- L22 : `sag: 'admin@edugest.app',`
- L23 : `aAdmin: `sec-admin-a-${TS}@edugest-test.app`,`
- L24 : `aSec: `sec-secretary-a-${TS}@edugest-test.app`,`
- L25 : `aTeach: `sec-teacher-a-${TS}@edugest-test.app`,`
- L26 : `aParent: `sec-parent-a-${TS}@edugest-test.app`,`
- L27 : `bAdmin: `sec-admin-b-${TS}@edugest-test.app`,`
- L46 : `// en-tête Cookie. L'API lit d'abord edugest_token, puis Bearer en repli.`
- L66 : `.filter(c => c.startsWith('edugest_token='))`
- L75 : `console.log(`\n🔐 EduGest — Tests sécurité API sur ${BASE}\n`);`
- L104 : `schoolA = await createSchool(`École Test A ${TS}`, `TA${TS.slice(-3)}`, `testa-${TS}@edugest-test.app`, 'STANDARD', EMAILS.aAdmin);`
- L105 : `schoolB = await createSchool(`École Test B ${TS}`, `TB${TS.slice(-3)}`, `testb-${TS}@edugest-test.app`, 'STANDARD', EMAILS.bAdmin);`

#### `scripts/security-tests/seed-sag.mjs` - 2 occurrence(s)
- L2 : `* EduGest — Seed déterministe du SUPER_ADMIN_GLOBAL pour les tests CI.`
- L29 : `const EMAIL = 'admin@edugest.app';`

#### `scripts/seed-corporate.ts` - 9 occurrence(s)
- L3 : `*   • Corporate « Groupe Scolaire Lumière SARL » + compte corporate@edugest.app / corporate123`
- L5 : `*   • Support EduGest : support@edugest.app / support123`
- L15 : `let support = await db.user.findUnique({ where: { email: 'support@edugest.app' } });`
- L19 : `name: 'Équipe Support EduGest',`
- L20 : `email: 'support@edugest.app',`
- L28 : `console.log('✅ Support agent créé : support@edugest.app / support123');`
- L34 : `const corporate = await db.user.findUnique({ where: { email: 'corporate@edugest.app' } });`
- L52 : `email: 'corporate@edugest.app',`
- L64 : `console.log(`✅ Corporate créé : corporate@edugest.app / corporate123 — ${schools.length} école(s) rattachée(s) : ${schools.map(s => s.name).join(', ')}`);`

#### `scripts/seed-tier-accounts.js` - 1 occurrence(s)
- L2 : `* Crée les comptes de test pour chaque forfait d'abonnement EduGest.`

#### `scripts/sync-sqlite-schema.mjs` - 1 occurrence(s)
- L2 : `* EduGest — synchronisation du schéma SQLite miroir (app desktop).`

#### `scripts/test-otp-fix.sh` - 1 occurrence(s)
- L31 : `echo "$CODE" > /tmp/edugest_code`

#### `scripts/ui-smoke.mjs` - 3 occurrence(s)
- L21 : `const EMAIL = process.env.SMOKE_EMAIL || 'admin@edugest.app';`
- L25 : `['/dashboard', 'Administration EduGest'],`
- L50 : `console.log(`cookie de session : ${cookies.some((c) => c.name === 'edugest_token') ? 'présent ✔' : 'ABSENT ✖'}`);`

#### `scripts/verify-fixes.mjs` - 12 occurrence(s)
- L2 : `* EduGest — Vérification fonctionnelle des correctifs (scénarios métier).`
- L53 : `const cookie = (r.setCookies || []).filter(c => c.startsWith('edugest_token=')).map(c => c.split(';')[0]).join('; ');`
- L71 : `console.log(`\n🧪 EduGest — Vérification des correctifs sur ${BASE}\n`);`
- L74 : `const SAG = await login('admin@edugest.app');`
- L87 : `const schoolA = await createSchool(`Vérif A ${TS}`, `VA${TS.slice(-3)}`, `va-${TS}@edugest-test.app`, 'STANDARD', `adminA-${TS}@edugest-test.app`);`
- L88 : `const schoolC = await createSchool(`Vérif C ${TS}`, `VC${TS.slice(-3)}`, `vc-${TS}@edugest-test.app`, 'ESSENTIEL', `adminC-${TS}@edugest-test.app`);`
- L89 : `const [adminA, adminC] = [await login(`adminA-${TS}@edugest-test.app`), await login(`adminC-${TS}@edugest-test.app`)];`
- L114 : `const cashierA = await createUserAs(adminA, { name: 'Caissier Vérif', email: `cash-${TS}@edugest-test.app`, role: 'CASHIER', schoolId: schoolA.id });`
- L115 : `const cashierTok = cashierA.status === 201 ? await login(`cash-${TS}@edugest-test.app`) : null;`
- L271 : `const du = await createUserAs(adminA, { name: 'Discipline Vérif', email: `disc-${TS}@edugest-test.app`, role: 'DISCIPLINE_MATERNELLE', schoolId: schoolA.id });`
- L272 : `const discTok = du.status === 201 ? await login(`disc-${TS}@edugest-test.app`) : null;`
- L290 : `for (const u of [`adminA-${TS}@edugest-test.app`, `adminC-${TS}@edugest-test.app`, `cash-${TS}@edugest-test.app`, `disc-${TS}@edugest-test.app`]) {`

#### `start-all.bat` - 1 occurrence(s)
- L4 : `echo   ║        EduGest - Demarrage           ║`

#### `start-all.js` - 1 occurrence(s)
- L11 : `console.log('  ║        EduGest - Demarrage           ║');`

### 7-CFG (wrangler, vite, .env.example)

#### `.env.example` - 3 occurrence(s)
- L1 : `# ── EduGest — configuration d'environnement (EXEMPLE) ────────────────────────`
- L18 : `WHATSAPP_API_KEY=edugest-wa-dev-key`
- L30 : `VAPID_SUBJECT=mailto:contact@edugest.app`

#### `vite.config.ts` - 5 occurrence(s)
- L51 : `const SHIM_PREFIX = "\0edugest-node-shim:";`
- L79 : `const IMPL_PREFIX = "\0edugest-node-impl:";`
- L100 : `name: "edugest:node-builtins-esm",`
- L149 : ``export { value as __edugest_value };`,`
- L163 : ``  ? (m.__edugest_value ?? m.default)`,`

#### `wrangler.jsonc` - 5 occurrence(s)
- L3 : `"name": "kelasi360",`
- L26 : `// créer avec `wrangler hyperdrive create edugest-neon --connection-string ...``
- L30 : `// ⚠️ RETIRÉ temporairement : le bucket `edugest-sessions` n'existe pas sur`
- L33 : `// À remettre après : `wrangler r2 bucket create edugest-sessions``
- L34 : `// puis ré-ajouter { "binding": "SESSIONS", "bucket_name": "edugest-sessions" }.`

### 8-DOCS

#### `CORRECTIONS.md` - 2 occurrence(s)
- L1 : `# Corrections appliquées — EduGest`
- L24 : `| BUG-7 login WhatsApp | [`auth/whatsapp/route.ts`](src/app/api/auth/whatsapp/route.ts) : pose le cookie httpOnly `edugest_token` (comme `/api/auth`) et **ne re…`

#### `DESKTOP.md` - 14 occurrence(s)
- L1 : `# EduGest Desktop — Application de bureau`
- L3 : `EduGest est disponible en **application de bureau** (Windows .exe) avec sa`
- L10 : `(`edugest.db`) est créée dans le dossier de données de l'utilisateur`
- L11 : `(`%APPDATA%\EduGest\` sur Windows). Toute l'application utilise cette base.`
- L16 : `EduGest (`.db`) — élèves, classes, matières, notes, professeurs et frais`
- L23 : `navy/or), logos de l'école **et** d'EduGest, et **QR code unique** par`
- L30 : ``Documents\EduGest\<Catégorie>\` — **l'explorateur s'ouvre tout seul**`
- L54 : `1. Ouvrez la page **Releases** du dépôt : https://github.com/vodi72089-eng/edugest/releases`
- L56 : `- **`EduGest-Setup-1.2.0.exe`** — installateur (recommandé)`
- L57 : `- **`EduGest-Portable-1.2.0.exe`** — version portable sans installation`
- L58 : `3. Lancez l'exe : EduGest démarre avec sa base locale intégrée.`
- L72 : `3. Téléchargez l'artefact **EduGest-Windows** (contient `EduGest Setup.exe``
- L73 : `et `EduGest-Portable.exe`).`
- L88 : `npm run dist                # → desktop/dist/EduGest-Setup-1.2.0.exe + EduGest-Portable-1.2.0.exe`

#### `docs/DESKTOP-APP.md` - 3 occurrence(s)
- L9 : `| **Web** (`kelasi360.eluymas82.workers.dev`) | **Neon** (cloud, PostgreSQL) | Navigateur, tout le monde |`
- L21 : `https://github.com/vodi72089-eng/edugest/releases/download/v1.4.12/Kelasi 360-Setup-1.4.12.exe`
- L42 : `│  ├─ Base SQLite locale : %APPDATA%/Kelasi 360/edugest.db       │`

#### `docs/MIGRATION-WORKERS-BLOCAGES.md` - 1 occurrence(s)
- L73 : `- `src/lib/pdf-brand.ts` : lit `public/edugest-logo*.jpg|png` via `fs` → **remplacer par un`

#### `docs/PRODUCTION.md` - 8 occurrence(s)
- L63 : `edugest/`
- L196 : `→ Génération d'une session serveur (UUID aléatoire, fichier .sessions/, 24 h web — 30 j desktop via EDUGEST_SESSION_DAYS)`
- L197 : `→ Réponse JSON { token } + cookie HTTP-only (edugest_token)`
- L202 : `→ OU Cookie: edugest_token=<token> (web)`
- L235 : `- **Desktop** : le serveur Next standalone embarqué exécute exactement le même code (aucun RBAC dupliqué) ; sessions dans `%APPDATA%/Kelasi 360/.sessions` (EDUG…`
- L463 : `git clone https://github.com/vodi72089-eng/edugest.git`
- L464 : `cd edugest`
- L604 : `| `admin@edugest.app` | `admin123` | SUPER_ADMIN_GLOBAL |`

#### `EDUGEST_DOCUMENTATION.md` - 4 occurrence(s)
- L74 : `edugest/`
- L548 : `2. **Code d'appairage** : Code personnalisé `EDUGEST1``
- L754 : `docker build -t edugest .`
- L801 : `| Super Admin Global | admin@edugest.app | admin123 |`

#### `RAPPORT-BUGS.md` - 2 occurrence(s)
- L1 : `# Rapport de bugs — EduGest`
- L428 : `- **Clé de planificateur par défaut** `'edugest-scheduler-key'` et comparaison non constante ([`api/reports/scheduler-run/route.ts:12,17`](src/app/api/reports/s…`

#### `RAPPORT-SECURITE-CORRECTIONS.md` - 4 occurrence(s)
- L1 : `# RAPPORT — Audit de sécurité & corrections EduGest`
- L3 : `**Dépôt analysé** : https://github.com/vodi72089-eng/edugest (clone local, copié dans le projet)`
- L4 : `**Outils** : Semgrep 1.177.0 (règles `p/owasp-top-ten`, `p/javascript`, `p/typescript`, `p/security-audit`, `p/secrets`, `p/nextjs`) + audit manuel des promesse…`
- L103 : `- Connexion `admin@edugest.app/admin123` → dashboard Super Admin complet (23 vues)`

#### `README.md` - 4 occurrence(s)
- L16 : `git clone https://github.com/vodi72089-eng/edugest.git`
- L17 : `cd edugest`
- L53 : `> **Données de démonstration** (écoles, utilisateurs, notes…) : lancez l'app puis appelez `GET http://localhost:3000/api/seed` (dev uniquement — bloqué en produ…`
- L200 : `edugest/`
