# LLM Council — Transcript — Wallet à deux niveaux

**Date** : 2026-12-20 · **Question** : « Le système de wallet peut-il marcher : l'admin principal définit son portefeuille, les admins d'écoles y paient leur abonnement, et chaque école définit son propre wallet pour que les parents paient les frais ? Est-ce une bonne initiative ? Le conseil a-t-il une autre idée ? »

## Question cadrée

Kelasi 360 (ex-EduGest), SaaS multi-tenant de gestion scolaire pour écoles francophones d'Afrique (RDC, zones XOF...). Stack : Next.js/Prisma/Cloudflare Worker, agent WhatsApp Baileys déployé sur Pterodactyl. Abonnements plateforme 100–1000 $/mois ; migration de paiement en cours vers un agrégateur unique de type Moneroo (checkout hébergé + webhooks signés). Conseil précédent (19/12) : note 6,5/10, potentiel 8–8,5 ; priorité = preuve de fiabilité (restore testé, e2e du parcours payant, réconciliation), pas plus de fonctionnalités. État réel livré : moteur de permissions Rust, audit, import CSV, verrouillage des notes, rapprochement Mobile Money, relances d'impayés, e2e 20/20.

Proposition : un wallet à deux niveaux — (1) l'administrateur principal de la plateforme définit son propre portefeuille ; les administrateurs d'écoles y paient leurs abonnements ; (2) chaque admin d'école définit son propre portefeuille d'école ; les parents y paient/déposent de l'argent pour les frais scolaires.

Enjeu : l'argent stocké et la ségrégation multi-tenant sont critiques ; un mauvais design peut casser la confiance, la conformité et la trésorerie.

---

## Conseillers (5)

### Le Contrarien
Le défaut fatal : ce « wallet » n'est pas une fonctionnalité, c'est un changement de nature juridique. Dès que Kelasi détient de la valeur pour le compte d'écoles et de parents, Kelasi devient émetteur de monnaie électronique / prestataire de paiement. En RDC (BEAC) comme en zone XOF (BCEAO), ça exige une licence, un capital, du KYC et une surveillance AML que vous n'avez pas. Le niveau 2 est pire : collecter l'argent des parents pour des frais scolaires, c'est du transfert de fonds — et si vous mutualisez les fonds des écoles, c'est du commingling, pénalement répréhensible. Deuxième défaut : vous n'avez pas encore prouvé le parcours payant, le restore ni la réconciliation (6,5/10), et vous voulez déjà stocker de la valeur. Une fuite multi-tenant sur des données = incident RGPD ; un bug de scoping multi-tenant avec de l'argent = insolvabilité et plainte. Les webhooks signés ne sont pas idempotents par défaut : un double-crédit et la confiance meurt. Troisième défaut : vous migrez justement vers Moneroo. Le wallet duplique son travail (KYC, AML, litiges, chargebacks) pour zéro avantage. Alternatives : (1) ne jamais détenir l'argent — chaque école a son propre compte marchand/mobile money, les parents paient par checkout hébergé directement chez elle, Kelasi ne stocke qu'un statut « payé ». (2) Abonnements = factures + renouvellement automatique via l'agrégateur, pas un portefeuille. (3) Si un solde est indispensable, passez par un partenaire e-money licencié (wallet-as-a-service) et ne gardez qu'un ledger en double écriture, append-only, rapproché quotidiennement. (4) Avant tout wallet : prouvez restore + e2e payant + réconciliation. L'argent ne pardonne pas les correctifs ultérieurs.

### Le Penseur Premiers Principes
On ne vous demande pas de construire un wallet. On vous demande de déplacer de l'argent entre des parties. La vraie question est : **avez-vous besoin de custodier des fonds ?** Dès que vous stockez de la valeur, vous créez un passif et vous devenez émetteur de monnaie électronique — agrément, KYC, fonds de garantie, ségrégation. Une SaaS scolaire n'est pas un établissement de paiement. Vous ne pouvez pas designer ça autour d'une ligne de base de données. **Niveau 1 n'est pas un wallet.** Un admin qui paie un abonnement, c'est une facture. Lui donner un solde, c'est de l'ingénierie inutile qui ajoute un état à réconcilier. Coupez-le. **Niveau 2 est le vrai piège.** Les parents qui « déposent » = valeur stockée = e-money. Même avec Moneroo en checkout, l'argent déposé chez vous reste votre responsabilité. Attention : un solde en DB n'est pas de l'argent. Si vous mutualisez les fonds dans un compte et suivez les soldes par tenant dans une table, un bug de concurrence = insolvabilité. La ségrégation multi-tenant ne se code pas dans l'API, elle se délègue à un tiers régulé. Le conseil du 19/12 disait : preuve de fiabilité, pas des fonctionnalités. Ce wallet est exactement la distraction à éviter. **Alternative :** des *demandes de paiement*, pas des portefeuilles. Payeur → Moneroo → compte marchand, plateforme comme marchand de référence, grand livre qui attribue chaque flux à une école. Zéro float, zéro custodie, zéro licence. La réconciliation devient le produit. Si le prépaiement est indispensable, passez par des comptes virtuels par école chez un PSP agréé : les fonds ne touchent jamais votre bilan.

### L'Expansionniste
Oui — et c'est la porte de sortie du plafond de revenus. Le wallet n'est pas « une fonctionnalité de plus » : c'est le passage d'un ARPU fixe (100–1000 $/mois, borné) à un take-rate sur des flux. Une école de 1000 élèves à 200 $/an = 200 k$/an qui transitent ; à 1,5 %, 3 k$/an par école, sans plafond, croissant avec les effectifs. Multiplié par des centaines d'écoles, le volume écrase l'abonnement. Trois occasions que personne ne voit : 1. **Le flottant.** L'argent déposé mais non dépensé = trésorerie immobilisée. Les frais arrivent par pics (rentrée) mais se dépensent toute l'année. Ce différentiel finance une avance de trésorerie aux écoles — prêt remboursé automatiquement sur les flux futurs. 2. **La rémittance diaspora.** Un parent à Paris ou Bruxelles paie les frais d'un enfant à Kinshasa via l'agent WhatsApp déjà déployé : c'est un corridor de transfert déguisé, le rail de paiement éducatif transfrontalier XOF/CDF. Le canal de distribution existe déjà (Baileys). 3. **L'effet réseau défensif.** Parents + écoles + plateforme reliés = partir coûte cher. L'agent conversationnel devient le point de paiement : conversation → règlement, sans app à installer. Et les données de flux : télémétrie de cash-flow par école = scoring, partenariats banques/microfinance. Mon avis : foncez. Encapsulez le wallet dans un service isolé à ségrégation stricte, mais ne laissez pas la peur du design bloquer la position. La position vaut plus que l'implémentation — occupez-la maintenant.

### L'Externe
Un parent ne veut pas d'un « wallet ». Il veut payer les frais et recevoir un reçu. Dès que vous stockez de l'argent, vous lui demandez de faire confiance à votre solvabilité — à vous, pas à l'école. Si l'école ferme, si vous changez de tarif, si Moneroo gèle un compte, son argent est bloqué chez vous. Il va le réclamer. Vous n'aurez pas de réponse claire. Le directeur posera trois questions : où est mon argent, puis-je le retirer, qui est responsable s'il disparaît ? Avec deux niveaux de portefeuilles, vous devenez de fait une institution de paiement : conservation de fonds, KYC, anti-blanchiment, agrément e-money. En RDC et en zone XOF, ça ne se décrète pas dans du code. Vous ajoutez la chose la plus difficile à maîtriser, au moment précis où le conseil précédent disait : pas plus de fonctionnalités, d'abord la preuve de fiabilité. Le risque technique est réel : l'argent d'une école qui glisse dans le solde d'une autre, une réconciliation qui ne ferme jamais, l'agent WhatsApp qui annonce « paiement reçu » alors que le webhook signé n'est jamais arrivé. Alternative : ne stockez rien. Chaque paiement passe en direct par le checkout hébergé vers le propre compte de l'école chez l'agrégateur. Le « wallet » devient un simple registre de ce qui est dû — pas un coffre. Le parent paie une facture, point. Vous gardez la traçabilité sans garder l'argent, ni la responsabilité, ni le risque réglementaire. Testez d'abord un virement de bout en bout et une réconciliation qui tombe juste. Le reste peut attendre.

### L'Exécutant
Faisable techniquement, mais le vrai risque n'est pas le code — c'est la garde de fonds. Dès que vous stockez de l'argent réel dans un « wallet », vous devenez un établissement de monnaie électronique : licence, PCI, trésorerie, réconciliation. En RDC/zones XOF, c'est des mois de conformité, pas un sprint. **Décision de lundi matin (1 jour) :** le wallet doit être un **ledger comptable, pas un coffre**. L'argent ne touche jamais votre compte — Moneroo encaisse et règle directement. Vérifiez d'abord un seul point : l'agrégateur supporte-t-il des sous-comptes/marchands par école et le split de règlement ? Si oui, continuez. Si non, arrêtez : vous ne pouvez pas le faire sans détenir les fonds. Si oui, effort ~2–3 semaines : modèle Prisma en double écriture append-only (`LedgerEntry` + clé d'idempotence sur les webhooks signés ; solde calculé, jamais une colonne mutable), checkout hébergé avec référence `school_id + student_id`, réconciliation réutilisée, e2e étendu (pattern 20/20). Portée à faire passer par le moteur Rust existant — attention, le wallet plateforme traverse la frontière multi-tenant. Alternative plus rapide (2–3 jours, quasi zéro infra) : pas de wallet du tout. Abonnements en checkout hébergé inchangé. Pour les frais, un lien de paiement par école + un « solde » calculé depuis les factures payées — réutilisez votre rapprochement Mobile Money. Vous donnez l'apparence du wallet sans la garde ni la licence. Et rappelez le conseil du 19/12 : la priorité reste la preuve de fiabilité (restore, e2e payant, réconciliation). Ce wallet ajoute du risque, pas de la confiance — ne le livrez pas avant d'avoir bouclé ça.

---

## Revue croisée (anonymisée à l'envoi)

Mapping : A = Exécutant, B = Contrarien, C = Expansionniste, D = Penseur Premiers Principes, E = Externe.

### Relecteur 1
1. Plus forte : **A** — seule à cadrer une décision vérifiable : sous-comptes/split Moneroo, sinon arrêt ; grand livre append-only ; chiffre l'effort ; respecte le 19/12. B et E s'arrêtent au « non ».
2. Plus gros angle mort : **C** — traite custodie/agrément/commingling comme détails ; avances avec le flottant = prêt non agréé ; confond position et exposition réglementaire.
3. Manqué par les cinq : exploitation (marchand de référence, propriété légale des fonds, remboursements/chargebacks dans le grand livre), livrable concret de la « preuve de fiabilité », cutover de la migration (double exécution, rejeu webhooks, rollback).

### Relecteur 2
1. Plus solide : **A** — convertit le risque juridique en décision binaire vérifiable, jalon 1 jour, deux portées chiffrées (2–3 j / 2–3 sem). B/D/E justes mais s'arrêtent au « non ».
2. Angle mort : **C** — « avance de trésorerie » = activité de crédit régulée ; take-rate suppose de détenir le flux, ce qui est interdit ; ignore le 6,5/10.
3. Manqué par les cinq : personne n'a validé auprès de parents/directeurs que le prépaiement est un besoin réel ; « partenaire licencié » = déjà Moneroo, vérifier son programme sous-marchand/agent avant d'enterrer le modèle ; la question de revenu posée par C reste sans réponse.

### Relecteur 3
1. **A** la plus forte — décision testable (1 jour sous-comptes/split ; sinon arrêt), sinon grand livre ; repli 2–3 jours.
2. **C** a le plus gros angle mort — take-rate/flottant/réseau là où il y a un passif régulé ; « position > implémentation » est le piège.
3. Manqué par tous : cartographie juridique (RDC/BCC vs BCEAO/XOF vs BEAC/XAF), licence de Moneroo par pays, coût réel des mois d'agrément/KYC/AML, seuil de preuve flou (e2e 20/20 vs « prouver restore ») à transformer en critère de passage avant tout stockage de valeur.

### Relecteur 4
1. Plus solide : **B** — nomme le défaut fatal (e-money, licence, commingling), relie le 6,5/10, cite webhooks non idempotents et bug multi-tenant, alternatives réalistes. A proche mais B tranche.
2. Angle mort : **C** — chiffres non sourcés, écarte le risque, répète l'erreur du 19/12.
3. Manqué par tous : porte de décision vérifiable (sous-comptes/split/comptes virtuels Moneroo + avis juridique local), validation du besoin avec 3–5 directions/parents, plan de cutover.

### Relecteur 5
1. Plus forte : **B** — convertit la priorité fiabilité en critères bloquants (BEAC/BCEAO, commingling, webhooks, restore/réconciliation), nomme le risque existentiel et ses mécanismes.
2. Angle mort : **C** — stratégie de croissance sur base illégale ; « fonctionnalité de plus » ; ignore le verdict précédent.
3. Manqué par tous : sens inverse de l'argent (remboursements, chargebacks, litiges, réconciliation avec fichiers de règlement Moneroo), vérification licence pays par pays, qui absorbe frais et pertes, validation réelle auprès d'écoles et parents avant code.

---

## Verdict du président du conseil

### Sur quoi le Conseil s'accorde

- **Quatre conseillers sur cinq (A, B, D, E) disent non au wallet custodial.** Convergence la plus forte : stocker de la valeur transforme Kelasi en émetteur de monnaie électronique / établissement de paiement. Agrément, capital, KYC, AML, fonds de garantie — en RDC (BCC), zone XOF (BCEAO), zone XAF (BEAC), ça ne se décrète pas dans du code.
- **Le niveau 1 n'est pas un wallet.** Un admin plateforme qui paie un abonnement, c'est une facture. Lui donner un solde, c'est un état de plus à réconcilier pour zéro bénéfice. B, D, A, E le coupent sans hésiter.
- **Le niveau 2 est le vrai péril.** Des parents qui « déposent » = valeur stockée = e-money. Ajoutez le corridor diaspora (Paris/Bruxelles → Kinshasa) et vous frôlez le transfert de fonds. Si l'école ferme, si Moneroo gèle un compte, l'argent est bloqué chez Kelasi — et c'est Kelasi qu'on attaque.
- **Un bug multi-tenant avec de l'argent n'est pas un incident RGPD, c'est une insolvabilité.** Le moteur Rust et le scoping ne suffisent pas : la ségrégation doit être déléguée à un tiers régulé, pas codée dans l'API.
- **Grand livre, pas coffre.** A, B, D, E convergent : double écriture, append-only, clé d'idempotence sur les webhooks signés (non idempotents par défaut → double-crédit), solde calculé jamais colonne mutable, rapprochement quotidien. La réconciliation devient le produit.
- **Pas de stockage de valeur avant preuve de fiabilité.** Le verdict du 19/12 (6,5/10, restore, e2e payant, réconciliation) est rappelé par A, B, D, E. Le 20/20 e2e ne couvre ni le restore ni le rapprochement du flux payant.

### Là où le Conseil s'affronte

- **C (Expansionniste) contre les quatre autres.** C dit « foncez » : le wallet fait passer d'un ARPU plafonné (100–1000 $/mois) à un take-rate sur des flux (1,5 % de 200 k$/an par école), avec flottant, rémittance diaspora via l'agent WhatsApp et effet réseau défensif. « La position vaut plus que l'implémentation. » Les autres répondent : le take-rate et le flottant exigent précisément la détention des flux que l'agrément interdit ; l'avance de trésorerie aux écoles est une activité de crédit régulée ; les chiffres ne sont pas sourcés. **Pourquoi le désaccord est raisonnable :** C optimise l'upside stratégique et traite la régulation comme un détail résoluble ; les autres optimisent la survie et la traitent comme une porte existentielle. L'opportunité est réelle — mais elle est conditionnelle à une licence que personne n'a.
- **A (Exécutant) contre B (Contrarien) sur le « oui, si ».** A convertit le risque juridique en porte binaire vérifiable en un jour : l'agrégateur supporte-t-il sous-comptes / split de règlement ? Si oui, ledger en 2–3 semaines ; si non, arrêt ; avec un repli à 2–3 jours sans wallet. B tranche plus sec : dès qu'on détient pour le compte d'autrui, c'est fatal — commingling pénal, pas de « si ». Les reviewers se divisent (R1/R2/R3 préfèrent la testabilité d'A ; R4/R5 préfèrent la clarté de B). **Pourquoi :** A croit à une voie conforme par délégation de la garde au PSP ; B estime que le concept même de solde crée un passif au bilan de Kelasi, même avec un PSP. A a raison sur la porte technique, B sur le principe — d'où la synthèse : grand livre oui, solde détenu non.
- **La question de revenu de C mérite une réponse, mais pas par le wallet.** Croissance par volume d'écoles et de sièges, puis le cas échéant par un programme partenaire agréé chez le PSP — pas par le flottant.

### Angles morts détectés par la revue par les pairs

- **Le sens inverse de l'argent** (R1, R4, R5) : remboursements, chargebacks, litiges, frais absorbés, pertes, rapprochement avec les fichiers de règlement de Moneroo. Absent du grand livre de toutes les réponses.
- **Marchand de référence et propriété légale des fonds** (R1) : qui est le merchant of record, à qui appartient l'argent, qui rembourse ? Aucune réponse.
- **Cartographie juridique floue** (R3) : RDC = BCC, XOF = BCEAO, XAF = BEAC ; licence de Moneroo pays par pays ; coût réel en mois d'agrément/KYC/AML. Les conseillers parlaient de « BEAC/BCEAO » sans distinguer les juridictions.
- **Seuil de preuve non défini** (R3) : « e2e 20/20 » ≠ « restore prouvé » ≠ « réconciliation du parcours payant ». À transformer en critères binaires de passage avant tout stockage de valeur.
- **Besoin non validé** (R2, R4, R5) : personne n'a demandé à 3–5 directions et parents si le prépaiement est un vrai besoin. Le parent veut payer et recevoir un reçu, pas un « wallet ».
- **Le partenaire licencié existe déjà** (R2) : c'est Moneroo ; vérifier son programme sous-marchand/agent avant d'enterrer le modèle — ce qui renforce la porte d'A.
- **Cutover de la migration** (R1) : double exécution, rejeu des webhooks, rollback — absent des cinq réponses.

### La recommandation

**Non au wallet tel que proposé. Oui à un grand livre de paiements sans garde de fonds.**

- **Niveau 1 — portefeuille de l'admin plateforme : supprimé.** Ce n'est pas un wallet, c'est un abonnement. Checkout hébergé chez Moneroo + renouvellement automatique + facture. Aucun solde, aucun prépaiement.
- **Niveau 2 — wallet d'école pour les parents : supprimé comme coffre, conservé comme registre.** Chaque école paie et reçoit via son propre compte marchand / virtual account chez le PSP agréé ; le parent paie une facture par checkout hébergé directement vers ce compte. Kelasi ne détient jamais l'argent : elle enregistre une écriture « dû / payé / alloué à l'école X, élève Y ». Zéro float, zéro custodie, zéro agrément à obtenir.
- **Si le prépaiement s'avère être un besoin réel** (validation auprès d'écoles avant tout code) : virtual accounts par école chez le PSP, fonds jamais au bilan de Kelasi — et uniquement si la porte d'A passe.
- **Pattern technique imposé** (A) : Prisma en double écriture append-only, clé d'idempotence sur chaque webhook signé, solde calculé, réconciliation quotidienne avec les fichiers de règlement, e2e étendu du pattern 20/20. Le grand livre traverse la frontière multi-tenant → à faire passer par le moteur Rust existant.
- **Respect du 19/12** : restore testé, e2e du parcours payant, réconciliation fermée = critères bloquants avant tout stockage de valeur. Ils ne sont pas tous prouvés aujourd'hui (20/20 ne couvre pas le restore).
- **Écartés** : flottant, avance de trésorerie, take-rate sur fonds détenus (crédit / paiement régulé), mutualisation des fonds d'écoles (commingling). La croissance viendra du volume d'écoles et, plus tard, d'un programme partenaire agréé — pas du statut de banque.

### La seule chose à faire en premier

**La porte de décision d'A, en une journée, par écrit.** Poser une seule question à Moneroo, confirmée par un avis juridique local dans chaque juridiction cible : *« proposez-vous un sous-compte / virtual account par école avec split de règlement et un fichier de rapprochement, les fonds ne touchant jamais le compte de Kelasi ? »* Aucune ligne de code de wallet avant cette réponse. Si oui → grand livre non custodial ; si non → le wallet est enterré, on livre le registre de paiements et on retourne boucler restore + réconciliation.
