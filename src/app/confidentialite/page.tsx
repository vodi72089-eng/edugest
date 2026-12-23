import type { Metadata } from 'next'
import LegalShell, { type LegalSection } from '@/components/legal/LegalShell'

export const metadata: Metadata = {
  title: 'Politique de confidentialité — Kelasi 360',
  description:
    'Comment Kelasi 360 collecte, utilise, protège et conserve les données des écoles, des élèves, des parents et du personnel. Vos droits RGPD, cookies et sécurité.',
}

const SECTIONS: LegalSection[] = [
  {
    id: 'responsable',
    title: 'Qui sommes-nous et quel est notre rôle ?',
    body: (
      <>
        <p>
          Kelasi 360 (édité par LUYMAS AI) est une plateforme de gestion scolaire
          multi-écoles destinée aux établissements d&apos;Afrique francophone et à leurs
          équipes : direction, secrétariat, caisse, discipline, enseignants et parents.
        </p>
        <p>
          Pour les données saisies dans une école (élèves, notes, paiements, présences,
          discipline…), <strong>l&apos;école est responsable du traitement</strong> et
          Kelasi 360 agit comme <strong>sous-traitant</strong> pour son compte. Pour les
          données liées à la création et à la facturation d&apos;un compte école, Kelasi 360
          est responsable du traitement.
        </p>
      </>
    ),
  },
  {
    id: 'donnees',
    title: 'Données que nous traitons',
    body: (
      <>
        <p>Selon votre rôle et l&apos;usage de la plateforme, les données suivantes peuvent être enregistrées :</p>
        <ul>
          <li>
            <strong>Comptes et identité</strong> : nom, prénom, adresse e-mail, numéro de
            téléphone (dont WhatsApp), rôle, école de rattachement, photo de profil
            éventuelle.
          </li>
          <li>
            <strong>Élèves</strong> : matricule, nom, prénom, sexe, date et lieu de
            naissance, classe, coordonnées du parent ou tuteur, historique scolaire.
          </li>
          <li>
            <strong>Vie scolaire</strong> : notes, bulletins, absences et présences,
            devoirs, sanctions et incidents de discipline, convocations.
          </li>
          <li>
            <strong>Finances</strong> : frais scolaires, paiements, reçus, échéanciers,
            moyens de paiement et références de transaction.
          </li>
          <li>
            <strong>Santé</strong> : informations médicales (groupe sanguin, allergies,
            traitements, documents médicaux). Ces données sensibles ne sont accessibles
            qu&apos;aux rôles autorisés par l&apos;école.
          </li>
          <li>
            <strong>Communications</strong> : messages internes, notifications, e-mails et
            messages WhatsApp envoyés via la plateforme.
          </li>
          <li>
            <strong>Données techniques</strong> : journaux de connexion et d&apos;audit,
            adresse IP, empreinte d&apos;appareil (sécurité et synchronisation), journaux
            d&apos;activité des fonctions sensibles.
          </li>
        </ul>
        <p>
          Les informations médicales et les données des mineurs doivent être saisies
          uniquement dans le cadre de la mission éducative de l&apos;école, avec
          l&apos;information des familles.
        </p>
      </>
    ),
  },
  {
    id: 'finalites',
    title: 'Finalités et bases légales',
    body: (
      <>
        <p>Les données sont utilisées exclusivement pour :</p>
        <ul>
          <li>fournir le service de gestion scolaire (comptes, classes, notes, paiements, présences, communication) ;</li>
          <li>sécuriser l&apos;accès et lutter contre la fraude (authentification, audit, cloisonnement par école) ;</li>
          <li>faire fonctionner les modules activés par l&apos;école (WhatsApp, paiements en ligne, messagerie, assistant IA) ;</li>
          <li>assurer le support, le diagnostic des incidents et la facturation ;</li>
          <li>respecter nos obligations légales et réglementaires.</li>
        </ul>
        <p>
          Ces traitements reposent sur l&apos;exécution du contrat de service, l&apos;intérêt
          légitime de sécurité et de bon fonctionnement, le consentement lorsque la loi
          l&apos;exige (cookies non essentiels, communications promotionnelles), et les
          obligations légales.
        </p>
      </>
    ),
  },
  {
    id: 'roles',
    title: 'Cloisonnement par école et accès par rôle',
    body: (
      <>
        <p>
          Chaque école est un espace isolé : ses données ne sont visibles que par les
          utilisateurs rattachés à cette école et disposant du rôle adéquat (direction,
          secrétariat, caisse, discipline, enseignant, parent…).
        </p>
        <ul>
          <li>un parent ne voit que ses propres enfants ;</li>
          <li>un enseignant ne voit que les classes et élèves qui lui sont affectés ;</li>
          <li>certaines actions sensibles (création de QR codes, modifications de paramètres) peuvent exiger une approbation de la direction ;</li>
          <li>les administrateurs de la plateforme n&apos;accèdent aux données d&apos;une école que pour le support ou la maintenance, dans la limite de leur rôle.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'partage',
    title: 'Destinataires et sous-traitants',
    body: (
      <>
        <p>
          Nous ne vendons pas les données. Elles peuvent être transmises aux seuls
          prestataires strictement nécessaires au service :
        </p>
        <ul>
          <li>
            <strong>Hébergement et infrastructure</strong> : serveurs et stockage qui
            hébergent la plateforme et ses sauvegardes.
          </li>
          <li>
            <strong>Assistant IA (optionnel)</strong> : lorsque la fonctionnalité est
            activée par la plateforme, les messages envoyés à l&apos;assistant sont
            traités par un fournisseur d&apos;IA configuré par l&apos;éditeur. Le contexte
            transmis est limité aux informations nécessaires à la réponse (données de
            l&apos;école concernée, indicateurs agrégés).
          </li>
          <li>
            <strong>WhatsApp / e-mail</strong> : acheminement des messages et
            notifications lorsque l&apos;école active ces canaux.
          </li>
          <li>
            <strong>Paiements en ligne</strong> : prestataires de paiement mobile ou
            carte, pour le compte de l&apos;école.
          </li>
        </ul>
        <p>
          Tout sous-traitant est lié par des obligations de confidentialité et de sécurité
          et n&apos;utilise les données que pour les finalités du service.
        </p>
      </>
    ),
  },
  {
    id: 'rgpd',
    title: 'Vos droits (RGPD)',
    body: (
      <>
        <p>
          Conformément au Règlement général sur la protection des données et aux lois
          applicables, vous disposez des droits suivants :
        </p>
        <ul>
          <li>accès à vos données et obtention d&apos;une copie ;</li>
          <li>rectification des données inexactes ou incomplètes ;</li>
          <li>effacement, lorsque la conservation n&apos;est plus nécessaire ;</li>
          <li>limitation et opposition au traitement pour motif légitime ;</li>
          <li>portabilité des données que vous avez fournies ;</li>
          <li>retrait du consentement à tout moment pour les traitements fondés sur celui-ci.</li>
        </ul>
        <p>
          Pour les données d&apos;un élève, la demande est à adresser à l&apos;école
          (responsable du traitement), qui la transmet à Kelasi 360 si nécessaire. Vous
          pouvez nous écrire à{' '}
          <a href="mailto:support@edugest.app">support@edugest.app</a> ; nous répondons sous
          48 heures ouvrées et au plus tard dans le délai légal d&apos;un mois. Vous pouvez
          également introduire une réclamation auprès de l&apos;autorité de protection des
          données compétente.
        </p>
      </>
    ),
  },
  {
    id: 'cookies',
    title: 'Cookies et stockage local',
    body: (
      <>
        <p>La plateforme utilise un nombre limité de cookies et stockages locaux :</p>
        <ul>
          <li>
            <strong>Cookies strictement nécessaires</strong> : cookie de session
            <code className="mx-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[12px] text-foreground">edugest_token</code>
            (authentification), cookie de consentement
            <code className="mx-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[12px] text-foreground">kelasi_consent</code>,
            et cookies techniques de sécurité/synchronisation.
          </li>
          <li>
            <strong>Préférences locales</strong> : thème d&apos;affichage, préférences de
            notifications, état de l&apos;interface, conservés dans le stockage local de
            votre navigateur.
          </li>
          <li>
            <strong>Mesure d&apos;audience</strong> : uniquement des mesures agrégées et
            anonymes ; aucun cookie publicitaire n&apos;est déposé.
          </li>
        </ul>
        <p>
          Vous pouvez à tout moment refuser les cookies non essentiels via le bandeau de
          consentement ou les paramètres de votre navigateur. Le refus des cookies
          strictement nécessaires peut empêcher la connexion.
        </p>
      </>
    ),
  },
  {
    id: 'securite',
    title: 'Sécurité et conservation',
    body: (
      <>
        <p>Nous mettons en œuvre des mesures techniques et organisationnelles adaptées :</p>
        <ul>
          <li>contrôle d&apos;accès par rôle et vérification systématique de l&apos;appartenance à l&apos;école ;</li>
          <li>mots de passe stockés sous forme de condensé (hachage), jetons de session signés ;</li>
          <li>journal d&apos;audit des actions sensibles et protection contre les accès non autorisés ;</li>
          <li>sauvegardes régulières et cloisonnement des environnements ;</li>
          <li>procédure de notification en cas de violation de données, dans les délais légaux.</li>
        </ul>
        <p>
          Les données sont conservées pendant la durée de l&apos;abonnement de l&apos;école,
          puis archivées ou supprimées selon les instructions de l&apos;école et les
          obligations légales (comptabilité, scolarité). Les journaux techniques sont
          conservés pour une durée limitée nécessaire à la sécurité et au support.
        </p>
      </>
    ),
  },
  {
    id: 'mineurs',
    title: 'Protection des mineurs',
    body: (
      <>
        <p>
          Les données des élèves mineurs sont traitées sous la responsabilité de
          l&apos;école et des parents ou tuteurs. La plateforme ne diffuse aucune publicité
          aux élèves et n&apos;utilise pas leurs données à des fins commerciales. Les
          comptes parents sont créés par l&apos;école ; l&apos;accès d&apos;un nouvel
          utilisateur passe par un rattachement validé par l&apos;établissement (QR code
          parents, invitation ou création par la direction).
        </p>
      </>
    ),
  },
  {
    id: 'modification',
    title: 'Modifications de cette politique',
    body: (
      <>
        <p>
          Cette politique peut être mise à jour pour refléter l&apos;évolution du service ou
          des obligations légales. La date de dernière mise à jour figure en haut de cette
          page ; en cas de changement important, les administrateurs d&apos;école en sont
          informés par e-mail ou notification.
        </p>
      </>
    ),
  },
]

export default function ConfidentialitePage() {
  return (
    <LegalShell
      title="Politique de confidentialité"
      intro="Cette politique explique quelles données personnelles Kelasi 360 traite, pourquoi, avec qui elles sont partagées, combien de temps elles sont conservées, et comment exercer vos droits. Elle s'applique à l'ensemble de la plateforme, de la vitrine publique aux espaces de chaque école."
      updatedAt="23 décembre 2026"
      sections={SECTIONS}
      otherDoc={{ href: '/conditions', label: "Conditions d'utilisation" }}
    />
  )
}
