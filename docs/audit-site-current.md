# Audit actualisé du site et préparation Bolt Database

> **Suivi :** les trois constats SEC-01, SEC-02 et SEC-03 ont depuis été traités dans le code. Voir [les correctifs, leur recette et leurs limites](security-hardening.md). Le texte ci-dessous reste l’instantané d’audit **avant** ce traitement (220 tests) ; la recette des correctifs comporte 236 tests. Les contrôles de production et l’installation Bolt distante restent à réaliser.

**Application examinée :** révision `8d427d36903819f37e95ba7eab559cc80fce037e`, dont le contenu est identique à `eb9f963` après le retour arrière demandé.  
**Branche :** `arena/4e037cef-bkloan`.  
**Périmètre :** audit local du code, des configurations, des migrations et dépendances, tests automatisés et vérifications HTTP/navigateur non intrusives. Les outils du kit Bolt sont renforcés dans cette livraison ; aucun comportement applicatif, marque, langue ou design n’est modifié.

## 1. Résultat principal

- **Base distante Bolt : non installée et non vérifiée depuis cette session.** Aucun accès direct au projet Bolt n’est disponible. Le kit n’est pas une base hébergée et sa génération ne réalise pas un provisionnement distant.
- **Kit Bolt : préparé, généré et validé localement.** Deux cibles d’identité distinctes ADMIN/CLIENT restent nécessaires avec l’architecture actuelle. Une simple base PostgreSQL sans API Auth/PKCE/TOTP et RPC compatibles ne suffit pas.
- **Contrôles locaux : 220 tests réussis, TypeScript et compilation réussis.** Les huit tests du kit comprennent installation complète, rollback, permissions et absence de fonds/administrateurs automatiques.
- **Dépendances : zéro vulnérabilité connue remontée par `npm audit` à l’exécution.** Ce résultat n’est pas une garantie d’absence de vulnérabilités inconnues.
- **Sécurité du site : des durcissements restent nécessaires avant ouverture sensible.** Aucun exploit critique ou élevé n’a été démontré dans ce périmètre ; aucune sécurité de production n’est certifiée.

L’audit historique [du 30 novembre](security-audit-2026-11-30.md) et ses preuves sont conservés. Les trois constats SEC ci-dessous ont été reproduits sur l’application restaurée ; ils ne sont pas considérés comme corrigés par le simple renforcement des outils SQL.

## 2. Base de données : ce qui est prêt et ce qui bloque

| Élément | État réel |
| --- | --- |
| ADMIN, migration 001 | Exécution locale sur PostgreSQL embarqué réussie |
| CLIENT, migrations 002 → 010 | Exécution locale dans une transaction unique réussie ; contrat RPC version 9 |
| Précontrôles SQL | Fichiers distincts `admin-preflight.sql` / `client-preflight.sql`, sans écriture ; refus de schémas métier existants et de contrats Auth/MFA incompatibles |
| RLS et accès aux tables privées | Contrôles catalogue et tests de permissions ; dérive détectée si RLS est désactivée ou si un accès direct est accordé |
| Exécution des fonctions | Vérification renforcée : refus des droits EXECUTE des rôles anon/authenticated sur les fonctions privées et des droits anonymes sur les RPC applicatives |
| Traçabilité | Noms et SHA-256 des migrations sources dans un manifeste et une table privée d’installation |
| Identités et fonds | Aucun utilisateur, owner applicatif, solde ou mouvement créé par l’installateur ; nouveaux profils pending/KYC pending et quatre poches à zéro après création Auth |
| Connexion depuis l’environnement actuel | **Bloquée** : configuration URL/API, clés, origine canonique, liste admin et opt-ins absents ou non activés selon le diagnostic hors ligne |
| Projet Bolt réel, capacités et permissions | **Non vérifiés** ; aucun SQL distant appliqué, aucune clé demandée dans le chat |

Les vérifications de droits portent sur le catalogue inspecté, pas sur une preuve d’isolement de toutes les API possibles. RLS ne suffit pas si une clé élevée fuit ou si une fonction privilégiée est mal autorisée. Les tests locaux simulent le contrat Auth pour exécuter les migrations ; ils ne créent aucun faux service Auth dans le kit.

### Procédure de mise en place distante

1. Synchroniser cette branche dans Bolt et lire [le guide complet](bolt-database.md).
2. Lancer `npm run db:prepare:bolt`. Le SQL, les vérifications, le manifeste et le mémo sont générés dans `.cache/bolt-database/`.
3. Dans Bolt, confirmer deux projets d’identité distincts compatibles avec l’application. Si cette architecture n’est pas réalisable dans le compte, arrêter et prévoir une adaptation explicite ; ne pas fusionner les identités ou désactiver MFA/RLS pour contourner le blocage.
4. Avec l’outil de base autorisé, exécuter les précontrôles sur la bonne cible, puis chaque installateur complet sur une base métier neuve. Ne pas utiliser ces fichiers pour mettre à niveau une base existante.
5. Exécuter les vérifications SQL, configurer Auth/MFA, le propriétaire vérifié et les variables privées du serveur Next.js. Les secrets de fonctions Edge ne sont pas nécessairement transmis au processus Next.js.
6. Recetter les vrais comptes A/B, les rôles, le MFA et les parcours d’invitation/récupération avant ouverture. Prévoir sauvegarde/restauration et journalisation.

Le diagnostic `npm run db:check-config` ne fait aucun appel réseau et ne révèle pas les valeurs. Son résultat actuel est bloqué ; cela n’établit pas l’absence d’une base dans votre compte Bolt, seulement l’absence de configuration exploitable ici.

**La migration 011 et les ajouts de l’autre branche ne sont pas réintroduits.** Les pièces KYC restent celles de la version restaurée. Aucune donnée métier distante n’a été modifiée.

## 3. Constats de sécurité confirmés

### SEC-01 — En-têtes HTTP incomplets — modéré, priorité P1

**Preuves :** `proxy.ts:16-21,45`, `next.config.ts`, [réponses HTTP locales](security-audit/local-evidence-8d427d3.json).

`/`, `/demande` et `/mentions-legales` ne reçoivent pas de CSP ni de `X-Content-Type-Options` ou `Referrer-Policy` applicatifs. Les pages privées disposent notamment de `no-store`, `no-referrer`, d’une restriction d’encadrement et d’une CSP partielle ; cette CSP ne limite pas les scripts par `script-src`/`default-src`. `X-Powered-By` reste présent sur les pages sondées.

**Impact :** moindre protection en profondeur face au clickjacking ou à une injection éventuelle, pas preuve de XSS. L’absence de protection locale ne prouve pas qu’un CDN n’ajoute rien en production.

**Action proposée :** socle global `nosniff`, politique de référent/permissions, encadrement adapté aux pages et suppression de l’identification serveur. Construire et tester une CSP complète d’abord en Report-Only avant application ; ne pas casser les scripts Next, les formulaires ni les aperçus. Vérifier HTTPS/HSTS sur le vrai domaine. Aucun de ces changements applicatifs n’a été appliqué dans cet audit.

### SEC-02 — Mot de passe administrateur sans contrôle MFA explicite dans l’action — modéré conditionnel, P1

**Preuves :** `lib/admin/actions.ts:51-61`, `lib/admin/auth.ts`, sonde avec fournisseur simulé. Le parcours client contient, lui, un contrôle d’assurance dans `lib/client/actions.ts:69-81`.

Une identité serveur autorisée est requise, puis l’action appelle `updateUser`. La sonde observe une vérification d’identité et un appel de modification, sans appel de vérification du niveau MFA.

**Constat historique SEC-02, désormais corrigé :** le changement du mot de passe administrateur exige `aal2` côté serveur. La décision distincte du 16 décembre 2026 n’autorise le mot de passe seul que pour le pont de gestion des clients (voir l’addendum ci-dessous). Aucun changement de mot de passe réel, contournement MFA distant ni accès financier n’a été démontré.

**Action proposée :** vérification d’assurance explicite, échec fermé, réauthentification appropriée et parcours de récupération testé sans exception de contournement.

### SEC-03 — Filtre PDF préliminaire contournable — faible avec scanner obligatoire, P2

**Preuves :** `lib/communications/documents.ts:7-10`, flux de scanner dans `lib/client-portal/document-actions.ts:25-30` et `lib/client-verification/actions.ts:27-29`.

La variante littérale contenant les noms actifs est refusée, mais leurs équivalents encodés dans un PDF synthétique passent l’heuristique. La validation locale ne doit donc pas être présentée comme un assainissement de PDF.

**Protection compensatoire :** scanner obligatoire, verdict positif lié au SHA-256 exact et refus si erreur ou indisponibilité. Aucun fichier de sonde n’a été ouvert, exécuté, envoyé ou transmis au scanner ; le scanner réel n’a pas été testé.

**Action proposée :** analyse structurelle/assainissement CDR si l’exigence est l’absence de contenu actif ; tests autorisés du scanner sur corpus inoffensif de variantes PDF. Ne pas se limiter à allonger l’expression régulière.

## 4. Risques et vérifications d’exploitation

- **Anti-abus (P1)** : connexion/récupération admin sans quota applicatif partagé visible ; protection dépendante d’Auth/CDN/WAF. CAPTCHA client conditionnel. Vérifier les quotas, tokens invalides/expirés/réutilisés, alertes et procédures de déblocage sur un environnement autorisé, sans rafales contre la production.
- **Pièces KYC et documents (P1 avant collecte)** : transit par scanner puis Resend vers une boîte fixe. L’absence d’archivage des octets dans la plateforme ne signifie pas l’absence de copies chez ces prestataires ou dans leurs sauvegardes. Vérifier nécessité, destinataire, accès, contrats, conservation et suppression. Ne pas activer ces flux par défaut.
- **Codes administratifs sans expiration (risque résiduel fonctionnel)** : durée illimitée conservée selon le choix métier, cinq essais et liaison demande/étape. Prévoir révocation/remplacement après incident. Ce suivi ne constitue pas une autorisation bancaire ni une preuve de paiement.
- **Callbacks Auth (défense en profondeur à revoir)** : les routes `app/admin/auth/retour/route.ts` et `app/espace-client/auth/retour/route.ts` utilisent l’origine de la requête comme repli quand la configuration canonique manque. Les chemins restent fixes et aucune session n’est accordée par ce repli. Préférer un refus explicite sans configuration ; aucune exploitation du routage/hôte en production n’a été démontrée.
- **Information légale et financière** : compléter et faire vérifier l’identité de l’exploitant, les droits sur la marque et les autorisations présentées avant exploitation. Cet audit technique n’atteste ni agrément, affiliation ni avoir bancaire réel. Les soldes et références du registre demeurent internes.

## 5. Contrôles réussis

| Contrôle | Résultat |
| --- | --- |
| TypeScript / compilation Next.js | Réussis |
| Suite complète | **220 tests réussis**, 0 échec, 0 ignoré |
| Kit Bolt ciblé | **8 tests réussis** : installation ADMIN/CLIENT, ordre, garde de rejeu, incompatibilité, rollback, profil pending, diagnostic expurgé et détection de dérives RLS/EXECUTE |
| npm audit | 0 vulnérabilité connue signalée pour l’arbre installé |
| HTTP local | Pages publiques disponibles ; page privée anonyme redirigée ; POST dispatch sans secret refusé en 401 |
| Navigateur, connexion et démos | Desktop/mobile, espaces désactivés sans fournisseur, sélecteur client/admin, recherche clavier, dialogue de suivi, mouvement réduit, pas d’erreur runtime |
| Grille du portail | Huit images locales chargées, légendes et liens conservés, mobile sans débordement, animation verticale et contenu accessible sans JS |
| Formulaire public / PDF | Validation, aperçu/modification, grâce de 36 mois au-dessus de 10 millions, téléchargement PDF, impression ; pas de stockage persistant des champs ni requête contenant les données ; rechargement effaçant la saisie |

Les garde-fous d’identité serveur, séparation ADMIN/CLIENT, clé élevée côté serveur, contrôle aal2 du pont, permissions SQL et équilibrage/idempotence du registre sont conservés. Aucun contrôle ne doit être interprété comme une connexion bancaire vérifiée.

## 6. Preuves et limites

- [Preuves HTTP et sondes de la révision restaurée](security-audit/local-evidence-8d427d3.json).
- [Résultat npm audit actualisé](security-audit/npm-audit-8d427d3.json).
- Reproduction : `node docs/security-audit/reproduce-local.cjs`, avec l’application locale sur 3000 ; aucun fournisseur réel utilisé par les sondes MFA/PDF.
- Recherche heuristique de secrets sur les fichiers suivis actuels : un résultat dans `tests/bolt-database.test.ts`, **vérifié comme chaîne synthétique de test**, non comme clé de production. Le classificateur automatique ne reconnaît pas ce libellé de placeholder. Aucun secret réel identifié par ces motifs limités ; historique complet, variables distantes, autres formats et clés génériques non couverts.

Non vérifiés : déploiement Bolt réel, domaine/TLS/CDN/WAF/HSTS, Auth/MFA/SMTP et scanner distants, RLS effective en production, secrets du compte, délivrabilité, contrats, journaux/alertes et restauration. Aucun test intrusif ni dossier client réel utilisé.

**Conclusion :** préparation et recette locale réalisées ; installation distante Bolt encore bloquée par l’accès et la configuration. L’audit identifie les actions à réaliser, sans les annoncer comme corrigées ni certifier la production.


## Addendum — politique admin mise à jour le 16 décembre 2026

Le propriétaire a explicitement choisi d’autoriser la gestion courante des clients avec le mot de passe seul. Le code du pont retire donc l’exigence `aal2`, tout en conservant l’identité ADMIN confirmée/allowlistée, sa revérification serveur, le rôle `client_private.staff`, la clé CLIENT uniquement côté serveur et l’activation explicite du pont. La garde `aal2` du changement de mot de passe administrateur reste en place, distinctement du pont; ce dernier contrôle conserve la revalidation d’identité, la longueur minimale, la confirmation et la révocation globale des sessions selon leurs parcours respectifs. Les exigences MFA du portail client et du registre groupe ne sont pas modifiées.

**Risque accepté :** un mot de passe ou une session ADMIN compromis peut suffire à gérer les clients. La configuration de production garde le pont fermé tant que sa clé serveur et son activation ne sont pas prêtes; cette modification de code ne signifie pas que l’administration CLIENT est déjà accessible en production. Les constats `aal2` du pont décrits dans le corps de cet audit sont historiques et supersédés par cet addendum.
