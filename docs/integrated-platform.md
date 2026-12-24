> **Version courante : v9.** Le code exige les migrations CLIENT 002 → 010 en maintenance coordonnée ; voir [le suivi administratif des retraits](withdrawal-tracking.md). Les étapes historiques ci-dessous ne remplacent pas cette exigence.

# Registre intégré admin / clients — version 9

Installation Bolt Database neuve : voir [le kit transactionnel et ses prérequis](bolt-database.md). La migration 010 renouvelle les références sans changer la version RPC 9.

Ce document **remplace les règles métier de la première projection client (002)**. Il ne remplace pas les procédures de configuration Auth de `admin-module.md` et `client-portal.md`.

## Règles retenues après clarification

| Action | Décision préalable | Effet dans le registre interne |
| --- | --- | --- |
| Dépôt demandé par le client | **Oui**, traiter ou rejeter dans Demandes / Validations | Avant accord : aucun crédit. À l’accord : débit de la trésorerie de même devise et crédit du client dans une même transaction |
| Retrait client vers banque externe | Demande privée, profil activé + KYC manuel + AAL2 + disponible requis | Réservation du montant ; rejet/annulation libèrent le disponible. Consignation admin explicite après paiement vérifié hors plateforme : débit client → contrepartie extérieure, pas vers trésorerie ; aucun ordre bancaire émis |
| Virement client → client / autre poche propre | Non, mêmes contrôles et même devise | Débit/crédit immédiats, bénéficiaire interne requis pour un autre client |
| Virement admin → client | Non | Débit immédiat de trésorerie, crédit du client ; pas de dossier d’approbation |
| Saisie manuelle depuis une contrepartie extérieure | Non, admin habilité avec AAL2 | Crédit client contre compte technique extérieur, origine déclarative auditée ; pas un ordre bancaire ni une réception de fonds certifiée |
| Ouverture/clôture de poche, profil, assistance, réclamation, signalement | Oui | Dossier listé dans Demandes, réponse client persistée, état traité/rejeté. Les études de crédit passent par une décision structurée dans Crédits, sans décaissement |
| Suspension d’une opération | Intervention admin | Bloque le compte client source ; s’il n’y a pas de source client (crédit admin/extérieur), bloque le destinataire. L’écriture reste intacte |
| Annulation | Intervention admin | Contre-écriture liée à l’original, puis original marqué annulé. Refus si le destinataire n’a plus les fonds disponibles ; jamais de suppression ni découvert forcé |

Le disponible est le solde du registre pour un compte/profil actif (zéro si bloqué/en attente). Il ne représente ni un fonds bancaire réservé ni une garantie de retrait externe. Les anciennes demandes de retrait/virement encore en attente sont **annulées par la migration**, jamais exécutées automatiquement ; le client les ressaisit selon les nouvelles règles.

## Clients, comptes et identifiants

- Un trigger sur `auth.users` crée, dès l’inscription/invitation email, un profil **pending**, KYC **pending**, quatre poches EUR/CHF/USD/CAD à **zéro** et une référence personnelle stable. Les clients non confirmés apparaissent aussi à l’admin mais ne peuvent pas se connecter à l’espace protégé.
- Le pays est choisi à l’inscription/invitation parmi LV, FR, ES, DE, IT, BE, CH (Lettonie, France, Espagne, Allemagne, Italie, Belgique, Suisse). La longueur/structure reprend la forme du pays, **avec une clé 00 volontairement invalide** : jamais utilisable comme IBAN bancaire. Ce choix ne certifie ni résidence ni ouverture dans ce pays.
- La même référence identifie le client dans toutes ses poches de devise. Le routage des virements utilise référence + devise, jamais l’email. Les identifiants techniques de poche restent distincts. Pour des poches historiques multiples dans une même devise, la première poche active compatible (ordre UUID) reçoit le virement ; un autre compte propre que la source est choisi si la référence personnelle est utilisée. Prévoir une sélection explicite de poche avant de généraliser ce cas historique.
- L’admin peut inviter un client sans créer ni connaître son mot de passe. Le fournisseur envoie l’invitation, le client définit son mot de passe via le lien officiel. Confirmation email + contrôle manuel d’identité + activation explicite sont nécessaires avant toute opération. Les métadonnées publiques `role`, `kyc`, `status` ou `origin` ne donnent aucun privilège.
- Actions client : mise à jour des coordonnées (retour à pending/KYC pending), décision manuelle d’identité (propriétaire), activation/blocage. Contrôle des comptes : active/blocked/closed ; clôture à zéro, sans demande en attente, pas de réouverture d’une poche clôturée.
- Le futur KYC documentaire autonome n’est **pas livré**. Selfie, SMS, vérification réglementaire et émission bancaire restent indisponibles ; la transmission documentaire privée et les fiches cartes masquées sont décrites dans `communications.md`. Aucun faux KYC « réussi » n’est présenté.

## Trésorerie admin et origine des montants

Une référence personnelle fictive est attribuée à chaque habilitation staff. La trésorerie est **commune au registre**, par devise ; son identifiant affiché devient celui du propriétaire qui l’initialise. Ce n’est pas un portefeuille indépendant de 100 millions pour chaque collaborateur.

La migration ne crée **aucun argent ni solde initial**. Dans la vue d’ensemble, seul un propriétaire peut initialiser volontairement **100 000 000,00 EUR + 100 000 000,00 CHF + 100 000 000,00 USD + 100 000 000,00 CAD** : saisie de `SOLDES_MANUELS_NON_JUSTIFIES`, motif d’audit et quatre écritures équilibrées contre contrepartie extérieure. Cette action est unique et idempotente. GBP reste disponible pour les poches mais n’est pas crédité par cette initialisation.

Ces valeurs sont des **soldes de gestion déclarés/manuels**, jamais une preuve que des fonds sont réellement détenus. L’interface, les catégories d’opérations et les métadonnées `manual_unverified` le signalent. Les mouvements financiers ne peuvent pas être certifiés par une saisie ou un numéro fictif. Une utilisation avec fonds réels exige source vérifiable, rapprochement, encadrement opérationnel/juridique et prestataire habilité lorsqu’il est requis.

Le propriétaire peut consigner un apport supplémentaire (montant/devise/origine/référence/motif), également déclaré et audité. Le crédit d’un client depuis la trésorerie est refusé si celle-ci est insuffisante. La saisie extérieure vers client est distincte : nom et référence du compte extérieur déclarés, pas de débit de trésorerie. Elle ne vérifie pas l’existence d’un compte bancaire extérieur.

## Demandes et notices

Demandes liste **tous les dossiers du projet CLIENT**, tous types/états ; les formulaires publics `/demande` restent entièrement locaux et n’y sont toujours **pas collectés**. Les mouvements autonomes sont dans Opérations, Dépôts & retraits, Virements ; pas dans la file d’approbation.

Chaque traitement/rejet exige un motif d’audit et une réponse visible au seul demandeur. L’approbation d’un dépôt comptabilise les deux jambes et change le statut atomiquement ; double traitement refusé. Approuver une modification de profil invalide le contrôle d’identité et remet les opérations en attente d’activation. Les demandes d’ouverture créent seulement une poche interne à zéro, pas un compte bancaire.

Une **notice distincte immuable**, liée au dossier, peut contenir information, instruction ou frais proposés avec montant/devise. Elle est visible dans Messages et annoncée par une notification au bon client. **Aucun débit automatique, lien de paiement, attestation de dette ou paiement requis pour débloquer des fonds.** Le règlement, la facturation contractuelle et le rapprochement de frais ne sont pas implémentés ; ne pas marquer un règlement reçu sans preuve. L’application ne fournit aucun écran factice « payer pour débloquer ».

Les réponses sont persistées au portail ; les alertes espace client et/ou email sont configurables par événement selon `communications.md`, sans SMS/push. Les autres clients ne voient ni le dossier, ni ses notices, ni ses réponses.

## Architecture et frontières de confiance

- **Projet ADMIN** : Auth privé/allowlist inchangés, cookies `/admin`, identité confirmée vérifiée par `getUser()`. Sur décision explicite du propriétaire (16 décembre 2026), le pont accepte le mot de passe seul et ne vérifie pas `aal2`; le changement du mot de passe admin reste `aal2`-protégé; l’email allowlisté et le rôle staff restent obligatoires.
- **Projet CLIENT** : identités publiques distinctes, cookies `/espace-client`, registre autoritatif privé `client_private`. Les Server Actions clients utilisent toujours uniquement la clé publishable et leur propre JWT.
- **Pont serveur** : `lib/platform-admin/bridge.ts` est `server-only`. Une clé privilégiée **du projet CLIENT**, stockée exclusivement dans les secrets serveur, permet d’appeler deux RPC restreintes à `service_role` : `client_admin_snapshot` et `client_admin_command`. La clé n’est jamais envoyée dans une prop, un export, un stockage navigateur ou un champ de formulaire.
- Les RPC exigent en plus le rattachement actif de l’UUID ADMIN exact dans `client_private.staff` (`owner`, `operator`, `auditor`). L’acteur est imposé par la session admin vérifiée côté serveur, jamais accepté depuis le formulaire. Aucun rapprochement inter-projets par email. L’auditeur lit ; l’opérateur gère dossiers/opérations ; le propriétaire seul initialise/alimente la trésorerie et consigne les décisions KYC.
- La clé serveur est une capacité hautement privilégiée (y compris Auth invitations). Sa fuite compromet le projet CLIENT : rotation, accès restreints, supervision et sécurité de l’hébergeur sont indispensables. Les RPC n’authentifient pas elles-mêmes le JWT d’un autre projet : elles **font confiance au pont serveur** + sa clé et son sujet vérifié. Ne jamais exposer ces RPC sous un proxy public acceptant un acteur fourni par l’appelant.
- Toutes les tables privées sont RLS sans politiques d’ouverture et sans privilèges directs publics. Les anciennes RPC v1 sont révoquées. Les fonctions métier ont `search_path=''`, contrôles fermés des champs, montants entiers, états et propriété. `client_portal_capabilities` et les snapshots annoncent la version 9 ; l’UI/DAL et l’action client refusent une base 002 incompatible **avant** toute nouvelle commande.
- Un verrou global `finance_settings` sérialise les commandes clients/admin avant les autres verrous. Les montants et réservations sont recalculés dessous. Les écritures équilibrées par devise, projection client, états, messages et audit sont atomiques ; idempotence par acteur + UUID + contenu. La petite taille du groupe justifie ce verrou ; ce n’est pas un moteur de paiements à haut débit.
- `ledger_entries`, transactions projetées, commandes, notices et audit sont append-only. La somme des deux jambes vaut zéro ; un en-tête vide, une projection absente ou une jambe divergente ne peut pas être validé. L’original n’est modifiable que vers cancelled avec une contre-écriture existante.

La création/invitation Auth reste un appel **externe non transactionnel** : intention autorisée/auditée avant l’appel, puis marquage du profil après réponse. Une panne entre ces étapes peut laisser une invitation créée sans marquage d’origine, ou une confirmation d’envoi indéterminée. Vérifier Auth et la liste avant de réessayer ; les identités sont uniques mais un email peut être renvoyé. Il n’y a pas d’outbox SMTP exactement-une-fois. Aucun mot de passe n’est généré ou partagé dans le code.

## Activation par le propriétaire

1. Sauvegarder les bases et garder des projets Auth **réellement distincts**. Configurer `ADMIN_*`, confirmation email, CAPTCHA natif client/SMTP, HTTPS, durées des jetons, mots de passe et TOTP selon les autres guides. Aucun secret dans Git ou le chat.
2. Dans la console SQL sécurisée du **projet CLIENT seulement**, appliquer **002 puis 003 puis 004 puis 005 puis 006** dans `supabase/client-migrations`. Ne pas appliquer ces fichiers au projet ADMIN. `supabase/migrations/202611300001_group_finance.sql` reste le registre historique ADMIN indépendant.
3. La migration 003 reprend les montants importés 002 exactement (catégorie historique à rapprocher), génère les références, fusionne les alias bénéficiaires pointant vers le même client, crée les poches manquantes à zéro et annule les anciens débits en attente. Revoir le plan sur une copie. Il n’existe pas de rollback financier automatique : les écritures comptabilisées se corrigent par contre-écriture supervisée.
4. Vérifier l’UUID du propriétaire dans **Auth ADMIN**, son email confirmé et son allowlist. Adapter `supabase/platform-staff.example.sql` dans la console CLIENT pour rattacher cet UUID exact comme owner. Pour les suivants, provisionner explicitement operator/auditor. Un UUID CLIENT identique visuellement à une adresse email ADMIN n’est jamais une preuve de rattachement.
5. Dans le gestionnaire de secrets de l’hébergeur, configurer `CLIENT_PORTAL_SERVER_KEY` (clé `sb_secret_...` ou ancien JWT `service_role` du CLIENT), `CLIENT_PORTAL_ENABLED=true` et `ADMIN_CLIENT_BRIDGE_ENABLED=true`. Pas de préfixe `NEXT_PUBLIC_`, pas de copie dans les paramètres JSON du site. Redémarrer/redéployer.
6. TOTP reste facultatif pour le pont ADMIN/CLIENT (mot de passe seul selon le choix du propriétaire). Créer/inviter un client ou utiliser l’inscription publique protégée. Pour l’email d’invitation Supabase, configurer un lien serveur du type `<origine>/espace-client/auth/retour?token_hash={{ .TokenHash }}&type=invite`, sur l’origine canonique exacte. Le callback vérifie uniquement le type invite, l’OTP et la confirmation email puis ouvre la définition du mot de passe. Ne pas utiliser un modèle ne renvoyant que des jetons en fragment : le serveur ne peut pas les lire. Les autres callbacks PKCE existants sont conservés.
7. Contrôler manuellement l’identité, puis activer le client ; celui-ci configure/valide son TOTP. Tester d’abord avec des données purement fictives. Si vous choisissez les soldes initiaux, les créer explicitement depuis l’interface avec leur origine déclarative. Aucun crédit client automatique à l’inscription.
8. Après migration 003, ne pas réutiliser `client-bootstrap.example.sql` (modèle 002) ni insérer des transactions brutes : la projection est désormais protégée par le journal. Ne pas désactiver le pont admin en supposant que les opérations basculeront automatiquement vers l’ancien registre.

Les anciens membres/comptes du registre `group_private` ADMIN **ne sont pas importés implicitement** dans les identités CLIENT. Un mapping validé et un rapprochement sont nécessaires pour une reprise réelle ; jamais par simple égalité d’email. Quand le pont est actif, ses rubriques utilisent exclusivement le registre CLIENT et ne retombent pas sur des données historiques si une erreur survient. Sans le drapeau, les rubriques historiques restent indépendantes (Demandes, Cartes, Crédits, Documents et Notifications affichent l’indisponibilité du pont).

## Recette et limitations

La démonstration administrateur publique est supprimée : `/demo-admin` et ses sous-pages renvoient 404. Les vues administrateur sont accessibles uniquement après connexion et habilitation réelles. `/espace-client/demo` reste une visite client en lecture seule, sans mutation.

Recette historique v3/v4 (les tests v5 de `external-withdrawals.md` couvrent la nouvelle règle de retrait) : migration réelle PostgreSQL PGlite, profils zéro/pending, métadonnées sans privilèges, sept références non routables, protection des anciennes RPC et rôles, confirmation/KYC/AAL2 côté client, initialisation unique/idempotente, dépôt/rejet/approbation et trésorerie, notices isolées, virements/retraits immédiats sans demande, insuffisance, suspension/réactivation, annulation sans découvert, saisie extérieure/apport, modification de profil, immutabilité/équilibrage, reprise de données 002. Navigateur production avec **Auth simulé isolé** et Server Actions réelles : activation, invitation, initialisation, dépôt décidé et notice visible au bon client, mouvement autonome, suspension/réactivation/annulation, saisie extérieure, audit, rôle lecture seule, mobile. Processus de test arrêté ensuite. Démo, landing/animations et exports clients recontrôlés.

**Non validé à distance** : aucun projet réel, migration distante, SMTP, invitation/email reçu, callback OTP réel ou TOTP hébergé provisionné par le code. PGlite ne prouve pas la concurrence de plusieurs connexions PostgreSQL. Recetter sur Supabase réel : deux tenants et leurs clés, pont admin par mot de passe seul avec allowlist/role, AAL1 refusé/AAL2 accepté pour les opérations client qui l’exigent, tentatives d’acteur forgé et RPC directes anonymes/clients, invitation reçue/rejouée/expirée et définition du mot de passe, rotation de clé, concurrence entre dépôts/retraits/annulations, restauration de sauvegarde et rapprochement de soldes.

L’actualisation ou une nouvelle navigation charge les données récentes ; aucun temps réel/push inter-navigateurs n’est livré.

## Formulaire public de demande — migration CLIENT 202612160002

La migration `supabase/client-migrations/202612160002_public_applications.sql` ajoute une boîte de demandes publiques dans le schéma non exposé `client_private`. Elle crée une tâche `pg_cron` qui supprime le contenu des demandes 30 jours après leur clôture admin (balayage toutes les cinq minutes), et purge les empreintes de limitation après deux jours. Elle doit être appliquée au **projet CLIENT uniquement**, après toutes ses migrations précédentes, y compris `202612160001_fix_mn_iban_length.sql`. La migration vérifie/active `pg_cron`; la présence de l’extension dans la liste des extensions disponibles n’est pas une preuve que la tâche fonctionne. Après application, vérifier dans Supabase que l’extension est installée, que `cron.job` contient `client-public-application-cleanup`, et exécuter une recette avec données fictives puis une clôture réelle de test (sans toucher aux soldes).

Pour activer la collecte sur le site, le propriétaire doit avoir configuré `CLIENT_SUPABASE_URL`, sa clé publishable, `CLIENT_SITE_URL`, `ADMIN_CLIENT_BRIDGE_ENABLED=true` et `CLIENT_PORTAL_SERVER_KEY` côté serveur (clé secrète CLIENT; jamais la clé publishable comme clé serveur). Configurer aussi `NEXT_PUBLIC_APPLICATION_TURNSTILE_SITE_KEY` et `APPLICATION_TURNSTILE_SECRET` dans Vercel. Le hostname Turnstile doit correspondre exactement à l’origine `CLIENT_SITE_URL`. Le secret Turnstile est exclusivement server-side. Sans ces prérequis l’envoi échoue fermé et le PDF local reste disponible. La vérification exige action `application_submit` et hostname correct, puis le serveur revalide chaque champ, limite à trois envois par heure et email normalisé (empreinte HMAC, email non écrit dans la table de limitation), et appelle une RPC réservée à `service_role`.

L’administration ouvre **Demandes publiques** dans `/admin/candidatures`. Les rôles staff actifs peuvent consulter; le rôle auditor ne peut pas clôturer. L’admin peut contacter le demandeur via un lien email depuis son propre poste. La fermeture est auditée et fixe `delete_after = closed_at + 30 days`; la fermeture n’efface pas immédiatement le dossier. Les journaux d’audit ne contiennent pas le formulaire. Les données supprimées de la base active peuvent toutefois persister dans les sauvegardes gérées selon le cycle de l’hébergeur, qui doit être communiqué et validé. Avant collecte réelle, vérifier la nécessité légale des champs sensibles, les politiques de sauvegarde, l’accès minimal au compte admin et le fonctionnement du cron. Aucun changement de base distant ni collecte réelle n’est effectué par la PR. Snapshots exhaustifs et filtres locaux : prévoir pagination serveur/export en flux avant gros volumes. Emails désactivés par défaut et à configurer selon `communications.md`. Émission bancaire de cartes, IBAN utilisables, SEPA/SWIFT, change, relevés bancaires certifiés, gestion contractuelle des prêts, facturation/règlement automatique des frais et KYC documentaire ne sont pas livrés. Le formulaire public de financement reste local et sans collecte.

## Services version 6

Voir **[cartes, décisions de crédit, catalogue de notifications, Resend et documents par email](communications.md)** : migration 004 obligatoire, variables, planificateur POST, scanner obligatoire, consentement, métadonnées seules et procédures de recette.

## Retraits vers une banque externe — version 6

La migration CLIENT **005** remplace les nouveaux retraits internes immédiats par des demandes avec coordonnées bancaires externes et réservation. Les anciens mouvements sont préservés. Voir **[champs, calcul du solde restant, règles et activation](external-withdrawals.md)**. Ce périmètre prévaut sur toute description historique du retrait vers trésorerie.

## Vérification documentaire et photo — v6

La migration 006 et `docs/client-verification.md` remplacent les descriptions historiques de KYC uniquement manuel sans pièces et de photo indisponible : dossier de trois pièces dans Sécurité, email direct scanné, attente admin et décision propriétaire, activation distincte ; photo privée réduite sans métadonnées. Aucun KYC certifié.
