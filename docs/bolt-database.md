# Installer une base Bolt neuve pour HelvetiaFlow

## État réel du livrable

Le dépôt contient un **kit d’installation préparé et testé localement**, pas une base Bolt provisionnée. Depuis cette session, aucun accès au projet Bolt ni outil d’exécution SQL Bolt n’est disponible. Aucune base distante, identité, variable privée ou clé n’a donc été créée ou modifiée.

Choix retenu : **Bolt Database**, installation neuve. Aucun passage automatique à une base Supabase personnelle. Les noms historiques `*_SUPABASE_*` désignent le contrat API attendu par le SDK actuel ; ils ne changent pas automatiquement le fournisseur choisi.

**Condition de compatibilité :** le code Next.js utilise PostgreSQL, des RPC PostgREST, les API Auth compatibles avec `@supabase/ssr`, PKCE, les invitations, la récupération et TOTP/MFA. Une base PostgreSQL seule ne suffit pas. Le kit refuse une base ne possédant pas les objets Auth/MFA et rôles nécessaires, mais ce contrôle SQL ne prouve pas la présence ni le fonctionnement de toutes les API.

Si Bolt ne donne pas accès à ces fonctions, aux migrations nécessaires ou à deux projets d’identité distincts, **arrêter et documenter le blocage**. Ne pas fabriquer `auth.users`, `auth.jwt()` ou `auth.uid()`, simuler MFA, désactiver les contrôles ni déclarer le site opérationnel. Une adaptation d’architecture séparée serait alors nécessaire.

## 1. Architecture à respecter

| Cible | Rôle | Installation |
| --- | --- | --- |
| ADMIN | Authentification administrateur privée ; registre de groupe optionnel | Migration 001 |
| CLIENT | Authentification client ; comptes, registre interne, documents, KYC, suivi, rôles du pont | Migrations 002 → 012 |

Ces cibles doivent être **deux projets d’identité distincts**, pas seulement deux noms de schéma dans une même base. Le code refuse une URL Auth identique pour les deux espaces. Si le projet Bolt principal utilise une base CLIENT, la seconde identité ADMIN doit être fournie par un autre projet compatible, si Bolt permet cette connexion depuis le serveur Next.js. Cette possibilité reste à confirmer dans le compte Bolt concerné.

Le projet ADMIN ne doit jamais accepter l’inscription publique. Le pont serveur dispose d’une clé élevée du projet CLIENT, revérifie l’identité ADMIN par mot de passe et allowlist d’emails, puis vérifie le rôle dans `client_private.staff`. Par choix explicite du propriétaire (16 décembre 2026), le pont de gestion des clients utilise le mot de passe seul : `aal2` n’y est pas exigé. Le changement de mot de passe admin reste protégé par `aal2`. La clé reste strictement côté serveur et l’identité doit être confirmée et allowlistée. Aucun rapprochement par email ne remplace la relation explicite `admin_subject`.

## 2. Générer les fichiers dans le terminal Bolt

Importer/synchroniser **la branche `arena/4e037cef-bkloan`**, utiliser Node 22, puis :

```sh
npm ci
npm run db:prepare:bolt
```

Fichiers générés localement, exclus de Git :

```text
.cache/bolt-database/admin-preflight.sql
.cache/bolt-database/admin-install.sql
.cache/bolt-database/admin-verify.sql
.cache/bolt-database/client-preflight.sql
.cache/bolt-database/client-install.sql
.cache/bolt-database/client-verify.sql
.cache/bolt-database/manifest.json
.cache/bolt-database/LIRE-AVANT-INSTALLATION.md
```

Le manifeste contient les noms et SHA-256 des migrations canoniques. Ne pas modifier les SQL générés : corriger les sources puis régénérer. Aucune connexion distante n’est effectuée par cette commande.

Chaque installateur :
- vérifie PostgreSQL 15+, les rôles `anon`, `authenticated`, `service_role` et les objets Auth/MFA requis ;
- refuse la présence d’un schéma applicatif ou de fonctions applicatives existantes ;
- prend un verrou transactionnel et applique toutes les migrations de la cible **dans une seule transaction** ;
- enregistre les empreintes dans une table privée `installation_migrations` ;
- vérifie RLS, absence de droits directs des rôles publics sur les tables privées, absence d’EXECUTE public sur les fonctions privées et RPC applicatives anonymes, version client 9, présence de la migration 010 et capacités optionnelles de cartes des migrations 011 et 012 ;
- ne crée aucun utilisateur, rôle propriétaire applicatif, crédit, solde initial, paiement, bucket public ni service Auth factice.

Le refus de rejeu est volontaire : ce kit n’est **pas** un outil de mise à niveau d’une base existante.

## 3. Appliquer avec l’outil de base de données autorisé dans Bolt

1. Vérifier dans Bolt que les deux cibles existent, sont distinctes et ne contiennent aucune installation métier à conserver.
2. Faire identifier par l’agent Bolt les API et mécanismes Auth/MFA disponibles, les droits de migration et l’environnement serveur Next.js. Ne pas supposer qu’un accès SQL ou une clé élevée est disponible parce que le panneau de base existe.
3. Faire exécuter les fichiers `admin-preflight.sql` / `client-preflight.sql` sur leurs cibles respectives pour vérifier sans écriture les prérequis. Si les prérequis passent, faire exécuter `admin-install.sql` sur **ADMIN seulement**, puis `client-install.sql` sur **CLIENT seulement**, avec l’outil de migration autorisé par Bolt et des droits de propriétaire. Utiliser les fichiers complets, pas des fragments ni une exécution instruction par instruction avec validation automatique.
4. En cas d’erreur : arrêter. La transaction doit être annulée ; si la même session SQL reste ouverte, faire `ROLLBACK`. Ne pas continuer avec des migrations partiellement appliquées ni supprimer les contrôles.
5. Exécuter les fichiers `*-verify.sql` sur leur cible. Ils n’altèrent pas les données et ne révèlent ni clients ni secrets. Attendre `database_catalog_checks_passed` pour chaque cible. Cette vérification n’est pas une recette Auth/API.

**Ne pas lancer `supabase db push` sur le dossier par défaut** : `supabase/migrations` contient uniquement la cible ADMIN. Les migrations CLIENT sont volontairement séparées. Le kit fournit un SQL composé de sources existantes ; il ne falsifie pas l’historique du gestionnaire de migrations de Bolt. Consigner dans Bolt le fichier appliqué et son résultat. Les futures mises à niveau devront respecter le suivi de migrations réellement utilisé par la plateforme.

## 4. Authentification et premier propriétaire

À effectuer dans les réglages privés des projets, pas en modifiant des lignes Auth à la main :

1. ADMIN : désactiver l’inscription publique ; créer/inviter **contact@helvetiaflow.com** par le canal officiel et confirmer l’email. Le mot de passe seul est utilisé pour l’administration selon le choix du propriétaire ; TOTP reste facultatif.
2. CLIENT : imposer la confirmation email. Laisser l’inscription publique désactivée au début. Si elle est activée ensuite, configurer Turnstile natif côté fournisseur et sa clé de site côté application ; contrôler les limites d’envoi et la protection anti-abus.
3. Définir la véritable origine HTTPS du site et les retours autorisés exacts :
   - `/admin/auth/retour` ;
   - `/espace-client/auth/retour` ;
   - `/espace-client/auth/retour?flow=recovery` selon les règles d’allowlist du fournisseur.
   Valider les liens email depuis le même navigateur, notamment PKCE et les invitations.
4. Relever **en privé** l’UUID confirmé de l’identité ADMIN. Sur CLIENT, utiliser le modèle `supabase/platform-staff.example.sql` avec cet UUID vérifié pour le premier `owner`. Ne pas utiliser un UUID client ni faire confiance à une métadonnée `role`. Ne jamais commiter le modèle rempli.
5. Pour le registre de groupe optionnel, suivre `supabase/bootstrap.example.sql` sur ADMIN avec deux identités confirmées distinctes. Ce modèle ne doit pas être exécuté sans ces identités. Il ne finance aucun compte.
6. **Ne pas exécuter** `supabase/client-bootstrap.example.sql` : ce modèle historique ne concerne que la migration 002 isolée. Avec 003 → 010, les profils et quatre poches sont provisionnés par trigger, restent `pending`/KYC `pending` et à zéro. L’activation reste une décision manuelle.

## 5. Variables serveur Next.js

Utiliser `.env.example` comme inventaire. Saisir les valeurs uniquement dans l’environnement privé du serveur qui exécute **Next.js**. Ne pas coller de clés privées dans le chat, le dépôt ou des variables `NEXT_PUBLIC_*` / `VITE_*`.

Les secrets des fonctions serveur Bolt ne sont pas nécessairement injectés dans le processus Next.js : vérifier leur portée. Une valeur présente uniquement dans une fonction Edge ne configure pas automatiquement les Server Actions de cette application.

| Variables | Valeur attendue |
| --- | --- |
| `BOLT_ADMIN_API_URL`, `BOLT_ADMIN_PUBLISHABLE_KEY` | API Auth compatible ADMIN et clé publiable/anon, jamais clé élevée |
| `BOLT_CLIENT_API_URL`, `BOLT_CLIENT_PUBLISHABLE_KEY` | API compatible CLIENT distincte et clé publiable/anon |
| `ADMIN_SITE_URL`, `CLIENT_SITE_URL` | Origine HTTPS réelle de l’application, sans chemin ni query |
| `ADMIN_ALLOWED_EMAILS` | `contact@helvetiaflow.com` obligatoire ; autres identités réelles autorisées seulement si nécessaires (validateur distinct), aucun joker ni adresse de démonstration |
| `BOLT_CLIENT_SERVER_KEY` | Clé serveur élevée CLIENT, privée, uniquement utilisée côté serveur |
| `CLIENT_PORTAL_ENABLED`, `ADMIN_CLIENT_BRIDGE_ENABLED` | `true` seulement après installation et provisionnement du propriétaire |
| `GROUP_FINANCE_ENABLED` | `true` uniquement si le registre optionnel est provisionné |
| `CLIENT_SIGNUP_ENABLED` | `false` initialement ; activer après confirmation/CAPTCHA vérifiés |
| `WITHDRAWAL_TRACKING_ENABLED`, `WITHDRAWAL_CODE_SECRET` | Opt-in explicite et secret cryptographique distinct d’au moins 32 caractères |

Pour générer un secret localement dans un terminal privé : `openssl rand -hex 32`. Le transférer directement au gestionnaire de secrets puis éviter de conserver une copie dans les journaux. Les codes administratifs restent sans expiration selon le choix métier, à cinq essais ; ils ne sont pas une autorisation bancaire.

Laisser désactivés au départ : `RESEND_DELIVERY_ENABLED`, `DOCUMENTS_UPLOAD_ENABLED`, `CLIENT_KYC_UPLOAD_ENABLED`, `CLIENT_AVATAR_UPLOAD_ENABLED`. Leurs tables sont installées, mais scanner, destinataire, clés email, confidentialité et conservation doivent être validés séparément. L’installation SQL ne crée ni compte Resend, ni scanner, ni planificateur de notifications.

Les noms historiques `ADMIN_SUPABASE_URL`, `ADMIN_SUPABASE_PUBLISHABLE_KEY`, `CLIENT_SUPABASE_URL`, `CLIENT_SUPABASE_PUBLISHABLE_KEY` et `CLIENT_PORTAL_SERVER_KEY` restent acceptés comme alias des cinq variables Bolt correspondantes. Laisser les anciens champs vides si les nouveaux sont utilisés. Des valeurs contradictoires verrouillent les accès ; les URL égales à une barre finale près ne sont pas un conflit. Une URL PostgreSQL n’est pas une URL API Auth. Aucun nom d’environnement ne prouve la compatibilité réelle du fournisseur.

Diagnostic local sans réseau et sans impression des valeurs (Node 22 ; `.env.local` chargé automatiquement s’il existe, environnement du processus prioritaire) :

```sh
npm run db:check-config
# Ensuite, lecture seule des API distantes configurées, sans création ni connexion utilisateur :
npm run db:probe:bolt
```

Le premier code de sortie est 1 tant qu’un prérequis est manquant, y compris les opt-ins. Un résultat favorable signifie **syntaxe et opt-ins cohérents**, pas clés authentifiées, droits distants validés ou base accessible. Le probe peut être lancé avant activation du portail/pont : il exige les API, clés et allowlist valides, refuse les redirections et n’émet que des GET (Auth settings et description OpenAPI/RPC). Il vérifie l’inscription ADMIN fermée et la confirmation email ; il ne lit pas les données clients, n’exécute aucune RPC et ne crée aucune identité. Un échec réseau donne `unavailable`, sans imprimer de réponse ni secret. `remoteDatabaseCertified` reste toujours `false` : il faut encore les vérifications SQL et la recette MFA/permissions. Relancer/redéployer Next.js après configuration.

L’adresse officielle dans le code ou l’allowlist **ne crée pas de compte ni de mot de passe** et ne confère aucun rôle en base. La visite publique administrateur est supprimée ; aucun profil local ne permet d’entrer dans les vues administrateur. La démonstration client reste indépendante. Si des comptes de test existent déjà à distance, les inventorier dans la console privée puis les désactiver/supprimer manuellement après contrôle des dépendances ; aucune suppression distante n’a été exécutée ici. Les adresses réservées des tests automatisés restent isolées, afin qu’aucun test n’envoie de message à l’adresse officielle.

## 6. Recette obligatoire avant ouverture

- Aucun accès anonyme aux RPC privés ou aux tables ; compte client A incapable de consulter/modifier B.
- Première inscription : email confirmé, consultation seulement, KYC pending, quatre poches à zéro, aucun rôle staff attribué par les métadonnées.
- Administrateur non autorisé refusé ; propriétaire reconnu par identité allowlistée et rôle staff ; administration acceptée sans MFA selon la politique choisie ; rôles opérateur/auditeur respectés.
- Parcours connexion par mot de passe, invitation, récupération et déconnexion à recetter sur les vraies API. TOTP reste disponible mais n’est pas exigé pour l’administration. Contrôler aussi les quotas, les alertes et les paramètres de session.
- Version RPC `schema_version = 9`, migrations 010, 011 et 012 enregistrées. Références internes aléatoires à clé volontairement invalide `00`, jamais présentées comme comptes bancaires réels.
- Dépôt sans crédit avant approbation, blocage des sorties d’un compte bloqué, partie double et idempotence, impossibilité de réécrire l’historique.
- Aucun crédit initial automatique. Tout montant initial saisi plus tard doit être explicite, interne et audité, jamais déclaré comme avoir bancaire vérifié.
- `/demande` demeure un formulaire local : pas de table de soumissions, collecte silencieuse, stockage persistant ou envoi automatique.
- Définir sauvegarde, conservation et restauration selon les fonctions réellement disponibles dans Bolt ; ne pas supposer qu’une restauration du code restaure les données.

Tests locaux du kit : `npm run db:test:bolt` (8 tests). Les tests PostgreSQL embarqués simulent le contrat Auth exclusivement dans la recette, jamais dans les SQL d’installation. Ils couvrent installation complète des deux cibles, permissions, absence de fonds/utilisateurs automatiques, profil pending, refus de rejeu, incompatibilité, rollback complet et diagnostic expurgé. Deux tests supplémentaires vérifient le rejet des dérives RLS et des droits EXECUTE accidentels, sur ADMIN comme sur CLIENT.

## 7. Message à donner à l’agent du projet Bolt

```text
Sur la branche arena/4e037cef-bkloan, préparer l’installation neuve Bolt Database
avec docs/bolt-database.md. Exécuter npm run db:prepare:bolt.
Avant toute écriture, identifier les capacités SQL, RPC, Auth/PKCE/invitations/TOTP,
les deux projets d’identité ADMIN et CLIENT distincts et la portée des secrets
pour le serveur Next.js. Si une capacité manque, arrêter et expliquer le blocage.
Ne pas remplacer la base Bolt par Supabase sans accord. Ne pas fusionner les
identités, créer de faux objets Auth ou désactiver RLS/MFA.
Une fois les cibles confirmées vides et compatibles, appliquer chaque installateur
complet sur sa cible avec l’outil de migration autorisé, puis ses vérifications.
Guider le propriétaire pour les réglages Auth, l’UUID staff vérifié et les variables
privées, sans lui demander de secrets dans le chat. Ne pas créer de fonds ni
modifier le design ou le formulaire public local. Fournir les résultats réels et
les blocages ; ne pas annoncer une installation distante si seul le kit est généré.
```

Documentation fournisseur à consulter pour les capacités actuelles :
- [Base et authentification Bolt](https://support.bolt.new/integrations/supabase) : distinction Bolt Database / base Supabase personnelle et limites des changements de fournisseur.
- [Secrets Bolt](https://support.bolt.new/bolt-cloud/database/secrets) : portée des secrets des fonctions serveur.

Ces pages ne garantissent pas la compatibilité de toutes les API de cette application ni la disponibilité de deux projets d’identité connectables dans le compte utilisé. L’installation distante reste à effectuer et à vérifier dans Bolt.


## État de la vérification sur la branche restaurée

Voir [l’audit actualisé](audit-site-current.md). Le kit a été généré et exécuté sur PostgreSQL embarqué avec Auth simulé uniquement pour les tests. Le diagnostic de l’environnement de cette session reste bloqué : les URL, clés et opt-ins nécessaires à une connexion distante ne sont pas configurés. Aucun accès au compte Bolt ni installation distante n’a été effectué. L’absence de configuration ici ne prouve pas l’absence d’une base dans le compte Bolt.

Le retour à la base `eb9f963` reste la référence de conception. Les évolutions ultérieures demandées comprennent les langues FR/EN/DE/ES et les migrations `202611300011_client_card_association.sql` et `202611300012_fictional_cards.sql` pour les cartes et leurs aperçus client/admin. Ces migrations sont propres à cette fonctionnalité et ne réintroduisent aucune intégration précédemment annulée. Le contrat RPC de base reste v9 ; les capacités `self_card_association` et `self_fictional_cards` indiquent la disponibilité de l’association masquée et du nouveau formulaire de cartes de simulation. Voir [le périmètre et la recette des cartes](client-cards.md).

## Vérification locale du raccordement préparé — 30 novembre 2026

- Suite complète : **267 tests réussis**, dont 7 tests dédiés aux alias Bolt, conflits, adresse officielle et probe sans écriture.
- TypeScript et build de production réussis.
- Parcours navigateur FR/EN/DE/ES réussis. La visite administrateur contrôlée lors de cette recette initiale a été supprimée depuis : ses anciennes routes renvoient désormais 404.
- Environnement sans paramètres privés Bolt : diagnostics bloqués comme attendu, aucune requête distante émise, aucune migration ni suppression distante effectuée.
