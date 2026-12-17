# Module d’administration réutilisable

## État et périmètre

Routes : `/admin`, `/admin/connexion`, `/admin/mot-de-passe-oublie`, `/admin/reinitialisation`, `/admin/auth/retour`, puis rubriques `demandes`, `clients`, `contenus`, `documents`, `parametres`.

C’est un **module à connecter**, pas un compte de démonstration. Sans service d’identité et liste d’emails autorisés, l’accès reste verrouillé. Aucun mot de passe ou compte par défaut, aucun contournement de sécurité pour l’aperçu. Le bon fonctionnement contre un vrai projet Supabase et son service d’email devra être validé après configuration.

- Identité : email/mot de passe et récupération gérés par **Supabase Auth**, sans table de mots de passe dans l’application.
- Autorisation : adresse confirmée **et** présence exacte dans `ADMIN_ALLOWED_EMAILS`, vérifiées côté serveur avec `getUser()`. Les métadonnées de profil modifiables par un utilisateur ne donnent aucun droit.
- Le fournisseur conserve nécessairement les comptes administrateurs, mots de passe hachés, sessions et événements techniques. Cette conservation distincte est nécessaire à l’authentification et ne change pas le fonctionnement local des formulaires publics.
- Les formulaires publics ne transmettent toujours rien à l’administration. La rubrique demandes publiques reste non connectée. Un registre privé optionnel, activé séparément après migration et habilitation, gère maintenant les profils et opérations saisis par les collaborateurs ; sans source, les compteurs sont « — », pas des volumes inventés.
- Les contenus sont inventoriés en lecture seule depuis le code. Les documents ouvrent leurs générateurs publics, sans archive des téléchargements.
- Les paramètres permettent de préparer et exporter **localement** un JSON d’identité publique. L’export ne publie rien et ne contient aucun secret. Aucun bouton ne prétend sauvegarder un contenu sans adaptateur connecté.

## Configuration du service d’identité

1. Créer ou choisir un projet Supabase dédié/autorisé pour les comptes administrateurs. Configurer la région, les conditions de traitement, la conservation des journaux et les accès de l’équipe en fonction de vos obligations. Aucune table métier ni synchronisation des formulaires n’est requise.
2. Activer le fournisseur email/mot de passe. **Désactiver l’inscription publique**. Créer ou inviter les comptes administrateurs depuis l’interface sécurisée du fournisseur ; confirmer leurs emails par la procédure officielle. Ne jamais envoyer de mot de passe dans la conversation, un commit ou un journal.
3. Configurer une politique de mots de passe robuste, les protections et limites de débit Auth, un SMTP de production et les alertes adaptées. Tester la délivrabilité et les quotas. L’application ne fournit pas de limiteur distribué autonome : les protections contre la force brute et l’abus d’envoi d’emails doivent être vérifiées chez le fournisseur. Pour une exposition sensible, ajouter une protection anti-abus/WAF et envisager une étape MFA avant ouverture ; aucun MFA n’est implémenté par cette première version.
4. Dans Auth > URL Configuration, renseigner l’origine HTTPS de déploiement et autoriser **exactement** `<origine>/admin/auth/retour`. Conserver le flux email de récupération compatible PKCE/code du SDK. Le lien doit être demandé et ouvert dans le même navigateur, car son vérificateur est dans un cookie HttpOnly. Ne pas autoriser des redirections génériques avec wildcard en production.
5. Copier `.env.example` vers `.env.local` pour le développement, ou configurer les variables de l’environnement Vercel. Les laisser hors Git. Ne pas utiliser le préfixe `NEXT_PUBLIC_` pour ces réglages.
6. Renseigner `ADMIN_SUPABASE_URL` et `ADMIN_SUPABASE_PUBLISHABLE_KEY` (clé **publishable**, ou ancienne clé **anon** uniquement). Une clé `service_role` ou `sb_secret_` est refusée pour **cette configuration Auth ADMIN**. Le pont facultatif du registre CLIENT utilise une autre variable privilégiée strictement serveur ; voir `integrated-platform.md`.
7. Définir `ADMIN_SITE_URL` : origine HTTPS canonique, sans chemin, paramètres ou identifiants. HTTP localhost n’est accepté qu’en développement. Chaque environnement de Preview doit avoir ses propres réglages explicites si sa connexion doit fonctionner.
8. Définir `ADMIN_ALLOWED_EMAILS` : adresses administrateur exactes séparées par des virgules. Les jokers ne sont pas admis. Retirer une adresse retire ses droits lors de la prochaine vérification serveur, même si sa session Auth existe encore.
9. Redémarrer/redéployer, puis effectuer les tests de recette ci-dessous. Les clés ne doivent jamais être saisies dans le formulaire de paramètres public/exporté.

### Cookies et sessions

Cookies host-only, **HttpOnly**, SameSite=Lax, Secure en HTTPS, chemin `/admin`, durée maximale configurée de 8 heures pour chaque écriture, éventuellement plus courte selon le fournisseur. Le renouvellement peut prolonger une session active : ce n’est pas une durée absolue garantie de 8 heures. Les jetons ne sont jamais écrits par le code du navigateur dans localStorage/sessionStorage.

`proxy.ts` renouvelle les cookies de session, interdit la mise en cache et l’indexation, refuse l’intégration en iframe et limite les formulaires à la même origine. **Le proxy n’est pas une barrière d’autorisation suffisante à lui seul** : le layout protégé, chaque lecture métier et chaque mutation sensible vérifient l’identité côté serveur. Les Server Actions bénéficient du contrôle d’origine de Next.js ; ne pas le désactiver pour contourner une erreur de déploiement.

La déconnexion efface les cookies de cette administration même si le fournisseur est indisponible. Une révocation globale de refresh tokens ne garantit pas l’invalidation instantanée d’un access token déjà délivré ; configurer une durée de jeton adaptée chez le fournisseur. Les réponses d’authentification sont génériques et n’affichent ni jeton, ni mot de passe, ni détail interne de l’erreur fournisseur.

## Réutilisation dans un projet similaire

Le module est conçu pour **Next.js App Router / React**, pas comme un plugin universel tous frameworks.

- `lib/admin/config.ts` : nom, couleur d’accent, liens et navigation. Le nom initial est pris dans `lib/brand.ts` ; remplacer ce lien pour un autre projet.
- `components/admin/` : coque responsive, vues et formulaires.
- `lib/admin/adapter.ts` : contrat `AdminDataAdapter` et accès aux données protégé. Remplacer l’adaptateur local par un CMS/CRM autorisé, sans retirer `requireAdmin()`. Ajouter chaque mutation dans une Server Action gardée côté serveur ; une simple vérification visuelle dans le menu ne suffit pas.
- `lib/admin/auth*.ts`, `security.ts`, `actions.ts` : adaptateur d’identité et contrôles serveur. Un autre fournisseur peut être branché en conservant le contrat d’autorisation, les protections et les tests.
- `app/admin/` : routes et layouts séparés du site public et de l’espace client.
- `proxy.ts` : à fusionner avec le proxy du projet receveur, sans remplacer silencieusement ses propres règles.

Dépendances : `@supabase/ssr`, `@supabase/supabase-js`, `server-only` et les dépendances React/Next/Tailwind du projet. Les composants utilisent des SVG locaux, aucune bibliothèque d’icônes distante et aucun suivi analytique ajouté.

## Recette obligatoire avant ouverture réelle

- Configuration absente : formulaires de connexion désactivés, accès direct à toutes les pages privées redirigé, aucune donnée privée dans le HTML/RSC.
- Identifiants invalides, utilisateur non confirmé, compte non autorisé ou fournisseur indisponible : refus.
- Compte confirmé autorisé : connexion, navigation, déconnexion et absence d’accès après déconnexion.
- Retrait de la liste autorisée : refus dès la prochaine vérification serveur.
- Mots de passe oubliés : réponse générique, email réel reçu, callback PKCE autorisé, lien expiré/rejoué refusé, politique du mot de passe vérifiée, reconnexion après modification.
- Cookies Secure/HttpOnly/SameSite/path, en-têtes no-store/noindex et refus d’iframe ; origine étrangère sur une Server Action refusée.
- Mobile, navigation clavier, menu responsive et export JSON local ; aucun envoi ni stockage des demandes publiques.
- Vérifier les protections anti-abus, la configuration SMTP et le traitement des comptes administrateurs dans la documentation juridique avant commercialisation.

## Vérifications effectuées pendant l’implémentation

- Build de production et TypeScript réussis ; tests automatisés dans `tests/admin.test.ts` ajoutés à la suite du projet.
- Parcours navigateur sur le build de production **sans configuration** : accès direct aux rubriques et à la réinitialisation refusé, connexion/récupération désactivées, en-têtes de protection présents.
- Dans un processus de test isolé et arrêté après les essais, un **fournisseur d’identité simulé** a permis de vérifier le contrat : refus d’un mauvais mot de passe et d’un compte hors liste, session autorisée, cookies HttpOnly/Secure/scopés, navigation des six rubriques, menu mobile sans débordement, export JSON local, déconnexion, réponse de récupération générique et refus du callback invalide. Aucun mode de contournement ou compte de test n’a été ajouté à l’application.
- Ces essais **ne valident pas** un vrai compte Supabase, l’envoi d’un email, le callback de récupération réel, les limites de débit de votre fournisseur ou son déploiement en production. La recette réelle ci-dessus reste à effectuer après raccordement.

### Point d’entrée partagé avec les clients

La landing `/espace-client` propose désormais le formulaire admin intégré, sans inscription admin ni modification de l’allowlist. Les cookies restent limités à `/admin`, même lorsqu’ils sont créés depuis la landing. Le service d’identité des clients est distinct et ne doit pas partager le projet admin ; voir [le guide du portail](client-portal.md).

Les options d’écriture des cookies excluent le champ `name` réservé à la configuration du stockage SDK : chaque cookie de vérification PKCE ou fragment garde son nom propre dans Next.js. La connexion admin intégrée, l’isolation des cookies et la suite navigateur admin existante ont été revérifiées avec un fournisseur simulé ; les emails réels restent à valider.


### Registre privé du groupe et MFA

Le tableau de bord et les rubriques métiers peuvent utiliser le socle décrit dans [docs/group-finance.md](group-finance.md). Il ajoute sa migration PostgreSQL, ses rôles par espace, ses validations à deux personnes et ses contrôles MFA en base. Les données du groupe ne viennent pas des formulaires publics. Pour réutiliser cette partie, copier également `lib/group-finance/`, `components/group-finance/`, les actions/composants MFA et les migrations, puis refaire la recette des grants et habilitations dans le nouveau projet.

Le provisionnement des identités Auth reste opéré dans le fournisseur sécurisé. Le bootstrap de groupe n’invente aucun compte admin, email, mot de passe, membre financier ou solde. Le retrait de l’allowlist de l’application ne remplace pas la désactivation des habilitations PostgreSQL déjà accordées.

## Nouveau registre intégré

Après activation explicite du pont sécurisé, Demandes/Clients/Comptes/Opérations/Trésorerie consultent le registre CLIENT partagé avec son espace personnel. Ce n’est pas un partage de cookies ou de projets Auth. Activation, clé serveur, habilitations, règles et limites : `docs/integrated-platform.md`. Le formulaire public de financement reste non collecté.


## Mot de passe administrateur et MFA

Par décision explicite du propriétaire (16 décembre 2026), la connexion et la gestion des clients via le pont acceptent le mot de passe seul ; l’identité confirmée et allowlistée reste vérifiée côté serveur, et le rôle staff reste contrôlé pour le pont. Le changement du mot de passe admin demeure protégé par `aal2`. Les exigences MFA du portail client et du registre interne de groupe ne changent pas. Voir [la politique et les contrôles](security-hardening.md#2-gestion-client-du-pont-par-mot-de-passe-seul).
