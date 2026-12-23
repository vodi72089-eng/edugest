import type { Metadata } from 'next'
import LegalShell, { type LegalSection } from '@/components/legal/LegalShell'

export const metadata: Metadata = {
  title: "Conditions d'utilisation — Kelasi 360",
  description:
    "Conditions d'utilisation de Kelasi 360 : comptes et rôles, abonnements et paiements, obligations des écoles et des utilisateurs, propriété des données, disponibilité et responsabilité.",
}

const SECTIONS: LegalSection[] = [
  {
    id: 'objet',
    title: 'Objet et acceptation',
    body: (
      <>
        <p>
          Les présentes conditions d&apos;utilisation régissent l&apos;accès et
          l&apos;utilisation de la plateforme Kelasi 360 (éditée par LUYMAS AI), service de
          gestion scolaire multi-écoles accessible par le web et l&apos;application de
          bureau.
        </p>
        <p>
          En créant un compte, en acceptant une invitation ou en utilisant la plateforme,
          vous reconnaissez avoir lu et accepté ces conditions. Si vous utilisez Kelasi 360
          au nom d&apos;une école, vous confirmez disposer du pouvoir de l&apos;engager.
        </p>
      </>
    ),
  },
  {
    id: 'comptes',
    title: 'Comptes, rôles et sécurité',
    body: (
      <>
        <ul>
          <li>
            Un compte est personnel. Les identifiants sont confidentiels : vous êtes
            responsable de leur usage et devez nous signaler sans délai toute
            utilisation non autorisée.
          </li>
          <li>
            Chaque utilisateur se voit attribuer un rôle (direction, secrétariat, caisse,
            discipline, enseignant, parent…). Les droits d&apos;accès découlent de ce rôle
            et du rattachement à une école.
          </li>
          <li>
            L&apos;école administre ses utilisateurs et garantit que les données
            personnelles sont traitées conformément à la réglementation applicable et à sa
            politique de confidentialité.
          </li>
          <li>
            Toute tentative d&apos;accès non autorisé, d&apos;extraction massive de données,
            de contournement des contrôles d&apos;accès ou d&apos;usage frauduleux peut
            entraîner la suspension immédiate du compte.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'abonnements',
    title: 'Forfaits, abonnements et paiement',
    body: (
      <>
        <ul>
          <li>
            Kelasi 360 propose des forfaits (Freemium, Essentiel, Standard, Premium,
            Enterprise et Corporate sur mesure). Les fonctionnalités incluses et les
            quotas sont ceux décrits au moment de la souscription.
          </li>
          <li>
            Les abonnements payants sont souscrits pour une durée de <strong>30 jours</strong>{' '}
            et sont renouvelables par période de 30 jours. Les tarifs sont indiqués en
            dollars américains et peuvent être révisés ; toute modification s&apos;applique
            au prochain renouvellement.
          </li>
          <li>
            Le défaut de paiement, l&apos;expiration ou la suspension d&apos;un abonnement
            peut limiter l&apos;accès aux fonctionnalités concernées, sans suppression
            immédiate des données de l&apos;école.
          </li>
          <li>
            Les demandes de remboursement ou de résiliation sont traitées selon les
            conditions de vente applicables ; contactez{' '}
            <a href="mailto:support@edugest.app">support@edugest.app</a>.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'usages',
    title: 'Usages autorisés et interdits',
    body: (
      <>
        <p>La plateforme doit être utilisée à des fins éducatives et administratives licites. Il est notamment interdit de :</p>
        <ul>
          <li>saisir des données sans qualité ou consentement requis, ou pour une finalité étrangère au service ;</li>
          <li>porter atteinte à la sécurité, à l&apos;intégrité ou à la disponibilité du service ;</li>
          <li>revendre, sous-licencier ou redistribuer l&apos;accès à la plateforme sans accord écrit ;</li>
          <li>utiliser l&apos;assistant IA ou les canaux de communication pour des contenus illicites, haineux ou contraires aux règles de l&apos;école ;</li>
          <li>extraire massivement des données (scraping, robots) ou contourner les rôles et approbations.</li>
        </ul>
        <p>
          L&apos;école et l&apos;utilisateur restent responsables des contenus, messages et
          documents qu&apos;ils publient ou envoient via la plateforme.
        </p>
      </>
    ),
  },
  {
    id: 'donnees',
    title: 'Propriété des données scolaires',
    body: (
      <>
        <p>
          Les données saisies par une école (élèves, notes, paiements, présences, documents
          et messages) appartiennent à l&apos;école et restent sous sa responsabilité.
          Kelasi 360 les héberge et les traite uniquement pour fournir le service et,
          le cas échéant, exécuter les instructions de l&apos;école.
        </p>
        <p>
          À la fin du contrat, l&apos;administration peut demander une exportation de ses
          données dans un format exploitable, puis leur suppression, dans les délais
          convenus et sous réserve des obligations légales de conservation. La plateforme,
          ses logiciels, marques et contenus restent la propriété exclusive de LUYMAS AI.
        </p>
      </>
    ),
  },
  {
    id: 'disponibilite',
    title: 'Disponibilité, maintenance et évolutions',
    body: (
      <>
        <p>
          Nous mettons en œuvre des moyens raisonnables pour assurer la disponibilité et la
          sécurité du service, sans garantie d&apos;absence totale d&apos;interruption. Des
          maintenances, mises à jour ou incidents techniques peuvent ponctuellement
          limiter l&apos;accès ; nous nous efforçons d&apos;en informer les écoles et de
          rétablir le service au plus vite.
        </p>
        <p>
          Les fonctionnalités peuvent évoluer (ajout, modification ou retrait) pour
          améliorer le service ou répondre à des exigences légales ou de sécurité.
        </p>
      </>
    ),
  },
  {
    id: 'responsabilite',
    title: 'Responsabilité',
    body: (
      <>
        <p>
          Kelasi 360 est fourni « en l&apos;état ». Dans les limites permises par la loi,
          nous ne sommes pas responsables des dommages indirects, pertes d&apos;exploitation
          ou décisions prises sur la base des données saisies par les utilisateurs, ni des
          interruptions imputables à des prestataires tiers (hébergeur, opérateurs
          télécoms, WhatsApp, prestataires de paiement, fournisseurs d&apos;IA) ou à des
          cas de force majeure.
        </p>
        <p>
          <strong>Comptes WhatsApp et services tiers :</strong> Kelasi 360 ne
          garantit pas le maintien, la disponibilité ou la non-suspension d&apos;un compte
          WhatsApp (ou de tout autre service tiers). Nous ne sommes pas responsables, et
          ne pouvons être tenus pour responsables, de la suspension, limitation,
          restriction ou bannissement d&apos;un compte WhatsApp utilisé par une école ou
          l&apos;un de ses utilisateurs, quelle qu&apos;en soit la cause. L&apos;école
          reste seule responsable de l&apos;usage de ses comptes tiers et du respect des
          conditions d&apos;utilisation de WhatsApp (notamment : absence de messages
          non sollicités, messages promotionnels ou contenus prohibés, volume
          d&apos;envoi raisonnable).
        </p>
        <p>
          L&apos;école demeure responsable de l&apos;exactitude des informations saisies,
          de l&apos;usage de la plateforme par ses utilisateurs et du respect de la
          réglementation sur les données personnelles.
        </p>
      </>
    ),
  },
  {
    id: 'resiliation',
    title: 'Suspension et résiliation',
    body: (
      <>
        <p>
          Nous pouvons suspendre ou résilier un accès en cas de manquement grave ou répété
          aux présentes conditions, de non-paiement ou de risque pour la sécurité, après
          information de l&apos;école lorsque les circonstances le permettent.
          L&apos;école peut résilier son abonnement à l&apos;échéance ou selon les
          conditions de vente applicables. La résiliation ne dispense pas des sommes
          dues et s&apos;accompagne des modalités de restitution ou de suppression des
          données décrites ci-dessus.
        </p>
      </>
    ),
  },
  {
    id: 'droit',
    title: 'Droit applicable et modifications',
    body: (
      <>
        <p>
          Les présentes conditions sont régies par le droit applicable au siège de
          l&apos;éditeur, sans préjudice des dispositions impératives protégeant les
          consommateurs. En cas de litige, une solution amiable est recherchée en priorité
          par contact à{' '}
          <a href="mailto:support@edugest.app">support@edugest.app</a> avant toute action
          judiciaire.
        </p>
        <p>
          Nous pouvons modifier ces conditions pour refléter l&apos;évolution du service ou
          de la loi ; la version applicable est celle en vigueur au moment de
          l&apos;utilisation. La date de dernière mise à jour figure en haut de cette page.
        </p>
      </>
    ),
  },
]

export default function ConditionsPage() {
  return (
    <LegalShell
      title="Conditions d'utilisation"
      intro="Ces conditions encadrent l'utilisation de Kelasi 360 par les écoles et leurs utilisateurs (direction, personnel, enseignants, parents). Elles précisent les règles de compte, d'abonnement, de propriété des données et de responsabilité."
      updatedAt="23 décembre 2026"
      sections={SECTIONS}
      otherDoc={{ href: '/confidentialite', label: 'Politique de confidentialité' }}
    />
  )
}
