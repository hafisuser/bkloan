> **Version courante : v9.** Le code exige les migrations CLIENT 002 → 010 en maintenance coordonnée ; voir [le suivi administratif des retraits](docs/withdrawal-tracking.md). Les capacités optionnelles de cartes exigent les migrations CLIENT **011 puis 012** (ajout de cartes de simulation avec popup et aperçu de 60 secondes) ; voir [cartes client/admin](docs/client-cards.md). Les étapes historiques ci-dessous ne remplacent pas ces exigences.

# HelvetiaFlow / bkloan

Site de financement en français, anglais, allemand et espagnol : prêt direct, investissement, crédit-bail et simulateur de prêt avec export PDF local. Voir [le périmètre multilingue et sa recette](docs/internationalisation.md).

## Base de données Bolt — installation neuve

Le kit est préparé pour **Bolt Database**, sous réserve de compatibilité SQL/Auth/MFA et de deux projets d’identité ADMIN/CLIENT distincts. Il ne crée aucune base distante automatiquement.

```sh
npm run db:prepare:bolt
npm run db:check-config
```

La première commande génère les installateurs SQL transactionnels et leur manifeste dans `.cache/bolt-database/`. La seconde vérifie uniquement la configuration de l’environnement courant, sans réseau ni affichage de secrets, et échoue si elle est incomplète. **Lire [la procédure Bolt Database](docs/bolt-database.md) avant exécution distante** : compatibilité, migrations 001 / 002–012, permissions, Auth, propriétaire, variables serveur et recette.

Le contrôle local du kit se lance avec `npm run db:test:bolt`. Les fichiers `*-preflight.sql` vérifient les prérequis sans écriture ; les installateurs puis `*-verify.sql` sont à exécuter avec l’outil autorisé de Bolt sur les cibles distinctes. **Aucune base distante n’est créée par ces commandes locales.** Voir aussi [l’audit actualisé et les blocages de mise en service](docs/audit-site-current.md).

## Aperçu dans Bolt / StackBlitz

1. Importer le dépôt GitHub `dahcode2020/bkloan` et sélectionner la branche **`arena/4e037cef-bkloan`**. Les nouveaux fichiers de configuration doivent être présents dans la version importée.
2. Utiliser Node.js **22 LTS**, version fixée dans `package.json` et `.nvmrc`.
3. Si l’installation et le démarrage ne sont pas lancés automatiquement, exécuter dans le terminal :

   ```sh
   npm ci
   npm run dev:bolt
   ```

4. Ouvrir l’aperçu du **port 3000**. Le simulateur est accessible avec le bouton « Simuler un prêt » ou à l’ancre `#simulateur`.

### Facilitateurs d’aperçu

- `.stackblitzrc` fournit la commande de démarrage aux environnements qui prennent en charge cette configuration. Si Bolt ne la lance pas, utiliser les commandes ci-dessus.
- `npm run dev`, `npm run dev:bolt` et `npm run preview` lancent le même serveur de développement, sur `0.0.0.0:3000`, pour être accessible à travers le proxy d’aperçu.
- Le développement et le build utilisent **Webpack plutôt que Turbopack**. Next.js et React sont fixés à des versions précises ; le moteur SWC WebAssembly correspondant à Next.js est installé pour le repli dans les WebContainers.
- Le CSS est compilé avec **Tailwind 3 / PostCSS / Autoprefixer en JavaScript**. Les classes et tokens visuels existants sont conservés dans `tailwind.config.ts`. La chaîne Tailwind 4 / Oxide / Lightning CSS nécessitait des addons natifs non disponibles dans les WebContainers ; passer à Webpack seul ne corrigeait pas ce blocage.
- `next.config.ts` autorise les origines de développement Bolt/StackBlitz et conserve celles de l’aperçu Arena. Aucune désactivation générale des protections d’origine n’est appliquée.
- Aucun serveur métier, compte tiers, secret ou fichier `.env` n’est nécessaire pour consulter le site et utiliser le simulateur.
- Les polices d’interface et du PDF sont servies localement. Les images et vidéos existantes restent hébergées sur des domaines externes ; leur disponibilité dépend de l’accès réseau de l’aperçu.

La configuration peut être vérifiée localement, mais son fonctionnement dans Bolt doit aussi être confirmé dans l’environnement Bolt utilisé. En cas de blocage, conserver le message exact du terminal (version de Node.js, installation ou compilation) pour diagnostiquer la cause.

## Déploiement sur Vercel

### Réglages du projet

- **Dépôt** : `dahcode2020/bkloan`.
- **Référence Git à déployer** : `arena/4e037cef-bkloan`. Le code du site se trouve sur cette branche ; ne pas déployer `main` par défaut tant que le code n’y a pas été intégré.
- **Framework Preset** : Next.js.
- **Root Directory** : racine du dépôt (`.`), sans sous-dossier.
- **Node.js** : 22.x (déclaré dans `package.json`).
- **Install Command** : `npm ci`.
- **Build Command** : `npm run build`.
- **Output Directory** : `.next`, explicitement fixé dans `vercel.json` pour éviter de réutiliser un ancien réglage de sortie statique (`public`, `dist` ou `out`).
- **Variables d’environnement** : aucune n’est requise pour le site et le simulateur actuels.

### Mise en ligne

1. Commiter et pousser les fichiers de configuration et le code sur la branche indiquée.
2. Dans Vercel, importer le dépôt avec **Add New → Project**, puis contrôler les réglages ci-dessus.
3. Déployer explicitement la branche `arena/4e037cef-bkloan`. Si l’import choisit `main`, sélectionner cette branche comme **Production Branch** dans les réglages Git du projet, ou créer un déploiement depuis cette référence Git. Pour garder `main` comme branche de production, utiliser plutôt un déploiement Preview de la branche de travail.
4. Ouvrir l’URL fournie par Vercel, puis vérifier le simulateur et le téléchargement PDF. Les futurs pushes sur la branche suivie peuvent déclencher de nouveaux déploiements via l’intégration Git.

`vercel.json` fixe le framework et les commandes. `.vercelignore` exclut les dépendances locales, caches et fichiers d’environnement lors d’un envoi CLI ; les secrets ne doivent jamais être commités. `.gitignore` exclut aussi les métadonnées locales `.vercel/`.

Vercel utilise le **build de production**, pas le serveur d’aperçu Bolt : ne pas remplacer la commande de build par `npm run dev`, `npm run preview` ou `npm start`. Aucune règle de réécriture SPA, export statique forcé ou autorisation CORS supplémentaire n’est nécessaire pour ce site Next.js.

Les polices PDF sont incluses dans `public/fonts/` et chargées sur le même domaine. L’export PDF reste local au navigateur, sans fonction serveur ni email. Les images et vidéos externes restent dépendantes de leurs hébergeurs. Le build et un serveur de production peuvent être testés ici, mais une URL Vercel réelle exige un déploiement sur le compte Vercel du propriétaire.

## Dépannage des aperçus

- **Erreur `lightningcss…node`, `Failed to load native binding` ou Oxide** : une ancienne installation Tailwind 4 est encore utilisée. Synchroniser les fichiers de cette branche, arrêter le serveur, exécuter `npm ci`, puis `npm run dev:bolt`.
- **Turbopack non pris en charge avec WASM** : arrêter l’ancien serveur et lancer `npm run dev:bolt`. Le script utilise `--webpack`.
- **404 Vercel `NOT_FOUND`** : contrôler la référence Git du déploiement, le preset Next.js, la racine du dépôt et la sortie `.next`. Une compilation locale réussie n’établit pas que le bon déploiement reçoit le trafic du domaine.
- **Le dépôt importé ne contient qu’un README** : il s’agit de `main`, et non de la branche contenant l’application. Ne pas importer `main` tant que le site n’y a pas été transféré.
- **Images absentes, mais textes et simulateur présents** : vérifier l’accès aux hébergeurs externes ; ce problème est distinct d’une 404 de la page.

`npm test` vérifie notamment la compilation CSS avec les addons natifs désactivés. Le démarrage de développement a aussi été vérifié avec SWC WebAssembly et `process.dlopen` bloqué : c’est un test de compatibilité local, pas une validation à distance du compte Bolt ou Vercel.

## Durcissement de sécurité

Les constats de l’audit sont traités : CSP avec nonce par réponse et en-têtes globaux, analyse structurelle PDF isolée avant le scanner externe obligatoire. Par décision explicite du propriétaire, la gestion des clients via le pont admin est accessible au mot de passe seul, sous allowlist et revalidation d’identité ; les rôles staff restent contrôlés. Le changement du mot de passe admin conserve son exigence AAL2. Les pages HTML sont désormais dynamiques et non mises en cache pour éviter la réutilisation des nonces. Voir [les correctifs, tests et limites avant production](docs/security-hardening.md).

## Développement et vérifications

```sh
npm ci
npm run dev
npm run typecheck
npm test
npm run build
```

Pour servir le build de production : `npm run build`, puis `npm start`.

## Simulateur

- Amortissement à capital constant, mensualités dégressives, calculs en centimes.
- Taux et grâce automatiques selon le montant ; grâce sans intérêts, jusqu’à 36 mois pour les montants supérieurs à 10 millions.
- Durée de remboursement hors grâce : 1 à 360 mois (limite technique, sans garantie d’éligibilité commerciale).
- EUR, USD, GBP et CHF : le barème porte sur le montant dans la devise choisie, sans conversion.
- Nom et email servent uniquement à personnaliser le PDF dans le navigateur. Aucun envoi d’email ni stockage côté serveur.
- Résultats indicatifs, hors frais et assurance. Les informations légales et les conditions commerciales restent à compléter avant publication publique.

## Formulaire de demande (`/demande`)

Le bouton **Faire une demande** de la section **Nos expertises** ouvre une page commune aux trois activités. L’utilisateur choisit Prêt, Investissement ou Crédit-bail. Le design de la section existante est conservé.

- Identité, activité professionnelle, informations financières, revenus et charges mensuels, lieu/date et déclaration sur l’honneur.
- Les champs professionnels non applicables, le numéro de sécurité sociale, l’IBAN et le SWIFT sont facultatifs. Format et clé de contrôle IBAN sont vérifiés si renseignés, sans vérification de l’existence du compte bancaire.
- Montant, devise et durée pilotent les calculs de `lib/loan.ts`, identiques au simulateur. La grâce reste entièrement gratuite. Le nombre de mensualités payantes est distinct de la durée totale incluant la grâce. Pour investissement/crédit-bail, les chiffres sont explicitement une illustration de prêt, pas une offre ni des loyers contractuels.
- **Voir l’aperçu** contrôle les données et la certification. **Modifier les informations** permet de reprendre la saisie sans perdre les valeurs.
- **Télécharger le PDF** utilise jsPDF et les polices locales. **Imprimer / PDF** imprime uniquement le récapitulatif via les réglages du navigateur. Le document est confidentiel, non transmis et non signé électroniquement.
- Aucune API de soumission, base de données, stockage local/session ou cookie de formulaire. Les valeurs sont seulement dans l’état React de cet onglet. Une actualisation efface la saisie. Un avertissement de sortie peut être affiché par le navigateur en cas de modifications. L’utilisateur peut aussi effacer explicitement la demande.
- Les données ne sont pas ajoutées à l’URL ni aux requêtes réseau. Les seules ressources nécessaires au PDF sont le code et les polices du site. Les fichiers PDF, impressions, fonctions d’autoremplissage/restauration propres au navigateur et messages de la messagerie ne sont pas gérés par le site.

### Messagerie : destinataire à définir

L’utilisateur a choisi l’ouverture de **sa propre messagerie**, et non un service d’envoi serveur. Aucun expéditeur ne peut être imposé : l’utilisateur choisira son compte dans sa messagerie, puis devra joindre manuellement le PDF avant d’envoyer.

`APPLICATION_RECIPIENT` dans `lib/application.ts` reste vide jusqu’à validation de l’adresse destinataire. Le bouton est donc **désactivé**, avec une explication visible ; aucun faux succès n’est affiché. Après configuration, le lien `mailto:` n’inclura aucune information personnelle du formulaire, seulement un objet et un message génériques. Il n’attache pas automatiquement le PDF.

### Vérifications du formulaire

`tests/application.test.ts` couvre les champs obligatoires, les trois expertises, la certification, dates/email/téléphone, valeurs financières, IBAN/SWIFT, calculs partagés, récapitulatif et PDF multipage avec accents. Contrôles complémentaires effectués dans un navigateur sur le build de production : lien de navigation, validation, modification depuis l’aperçu, grâce de 36 mois au-dessus de 10 millions, téléchargement réel du PDF, impression, absence de débordement à 375 px, stockage local/session vide et absence de requête contenant les données saisies, remise à zéro à l’actualisation.

## Carrousel de financement à l’accueil

`components/FinancingHero.tsx` remplace la vidéo par trois photos illustratives générées par IA : dossier de prêt, projet d’investissement et équipements professionnels. Les photos occupent **toute la surface du bloc, sur 90 % de la hauteur de l’écran** (minimum 640 px), avec des arrondis de 28 px dans l’esprit de « Notre approche ». Le grand panneau opaque est supprimé : une légende sur dégradé reste en bas, avec un lien vers `/demande`.

- Photos locales dans `public/media/financing-{workspace,investment,equipment}.jpg`, sans hébergeur externe ; chaque photo pèse moins de 500 Ko.
- Configuration et textes dans `lib/financing-slides.ts`.
- Défilement automatique toutes les 6 secondes avec transition en fondu ; flèches, indicateurs directs, touches gauche/droite et balayage tactile.
- Pause au survol, lorsque le carrousel contient le focus, hors écran et dans un onglet masqué. Une navigation manuelle met le défilement en pause jusqu’à sa réactivation.
- La préférence système de réduction des mouvements désactive le défilement automatique et le fondu ; la navigation manuelle reste disponible.
- Boutons de 44 px minimum et noms accessibles ; une image de repli est prévue si une photo secondaire échoue.
- Les scènes sont fictives et ne représentent pas une équipe réelle de HelvetiaFlow. Le caractère généré des images est indiqué sur le bloc.

L’ancien MP4 et son script de rendu sont supprimés : aucun moteur vidéo ni FFmpeg n’est requis.

## Identité et coordonnées

Le nom affiché est **HelvetiaFlow**. Les coordonnées communiquées par le propriétaire sont centralisées dans `lib/brand.ts` :

- Filiale Financière Helvetia.
- St. Alban-Anlage 26 · CH-4002 Bâle.
- © 2026 Helvetia.
- +41 58 280 10 00 / +33 7 48 39 14 29.

Le nom est repris dans les en-têtes, le menu, le pied de page, les métadonnées, le formulaire, l’espace client, le sujet de messagerie et les noms des téléchargements (`helvetiaflow-demande-financement.pdf`, `helvetiaflow-simulation-pret.pdf`). L’aperçu imprimable comporte les coordonnées ; les deux PDF les reprennent sur chaque page, avec une marge réservée afin d’éviter les chevauchements.

Aucun logo officiel d’un tiers, numéro d’agrément ou autre information réglementaire n’est ajouté. La dénomination et les coordonnées sont celles fournies par le propriétaire ; elles ne constituent pas une vérification de l’affiliation ou des autorisations. Le destinataire des emails reste à définir. Les chemins des anciens assets décoratifs externes et certains identifiants internes conservent leur nom historique pour ne pas casser les imports et URLs ; l’ancien logo n’est plus affiché.

## Mentions légales et conditions d’utilisation — projets à valider

Deux pages utilisent le contenu centralisé dans `lib/legal.ts` et le composant de lecture/impression `components/LegalDocument.tsx` :

- `/mentions-legales` : informations de l’exploitant, hébergement, activités/autorisations, données personnelles, cookies, contenus, contact et réclamations.
- `/conditions-utilisation` : périmètre, accès, limites des simulations, formulaire/PDF/email, sécurité, données, responsabilité, droits sur les contenus et règlement des différends.

Les liens sont présents dans le pied de page et sur le formulaire. Depuis le formulaire, ils ouvrent un nouvel onglet pour ne pas perdre les valeurs saisies. Les pages ont un sommaire accessible, des styles d’impression et des métadonnées `noindex` tant qu’elles restent provisoires. Elles ne mettent pas en place d’acceptation contractuelle forcée, de compte, d’envoi de dossier ou de nouveau traitement de données.

**Ce modèle n’est pas une validation juridique ni une attestation d’affiliation ou d’agrément.** Avant publication définitive et commercialisation, faire vérifier et compléter au minimum :

1. L’entité exploitante exacte, sa forme, son immatriculation/IDE, son siège vérifié, et le cas échéant TVA/capital.
2. Le représentant légal, le responsable de publication et l’email de contact.
3. Les justificatifs d’usage du nom et de l’affiliation déclarée à Helvetia.
4. Le statut réglementaire réel, les autorisations nécessaires et les pays effectivement desservis.
5. L’hébergeur de production et son entité contractuelle, avec les coordonnées nécessaires.
6. L’audit des ressources tierces, cookies/journaux, traitements effectifs, durées, transferts et contacts pour les droits des personnes ; fournir une information de confidentialité finalisée.
7. La procédure de réclamation, les dispositifs de médiation applicables, le droit et les règles de compétence sans écarter les protections impératives.
8. La date de validation/entrée en vigueur et l’adaptation par un professionnel compétent aux activités et marchés réels.

Le bandeau **Projet non validé** et les champs **À compléter** doivent rester visibles tant que ces vérifications ne sont pas terminées. Les formulations relatives à la confidentialité sont limitées au comportement réel du formulaire et distinguent la saisie locale des journaux techniques d’hébergement et des prestataires tiers.

## Administration réutilisable (`/admin`)

Une administration séparée, protégée côté serveur, est prévue avec connexion **email/mot de passe par Supabase Auth**, liste d’emails confirmés autorisés, déconnexion et récupération du mot de passe. Sans configuration, elle reste verrouillée : aucun accès de démonstration n’est ajouté.

Les rubriques couvrent l’administration du site et le registre privé décrit ci-dessous. **Les demandes publiques ne sont toujours pas collectées**. Le registre clients et opérations s’active séparément après migration et habilitation ; les contenus du site restent en lecture seule et les paramètres publics permettent un export JSON local.

Les comptes administrateurs sont nécessairement conservés par le service d’identité, pas par le formulaire public. Voir **[la documentation du module](docs/admin-module.md)** pour les variables `.env.example`, l’activation des comptes, le SMTP, les protections anti-abus, la recette et la réutilisation dans un autre projet Next.js. La vérification contre un vrai projet Supabase reste nécessaire après configuration. Ne jamais fournir les secrets dans la conversation.

## Portail clients et équipes (`/espace-client`)

Landing financière à défilement **vertical**, grille de huit cartes, connexion intégrée avec choix client/administration et même pied de page. Inscription publique client avec confirmation email et CAPTCHA natif Supabase/Turnstile, récupération, déconnexion et espace personnel privé. L’identité client utilise un **projet distinct** de celui des administrateurs ; une inscription client n’accorde aucun droit admin.

Les accès restent verrouillés sans configuration ; l’inscription reste désactivée tant que ses protections ne sont pas activées et testées. Le portail métier optionnel présente uniquement les comptes et mouvements internes autorisés, et enregistre des demandes soumises à contrôle, sans exécution de paiement externe. Aucun stockage des demandes publiques n’est ajouté. Voir **[la configuration et la recette du portail](docs/client-portal.md)** avant toute ouverture réelle. Ne jamais communiquer de secret dans la conversation.

## Défilement vertical de l’accueil

La galerie `components/InvestmentPortfolio.tsx` ne convertit plus `scrollYProgress` en translation `x` d’une longue piste épinglée. Ses **20 cartes** sont conservées dans une grille native à une, deux ou trois colonnes selon la largeur ; les rangées se parcourent du haut vers le bas, sans détour latéral ni écran de défilement réservé à une piste horizontale.

Les entrées de sections, variantes de titres, boutons, menu et footer utilisent désormais l’axe `y`. Les expertises mobiles sont présentées dans une grille verticale de neuf cartes au lieu de deux bandes horizontales ; les colonnes animées du bureau restent verticales. Les dévoilements des portraits et les retournements des cartes de parcours se font également selon l’axe vertical. Le bandeau décoratif conserve ses motifs sans marquee latérale. Les préférences de réduction des mouvements sont transmises aux composants de l’accueil via `VerticalSiteMotion`.

Le carrousel photo demandé conserve sa transition en **fondu** et ses contrôles : il ne pilote pas le déplacement des sections. Les tableaux peuvent garder leur défilement local lorsqu’ils sont plus larges que l’écran ; la page elle-même ne défile pas horizontalement.

Recette : tests de non-régression `tests/site-vertical-motion.test.ts`, TypeScript et build ; parcours navigateur sur 1280 × 720, 768 × 900 et 375 × 812 avec échantillonnage des matrices de transformation pendant le défilement, vérification des huit ancres de sections, du menu, des 20 solutions et des neuf expertises mobiles, de l’absence de débordement et du mode de réduction des mouvements. Le parcours de l’espace client a également été rejoué. Cette recette locale ne constitue pas une vérification du déploiement distant.


## Registre privé hybride du groupe

L’administration comporte un **socle de gestion interne persistante**, distinct d’un système bancaire : espaces sandbox/interne séparés, membres personnes/entreprises, comptes de registre à solde initial nul, entrées/sorties consignées, transferts de même devise, validation par une deuxième personne, contre-écritures et audit append-only. Les soldes et graphiques viennent uniquement des écritures de l’espace sélectionné, sans somme entre devises. Les exports locaux sont PDF et CSV compatible Excel (pas XLSX).

Les rôles sont contrôlés en base (propriétaire/opérateur/validateur/lecture seule). L’espace interne exige une session TOTP **aal2**, même lors d’un appel direct à la RPC. Une page `/admin/securite` permet d’enrôler et de vérifier un facteur Supabase. Aucun nouveau compte admin ni mot de passe de démonstration n’est créé.

**Non activé par défaut et non configuré à distance par le code** : appliquer `supabase/migrations/202611300001_group_finance.sql` dans le projet d’identité **admin**, provisionner deux identités distinctes et les espaces via la procédure sécurisée, puis activer `GROUP_FINANCE_ENABLED`. Les données ne sont pas locales au navigateur : elles sont conservées dans PostgreSQL/Supabase configuré par le propriétaire. Un usage intranet/hors ligne nécessite un hébergement adapté ; un groupe privé n’implique pas automatiquement une architecture hors ligne.

Les cartes, IBAN, paiements/virements externes et la diffusion des notifications ne sont pas raccordés. La gestion complète des crédits/échéances/remboursements et les plafonds/frais/change paramétrables restent à construire. Les notifications sont des **brouillons uniquement** ; le KYC est une décision manuelle sans dépôt documentaire. Aucune conformité bancaire n’est affirmée. Voir **[activation, périmètre exact et recette](docs/group-finance.md)**.

## Accès administrateur

La visite publique administrateur et ses profils de démonstration sont supprimés. Les anciennes URL `/demo-admin` et leurs sous-pages renvoient une page 404. L’administration passe uniquement par `/admin/connexion`, avec un compte confirmé et allowlisté. Le pont de gestion client utilise le mot de passe seul par décision du propriétaire; TOTP reste optionnel pour ce pont, tandis que les opérations du registre hybride gardent leur exigence `aal2`. Adresse officielle : **contact@helvetiaflow.com** ; aucun compte ni mot de passe n’est créé automatiquement. La démonstration client reste disponible séparément.

## Espace personnel client — nouveau socle

**Visite immédiate : `/espace-client/demo`**, puis « Explorer l’espace de Camille ». Démonstration publique en lecture seule, sans mot de passe ni connexion réelle ; aucun POST, cookie ou stockage navigateur. Les exemples synthétiques ne sont jamais utilisés comme repli de production.

L’espace privé `/espace-client/compte` comprend 13 rubriques : tableau de bord multidevise (sans conversion), comptes, historique/relevés, demandes de dépôts et de retraits vers une banque externe, virements internes autonomes après activation, bénéficiaires (ajout/modification/suppression), fiches cartes masquées, demandes et décisions d’étude de crédit, documents par email si activés, messages/réclamations, profil sous contrôle et sécurité TOTP. PDF et reçus **de gestion interne**, CSV et Excel SpreadsheetML `.xml` (pas XLSX), filtres et pagination locale. Après migration 005, le retrait externe réserve le montant jusqu’au traitement ; les virements internes restent immédiats et le dépôt attend la décision admin avant crédit depuis la trésorerie.

**Activation version 9 :** appliquer les migrations CLIENT **002 puis 003 puis 004 puis 005 puis 006 puis 007 puis 008 puis 009**, habiliter le sujet ADMIN exact via `supabase/platform-staff.example.sql`, configurer le pont serveur. Le mot de passe seul est accepté pour le pont admin selon le choix du propriétaire; TOTP reste nécessaire aux opérations client et du registre groupe qui l’exigent. Les profils/références et quatre poches à zéro sont maintenant créés automatiquement ; ils restent non activés. Ne plus utiliser le bootstrap 002 après 003. Les RPC contrôlent propriété, identité confirmée, AAL2, montants, statut, idempotence, réservations et quota en base. Le changement d’email exige réauthentification et AAL2 ; blocage immédiat du profil et déconnexion globale disponibles. Le changement du mot de passe admin reste protégé par `aal2`.

**Pont serveur admin/client livré :** les administrateurs habilités gèrent désormais les demandes, clients, comptes, mouvements et notices du registre CLIENT après vérification de leur identité ADMIN allowlistée et de leur rôle staff (mot de passe seul, décision explicite du propriétaire). Le registre historique ADMIN reste distinct et n’est pas fusionné par email ; sa reprise nécessite un mapping contrôlé. Aucune création de solde à l’inscription, aucun IBAN/carte/paiement externe, vérification SMS, upload de documents ou prêt automatiquement accordé. Le formulaire public `/demande` reste local.

Voir **[couverture A–L, sécurité, limites, activation et recette](docs/client-account.md)**. Aucun service Supabase distant n’a été provisionné ; la recette locale avec Auth simulé ne remplace pas la validation d’un vrai fournisseur avant ouverture.

## Administration intégrée — règles actuelles (migrations CLIENT 003 + 004)

- **Demandes** : tous les dossiers clients, traitement/rejet et réponse, dépôts soumis à décision. Notices distinctes d’information/consignes/frais proposés, visibles au seul demandeur ; aucun paiement automatique ou condition de déblocage de fonds.
- **Clients / Comptes internes** : inscriptions et invitations visibles automatiquement, opérations bloquées avant email confirmé + contrôle manuel + activation. Actions et contrôles fonctionnels dans le mode connecté. Référence personnelle commune aux poches, forme LV/FR/ES/DE/IT/BE/CH avec **clé invalide 00**, explicitement fictive et non routable.
- **Opérations** : virements clients, retraits internes et virements admin exécutés sans approbation préalable, soldes recalculés et partie double ; suspension = blocage du compte concerné ; annulation = contre-écriture, refus si fonds indisponibles. Saisie extérieure vers client possible manuellement, origine déclarée et non certifiée. Aucun ordre bancaire externe.
- **Trésorerie** : quatre poches EUR/CHF/USD/CAD ; initialisation volontaire unique à 100 millions chacune et apports manuels propriétaires. Origine manuelle affichée/auditée : **pas une preuve de fonds bancaires réels**. Aucun crédit automatique n’est ajouté par la migration.

Le pont utilise `CLIENT_PORTAL_SERVER_KEY` **exclusivement serveur**, activé par `ADMIN_CLIENT_BRIDGE_ENABLED`, avec habilitation staff explicite et identité admin vérifiée. Le propriétaire a choisi le mot de passe seul pour ce pont; les exigences AAL2 côté client et registre de groupe restent distinctes. Les clients gardent leur clé publishable et ne peuvent appeler aucune RPC admin. Les vues/actions client refusent une base ne déclarant pas la version 9. Aucun secret n’est à communiquer dans le chat.

Voir **[architecture, migration, activation et recette du registre intégré](docs/integrated-platform.md)**. Les vues administrateur nécessitent une connexion réelle autorisée, la configuration et la recette fournisseur ; aucun accès administrateur de démonstration n’est proposé.


## Cartes, crédits, Resend et documents — version 4

Menus admin/client raccordés : fiches cartes nominatives avec émetteur déclaré et quatre derniers chiffres (aucune émission/PAN/CVV), demandes de crédit avec montant retenu et décision immuable sans décaissement, notices de frais **rouges** visibles au client. Catalogue de **25 événements**, cases espace client/email indépendantes réservées au propriétaire et suivi de file.

Transport REST Resend exclusivement serveur, désactivé par défaut. Documents authentifiés PDF/PNG/JPEG jusqu’à 3 Mio : consentement, scanner obligatoire puis pièce jointe vers boîte privée fixe ; aucune conservation du binaire dans la plateforme, **noms seuls** côté admin. Public `/demande` inchangé/local, démos synthétiques et lecture seule.

**Migration CLIENT 004 obligatoire après 002/003**. Aucun domaine, clé, destinataire, scanner, planificateur, fournisseur ou déploiement distant n’est configuré automatiquement. Accepté par l’API ≠ livré/lu. Voir **[configuration production, sécurité, limites et recette](docs/communications.md)** et `.env.example`. Les paragraphes historiques concernant les brouillons, cartes non raccordées ou absence de documents décrivent l’ancien registre ; le présent périmètre v4 fait foi pour le pont intégré.


## Retrait vers un compte bancaire externe — version 5 (règle actuelle)

Le menu client **Retraits** recueille nom et prénoms, adresse, email, téléphone, IBAN externe, BIC/SWIFT, nom/adresse de la banque, montant et motif. Le **solde restant estimé** est calculé en direct puis recalculé sur le serveur, après déduction des réservations existantes. IBAN et BIC contrôlés en format/clé, sans certification de compte bancaire.

Une demande réserve le montant sans débiter le solde comptable ni créditer la trésorerie. Rejet/annulation libèrent la réservation. Aucun prestataire bancaire n’étant raccordé, l’admin peut seulement consigner un paiement effectué et vérifié hors plateforme avec référence et confirmation explicites ; écriture vers une contrepartie extérieure, jamais preuve de paiement. Les anciens retraits vers trésorerie restent historiques. Ce comportement remplace les mentions historiques de retrait interne autonome ci-dessus.

**Migration CLIENT 005 obligatoire après 002/003/004**, code/guards v5. Détails : [retraits externes, données privées et recette](docs/external-withdrawals.md). Les migrations et paiements distants ne sont pas exécutés par le déploiement du code.


## Photo privée et dossier KYC dans Sécurité — version 6 (règle actuelle)

**Mon profil** : photo JPEG/PNG ≤2 Mio, réencodée en WebP ≤128 Kio sans EXIF/GPS et conservée uniquement en version privée réduite dans PostgreSQL ; affichage dans le profil/l’entête via une route authentifiée sans cache, ajout/remplacement/suppression, pas de biométrie.

**Sécurité** : trois pièces obligatoires (identité, lettre d’acceptation de crédit, contrat de prêt d’une structure partenaire), PDF/PNG/JPEG et 3 Mio au total. Accessible aux profils pending avec AAL2. Scanner obligatoire, puis un email direct avec les trois pièces vers la boîte privée configurée. Pas de binaire KYC conservé dans la plateforme. Dossier en attente dans **Admin > Clients**, noms seuls des fichiers, décision manuelle du propriétaire auditée ; activation du compte séparée, interdite sans le dernier dossier approuvé correspondant au profil. Aucun contrôle réglementaire certifié, partenaire ou paiement n’est attesté.

**Migration CLIENT 006 après 002–005 obligatoire**. Flags séparés `CLIENT_AVATAR_UPLOAD_ENABLED` / `CLIENT_KYC_UPLOAD_ENABLED`, désactivés par défaut ; réutilisation Resend/destinataire/scanner serveur existants pour les pièces. Les descriptions historiques d’absence de photo ou de KYC documentaire sont remplacées par ce périmètre. Voir **[activation, limites, confidentialité et recette](docs/client-verification.md)**. Aucun email réel, configuration fournisseur ou déploiement distant n’est impliqué par un push.

## Suivi administratif des retraits — version 9

Dans **Retraits** et **Messages**, le client peut ouvrir une fenêtre avec progression animée, motif, notice rouge et discussion privée. L’administration définit de 1 à 8 étapes croissantes (1–99 %), réservées aux administrateurs habilités, peut modifier les paliers non confirmés, puis émet les codes sans date d’expiration et à usage unique par email confirmé ou espace privé. Le dernier code mène à **100 % — Suivi administratif terminé**, sans mouvement de fonds. La consignation distincte d’un paiement réel vérifié hors plateforme permet seule d’afficher le délai indicatif de 1 à 5 jours ouvrés.

**Activation :** migrations `202611300007_withdrawal_tracking.sql` puis `202611300008_private_withdrawal_steps.sql` et `202611300009_withdrawal_management.sql` après 002–006, `WITHDRAWAL_TRACKING_ENABLED=true` et secret serveur dédié `WITHDRAWAL_CODE_SECRET` (≥32 caractères aléatoires), pont et portail existants activés. Resend reste nécessaire pour le canal email. Voir [déploiement, sécurité et recette](docs/withdrawal-tracking.md). Aucun déploiement distant ni email réel n’est effectué par l’ajout de ce code.

## Raccordement Bolt et administrateur officiel

L’adresse administrateur officielle est **contact@helvetiaflow.com**. Elle est renseignée dans `.env.example` ; aucun compte ni mot de passe n’est créé automatiquement. Utiliser les variables `BOLT_*` côté serveur (ou leurs anciens alias, sans valeurs contradictoires), deux projets d’identité distincts, et suivre [la procédure Bolt](docs/bolt-database.md). `npm run db:check-config` charge `.env.local` et contrôle la configuration hors ligne ; `npm run db:probe:bolt` effectue uniquement des lectures API, sans certifier les migrations ni les droits. Aucun raccordement distant n’est affirmé sans ces vérifications.

## Resend — prêt au raccordement

Profil expéditeur et réponse préparé : **contact@helvetiaflow.com**. Les envois restent désactivés (`RESEND_DELIVERY_ENABLED=false`) même si une clé est ajoutée. Diagnostic sans réseau ni envoi : `npm run mail:check-config`. Il reste à connecter le compte, vérifier le domaine DNS et renseigner la clé dans les secrets Next.js, puis recetter avant activation explicite. Aucun compte, domaine ni SMTP Auth n’est configuré à distance. Voir [la procédure Resend](docs/resend-setup.md).
