# Portail HelvetiaFlow : clients et équipes

## Périmètre livré

`/espace-client` remplace l’ancienne page d’attente : landing avec connexion intégrée, choix client/administration, inscription publique client, récupération du mot de passe et footer partagé avec la page d’accueil.

Le vocabulaire visuel reprend la référence fournie : cadres arrondis, grille de huit cellules (six services et deux photos), boutons à crochets, titres roulants au survol, cartes qui montent progressivement au défilement. **Le défilement est natif et vertical**, sans interception de la molette, déplacement latéral ou carrousel horizontal. L’effet épinglé fonctionne dès 1024 × 600, notamment sur les ordinateurs 1280 × 720 et 1366 × 768. Les cartes commencent à entrer avant l’épinglage, puis les suivantes remontent pendant la scène ; le mouvement est réversible au défilement. Sur les écrans plus petits ou plus courts, les cartes se révèlent verticalement à leur entrée dans le flux. Sans JavaScript ou avec réduction des mouvements, elles restent visibles dans le flux normal. Au focus clavier, toutes les cartes de la scène se stabilisent immédiatement sans changer la hauteur de la section ni sauter dans la page. Les photos européennes sont des illustrations générées, stockées localement et signalées comme telles. Polices locales : Schibsted Grotesk et JetBrains Mono (paquets Fontsource).

Les formulaires utilisent les Server Actions ; aucun jeton n’est placé dans localStorage/sessionStorage. La page `/espace-client/compte` ouvre désormais le portail privé de gestion : comptes internes, projection de mouvements autorisés, demandes soumises à contrôle, profil, support et sécurité TOTP. Voir **[périmètre exact, limites et activation métier](client-account.md)**. Aucune banque/carte/IBAN ni exécution de paiement externe. Les demandes publiques de `/demande` restent locales et ne sont pas liées aux comptes. La visite publique `/espace-client/demo` contient uniquement des exemples fictifs, séparés des sources privées.

## Isolation des identités

- Administration : projet Supabase privé existant, inscription publique désactivée, allowlist d’emails confirmés, cookies HttpOnly `/admin`.
- Clients : **autre projet Supabase**, inscription email activable, emails confirmés, cookies HttpOnly `/espace-client`.
- Le code refuse la configuration client si les deux origines Supabase sont identiques. Ne pas utiliser des domaines/alias différents vers un même projet : l’isolation doit être réelle.
- Un choix visuel « Administration » ne donne aucun droit. Ce formulaire réutilise l’action et les gardes admin existants ; même depuis la landing, ses cookies restent limités à `/admin`. Le formulaire de récupération admin renvoie vers sa route dédiée.
- Ni métadonnée de rôle fournie à l’inscription, ni inscription publique administrateur, ni clé privilégiée dans les parcours publics. Le pont admin facultatif utilise une capacité serveur séparée selon `integrated-platform.md`. Chaque page privée et chaque action sensible vérifie l’utilisateur auprès du fournisseur (`getUser()`).

## Activation — à réaliser par le propriétaire

La configuration est **désactivée par défaut**. Ne pas communiquer de secret dans le chat. Utiliser les réglages sécurisés de l’hébergeur et du fournisseur.

1. Créer le projet Supabase **clients**, choisir région, accès opérateurs et politiques de conservation appropriés. Activer Email/Password avec **confirmation obligatoire des emails** ; désactiver l’autoconfirmation. L’identité ne nécessite aucune table de mots de passe applicative. Le portail métier facultatif a sa migration CLIENT distincte ; voir `client-account.md`.
2. Configurer le SMTP de production, la délivrabilité, les quotas, les alertes, une politique de mots de passe d’au moins 12 caractères et les limites de débit Auth (création, connexion et récupération). Prévoir les procédures de suppression et de traitement des demandes de droits ; aucun bouton de suppression autonome n’est livré.
3. Créer un widget **Cloudflare Turnstile** autorisant précisément les domaines de déploiement. Dans les réglages Auth du projet Supabase **clients**, activer la **protection CAPTCHA native**, choisir Turnstile et y enregistrer la clé secrète correspondante. Le site ne reçoit que la clé publique.
   - Les jetons sont transmis dans les appels SDK `signUp`, `verifyOtp`, `resend`, `signInWithPassword` et `resetPasswordForEmail` : **Supabase vérifie le CAPTCHA côté serveur**. Le site ne le vérifie pas une seconde fois : un jeton Turnstile est à usage unique.
   - L’activation native chez le fournisseur est impérative pour protéger aussi les appels directs à son API. Un widget ou un drapeau d’environnement n’est pas une preuve de cette activation. Le point d’entrée public `/auth/v1/settings` ne permet pas d’en vérifier la configuration ; faire le test négatif ci-dessous avant d’activer `CLIENT_SIGNUP_ENABLED`.
   - Activer des limites distribuées/WAF adaptées aux points d’entrée et aux emails ; l’application n’implémente pas de limiteur distribué autonome. Aucun CAPTCHA ni compte factice n’est ajouté à l’application pour contourner cette étape.
   - Dans **Authentication → Email Templates → Confirm signup**, inclure `{{ .Token }}` : l’application demande au nouveau client de saisir le code à 8 chiffres (`mailer_otp_length=8`). Garder `{{ .ConfirmationURL }}` comme lien de secours pendant la transition pour que l’ancienne version du site continue de fonctionner. Ne remplace pas le modèle de récupération de mot de passe.
4. Configurer les URLs autorisées dans Supabase Auth : origine canonique et callbacks **exacts** `<origine>/espace-client/auth/retour` et `<origine>/espace-client/auth/retour?flow=recovery`. L’inscription transmet le callback canonique comme solution de repli ; le code de confirmation fonctionne sans cookie PKCE. Les liens de secours/récupération doivent être ouverts dans **le même navigateur et sur le même nom d’hôte** où la demande a été faite. Un autre onglet demandant un nouveau lien peut remplacer le vérificateur précédent. Pas de wildcard globale en production.
5. Définir les variables de `.env.example` :

   | Variable | Valeur |
   | --- | --- |
   | `CLIENT_SUPABASE_URL` | Origine HTTPS du projet clients, différente de l’admin |
   | `CLIENT_SUPABASE_PUBLISHABLE_KEY` | Clé publishable ou ancienne anon, jamais service_role/sb_secret |
   | `CLIENT_SITE_URL` | Origine HTTPS du site, sans chemin ni paramètres |
   | `CLIENT_COOKIE_NAME` | Nom propre au projet, différent de l’admin ; valeur par défaut disponible |
   | `CLIENT_CAPTCHA_SITE_KEY` | Clé publique Turnstile correspondant à la clé secrète configurée dans Supabase |
   | `CLIENT_SIGNUP_ENABLED` | `true` **uniquement après** configuration et recette des protections ; sinon `false` |

   Pas de préfixe `NEXT_PUBLIC_`. La clé publique CAPTCHA est la seule de ces valeurs passée à l’interface. Aucun secret CAPTCHA n’est nécessaire dans l’application. Pour un environnement Preview, autoriser son domaine et fournir ses propres valeurs explicites ; une configuration de production ne s’adapte pas implicitement au host courant.
6. Faire valider/finaliser l’information de confidentialité : entité responsable, bases juridiques, sous-traitants Supabase/Cloudflare/hébergeur, transferts, durées de conservation, droits et contact. `lib/legal.ts` décrit le nouveau périmètre mais reste un **projet non validé**. Ne pas ouvrir un service réel sur la seule base de ce modèle.
7. Activer l’inscription et redéployer, puis effectuer toute la recette réelle ci-dessous. Même avec le drapeau actif, l’action refuse une inscription si les réglages publics Supabase ne confirment pas Email actif, inscription autorisée et autoconfirmation désactivée. Une session inattendue avant confirmation est déconnectée et signalée ; ce garde-fou ne remplace pas les bons réglages du fournisseur.

## Sessions et sécurité

Cookies host-only, HttpOnly, Secure en HTTPS, SameSite=Lax, path `/espace-client`, écriture limitée à huit heures (le renouvellement d’une session active peut prolonger cette durée). Le proxy ne renouvelle que le tenant correspondant à la route ; il n’est pas la seule barrière d’autorisation. Les cookies d’authentification de l’autre espace ne doivent pas être élargis à `/`.

Routes privées : `/espace-client/compte` et `/espace-client/reinitialisation`. Le callback échange un code PKCE et exige un email confirmé, puis redirige uniquement vers des routes fixes ; aucun `next` externe n’est accepté. Les erreurs n’affichent ni code, ni jeton, ni diagnostic interne. La récupération utilise une réponse générique, sans confirmer l’existence du compte.

Les routes du portail sont no-store/noindex et sans referrer. La landing et les visites de démonstration publiques peuvent être intégrées dans l’aperçu Arena ; les routes privées refusent les iframes. Les contrôles d’origine natifs des Server Actions restent actifs. La déconnexion efface les cookies du compte client ; elle ne déconnecte pas l’admin. La modification du mot de passe demande une révocation globale des refresh tokens, sans promettre l’invalidation instantanée des access tokens déjà émis. TOTP et ses contrôles AAL2 sont implémentés pour les clients ; configuration et recette fournisseur restent obligatoires. Si un facteur est déjà activé, la modification du mot de passe exige aussi AAL2. La déconnexion globale est accessible dans Sécurité ; aucune liste d’appareils détaillée ou révocation individuelle n’est fournie.

## Recette réelle obligatoire

- Sans configuration : les deux connexions sont verrouillées ; sans activation explicite : inscription verrouillée. Accès direct aux pages privées refusé, y compris par requête RSC/Server Action sans session.
- **CAPTCHA natif** : appeler l’API Auth du projet clients sans jeton, avec jeton invalide, expiré et déjà utilisé ; création/connexion/récupération doivent être refusées. Vérifier le domaine du widget et son renouvellement après une erreur. Ne pas ouvrir l’inscription si un appel direct contourne cette vérification.
- Inscription valide : email réel reçu, saisir le code à 8 chiffres reçu ; aucun compte utilisable avant confirmation. Le code est à usage unique ; code erroné, expiré ou rejoué refusé. Si le lien de secours est conservé, le callback PKCE n’accepte qu’une fois le lien ouvert sur le même hôte/navigateur. Inscription d’une adresse existante sans fuite explicite d’existence.
- Refus du mauvais mot de passe et d’un email non confirmé ; connexion client et déconnexion ; session client incapable d’ouvrir l’admin, même pour la même adresse email.
- Connexion admin **depuis la landing**, allowlist inchangée, cookies `/admin` et administration existante fonctionnels. Récupération admin sur sa route dédiée.
- Récupération client : réponse générique, email réel, parcours PKCE et mise à jour du mot de passe, reconnexion, révocation selon les durées de jetons du fournisseur.
- Cookies, absence de cache/d’indexation, iframe privée bloquée, origine étrangère refusée sur les mutations, aucune clé secrète/journal de mot de passe, aucune conservation du formulaire financier.
- Clavier, réduction des mouvements, défilement vertical, ancres, footer, mobile 320 px et ordinateur ; widget indisponible = envoi bloqué, pas de contournement.

## Vérifications locales

Tests unitaires/structurels, typecheck et build de production ; parcours navigateur sans fournisseur : affichage mobile 320/375/768 et bureau 1280/1440, absence de débordement horizontal, grille verticale, réduction des mouvements, formulaires verrouillés, gardes client, callback invalide et liens du footer. Les essais avec fournisseur simulé sont uniquement une vérification du câblage applicatif, **pas** une validation de vrais comptes, emails, Turnstile, limites de débit ou du déploiement.

La recette locale avec fournisseur **simulé dans un processus séparé, arrêté après essai** a également couvert : jeton CAPTCHA transmis au fournisseur, inscription sans session prématurée, callback confirmé, refus du mot de passe invalide et de l’email non confirmé, connexion client, impossibilité d’accéder à l’admin avec cette seule session, connexion admin depuis la landing sans élargissement des cookies, déconnexions indépendantes, callback de récupération et modification du mot de passe. La suite navigateur de l’administration existante a été rejouée avec succès (six rubriques, mobile, export local, protection et déconnexion). Ces vérifications de contrat ne remplacent pas la recette réelle Supabase/SMTP/Turnstile ci-dessus.

Un défaut de construction des options de cookies a été corrigé pour les deux tenants : le nom de stockage SDK n’est plus réinjecté dans chaque écriture Next.js. Les cookies PKCE et les fragments de session conservent ainsi leur nom propre, y compris pendant leur effacement.

## Révision des animations UI

La restriction initiale 1280 × 960 rendait l’animation inactive sur de nombreux écrans : elle est remplacée par une scène adaptative 1024 × 600 minimum, et des révélations mobiles. Le code d’animation est isolé dans `components/portal/PortalMotion.tsx` et les calculs testables dans `lib/portal-motion.ts`.

- Titres de l’introduction découpés en lignes masquées, entrée décalée vers le haut ; introduction du texte, de la photo et du panneau d’accès.
- Scène 4 × 2 épinglée sur 210 svh, cartes décalées pilotées par des MotionValues, légère parallaxe verticale des photos et rail de progression. Pas de rendu React à chaque événement de scroll, ni interception de la molette.
- Boutons scindés à crochets : fond orange qui monte, libellé et flèche roulants, crochets qui s’écartent verticalement. Les cartes reprennent ces interactions au survol **et** au focus, avec fond montant et titres roulants.
- Entrée verticale lors du changement Client/Administration et Connexion/Inscription/Récupération, sans changement des actions de sécurité.
- Les variantes de cartes sont remontées lors du passage flux/épinglé : une animation d’entrée mobile ne peut plus prendre le dessus sur les transforms liés au scroll à l’hydratation. Un simple clic ne désactive plus les animations de toute la grille.

La recette navigateur mesure les matrices de transformation à plusieurs positions de défilement (aller et retour), la stabilité de la position épinglée et les limites des contenus, plutôt que de vérifier uniquement la présence de classes CSS. Les formats contrôlés incluent 1280 × 720, 1366 × 768, 1440 × 900, 1024 × 600, 375 × 812, 768 × 900, 1280 × 540 et 320 × 700. Les modes clavier, réduction des mouvements et JavaScript désactivé sont également contrôlés.

## Règles métier version 3

Le registre client actuel exige les migrations CLIENT 002 puis 003, les profils et poches sont automatiques mais non activés à l’inscription. Dépôts soumis à décision ; retraits/virements internes immédiats après activation/AAL2. Inviter un client depuis l’admin exige aussi le modèle d’email OTP décrit dans `integrated-platform.md`. Le KYC documentaire reste à construire ; seuls des contrôles manuels sont consignés. Voir ce guide intégré pour les clés serveur et la recette réelle obligatoire.
