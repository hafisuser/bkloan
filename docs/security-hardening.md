# Traitement des trois points de l’audit

**Base historique :** `18a3e7d`, branche `arena/4e037cef-bkloan`. SEC-01/SEC-02/SEC-03 restent traités comme indiqué. La politique d’accès au pont admin CLIENT a été distinctement modifiée le 16 décembre 2026 : la gestion courante des clients accepte désormais le mot de passe seul, par décision du propriétaire.

## État des corrections

| Point | Traitement réalisé | Validation locale |
| --- | --- | --- |
| SEC-01 — En-têtes incomplets | En-têtes généraux, CSP complète avec nonce différent par réponse, restrictions de scripts et d’encadrement, suppression de X-Powered-By et HSTS de production | HTTP sur pages publiques, privées, API et erreur 404 ; nonce unique et identique aux scripts Next ; tentative d’injection inline sans nonce bloquée dans le navigateur |
| SEC-02 — Changement du mot de passe administrateur | Garde serveur `currentLevel === 'aal2'` conservée ; refus fermé si niveau absent, insuffisant ou erreur fournisseur | Tests : aal1/état inconnu/erreur refusés sans `updateUser` ; AAL2 autorise la modification suivie d’une révocation globale |
| SEC-04 — Pont d’administration CLIENT | Sur décision explicite du propriétaire (16 décembre 2026), accès au pont avec mot de passe seul ; identité allowlistée revalidée, rôle staff vérifié et clé de service uniquement côté serveur | Tests statiques et typecheck ; recette réelle du pont encore bloquée par la configuration serveur manquante |
| SEC-03 — Filtre PDF par regex contournable | Analyse structurelle des objets et noms PDF décodés, y compris objets compressés, dans un worker Node borné ; flux document et KYC attendent le verdict avant toute transmission | PDF statiques normaux/compressés acceptés ; variantes actives littérales, encodées et compressées refusées ; chiffrement, malformation, profondeur, décompression excessive et saturation refusés |

**Important :** le point PDF est corrigé pour le contournement constaté et renforcé par une nouvelle barrière structurelle. Ce n’est ni un antivirus, ni un assainissement/CDR universel, ni une garantie contre tous les formats ambigus ou vulnérabilités de lecteurs. Le scanner externe obligatoire reste inchangé et indispensable.

## 1. En-têtes et CSP

Fichiers principaux : `lib/security/http-policy.ts`, `next.config.ts`, `proxy.ts`, `app/layout.tsx`.

- `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` et suppression de `X-Powered-By` sur les réponses de l’application ; politique de référent `no-referrer` conservée sur les routes traitées par le proxy.
- CSP appliquée avec `default-src`, `script-src`, `style-src`, `img-src`, `font-src`, `media-src`, `connect-src`, `frame-src`, `frame-ancestors`, `object-src`, `base-uri`, `form-action`, `worker-src` et `manifest-src`.
- Scripts : nonce serveur de 32 caractères hexadécimaux issu d’un UUID aléatoire (122 bits d’aléa effectif), `strict-dynamic`, **ni `unsafe-inline` ni `unsafe-eval` en production**. `unsafe-eval` est réservé au développement Webpack. Les en-têtes de nonce/CSP entrants sont écrasés, jamais considérés comme fiables.
- CSS : `unsafe-inline` conservé uniquement pour les styles, nécessaire aux styles React et animations existantes. Ce compromis n’autorise pas les scripts inline sans nonce.
- Ressources distantes limitées aux hôtes utilisés par le site : CDN Jiro, Unsplash et Cloudflare Turnstile selon le type de ressource. Aucun accès navigateur à une clé serveur ni autorisation générale `https:` n’est ajouté.
- Pages privées : `frame-ancestors 'none'` et `X-Frame-Options: DENY`. Les pages publiques restent intégrables par les origines Arena existantes ; Bolt/StackBlitz ne sont ajoutés qu’en développement. Ne pas utiliser de vrais identifiants ou dossiers dans les aperçus.
- `Strict-Transport-Security: max-age=31536000` ajouté en production, sans `includeSubDomains` ni préchargement. Les navigateurs l’ignorent sur HTTP : son efficacité doit être vérifiée sur le domaine HTTPS déployé, ainsi que la redirection HTTP → HTTPS au niveau de l’hébergeur.

### Conséquence sur le cache

Les pages HTML sont rendues dynamiquement (`force-dynamic`) et marquées `no-store`. Le nonce doit correspondre exactement aux scripts de chaque réponse ; réutiliser un document HTML statique ou mettre en cache une réponse avec son nonce serait incorrect. Les ressources statiques `/_next/`, `/media/` et `/fonts/` gardent leur fonctionnement habituel et reçoivent les en-têtes généraux.

Cette protection privilégie la sécurité à la mise en cache statique de l’HTML. Surveiller temps de réponse et coût de rendu après déploiement ; ne pas réactiver un cache HTML sans conception CSP adaptée.

## 2. Gestion client du pont par mot de passe seul

Fichiers : `lib/admin/actions.ts`, `components/admin/AdminAuthForm.tsx`, `components/admin/AdminMfa.tsx`, `lib/platform-admin/bridge.ts`.

1. Le propriétaire a explicitement choisi le mot de passe seul pour les opérations courantes de gestion des clients via le pont (16 décembre 2026). Cette décision ne modifie pas le changement du mot de passe administrateur, qui exige toujours `currentLevel === 'aal2'` côté serveur.
2. L’identité ADMIN reste vérifiée côté serveur par `requireAdmin`, email exact allowlisté et `getUser`; le pont confirme que le sujet Auth est celui de la session. Le rôle `client_private.staff` est contrôlé séparément à chaque appel admin.
3. Un nouveau mot de passe doit compter de 12 à 128 caractères, avec confirmation identique. La modification exige TOTP/AAL2 ; après réussite, toutes les sessions sont révoquées via le fournisseur.
4. Une identité absente/non autorisée, une saisie invalide, un niveau AAL2 absent ou une erreur fournisseur n’est pas présentée comme réussite. Un échec de révocation est signalé explicitement ; les JWT déjà émis peuvent rester valides jusqu’à expiration selon le fournisseur.
5. TOTP est facultatif pour l’accès au pont, mais reste requis pour changer le mot de passe et pour le registre interne du groupe. Les exigences MFA des clients ne sont pas modifiées.

**Risque accepté pour le pont :** un mot de passe ou une session ADMIN compromis peut suffire à gérer les clients, sous réserve de l’allowlist, de la revalidation d’identité, du rôle staff et de la clé serveur. Le pont reste désactivé jusqu’à ce que sa configuration serveur soit prête.

Les tests utilisent exclusivement un fournisseur simulé et des identités synthétiques. Les emails de récupération, la révocation distante et les politiques du fournisseur doivent encore être vérifiés sur un environnement autorisé.
## 3. Contrôle structurel des PDF

Fichiers : `lib/communications/documents.ts`, `lib/communications/pdf-inspector.cjs`, les actions document/KYC et `tests/security-hardening.test.ts`.

### Politique

- Type, extension, signature, nom et limite de 3 Mio conservés ; pour KYC, la limite demeure 3 Mio au total pour les trois pièces.
- Validation PDF devenue asynchrone, attendue par les deux flux serveur.
- Parseur **pdf-lib 1.17.1**, version exacte verrouillée : inspection des dictionnaires, noms et tableaux de tous les objets indirects, y compris ceux extraits des flux d’objets compressés. Les noms encodés sont contrôlés après décodage. Une vérification conservatrice des noms bruts complète l’analyse pour les objets dupliqués et divergences de parseurs.
- Refus des actions d’ouverture, JavaScript, actions additionnelles ou externes, URI, pièces intégrées, formulaires/XFA, médias actifs et autres familles explicitement interdites. Une entrée d’action `/A` est également refusée même si son type n’est pas connu.
- PDF chiffrés, invalides, incomplets, trop complexes ou non pris en charge : refus. Un contrôle qui ne peut pas s’exécuter ne rend jamais un verdict positif.
- Aucun rendu du document, aucune exécution du JavaScript contenu, aucune réécriture ni transmission par le parseur. Le scanner reçoit ensuite les octets originaux et doit toujours renvoyer un verdict positif avec leur SHA-256 exact avant envoi email.

### Bornes et isolation

Le contrôle se déroule dans un worker Node dédié : délai maximal de 5 secondes, heap JS borné à 96 Mio et pile à 4 Mio, deux inspections simultanées maximum par processus. Limites additionnelles : 250 pages, profondeur 64, 25 000 affectations d’objets et 100 000 visites, buffers de décodage à 8 Mio par flux et 16 Mio cumulés. Les limites de heap ne sont pas un plafond exact de mémoire RSS du processus ; les limites de buffers complètent la protection contre la décompression excessive.

Les garde-fous de profondeur, objets et décompression utilisent des interfaces internes de la version épinglée du parseur, uniquement dans le worker jetable. Le worker vérifie la version et les méthodes attendues. **Toute mise à jour du parseur impose de revoir ces garde-fous et de relancer le corpus**, sans supprimer les limites pour faire passer un document.

Les messages du parseur ne sont pas propagés dans les journaux. Timeout, erreur de worker, saturation ou indisponibilité entraînent un refus. Aucun original n’est stocké sur disque par cette analyse.

### Compatibilité et limites

Cette politique est volontairement stricte : certains PDF légitimes comportant des actions d’ouverture (même un réglage de zoom), formulaires, noms ambigus ou structures inhabituelles peuvent être refusés. Cela inclut certains exports jsPDF avec une action d’ouverture de type réglage de vue : le PDF généré localement sur `/demande` reste téléchargeable et imprimable, mais peut être refusé s’il est ensuite soumis au téléversement sécurisé. Demander un export statique sans fonctions actives, ou un PNG/JPEG adapté, plutôt que d’ajouter une exception. Le logiciel ne prétend pas supprimer toutes les menaces d’un PDF.

Le worker et ses dépendances sont inclus explicitement dans les traces de déploiement Next.js ; leur présence dans les traces de pages privées a été vérifiée après compilation. L’hébergement doit prendre en charge les workers Node. Si Bolt ou un autre hébergeur ne les prend pas en charge, le flux PDF reste fermé : valider cette capacité avant d’activer les uploads. PNG/JPEG et le scanner suivent les règles existantes ; aucune intégration distante n’est configurée par ce correctif.

## 4. Recette réalisée

- **236 tests réussis**, aucun échec ni test ignoré ; contrôle TypeScript et compilation Next.js réussis.
- `npm audit --json` : zéro vulnérabilité connue signalée pour les dépendances installées au contrôle.
- Recette navigateur de sécurité avec protections web/CSP activées : neuf routes HTML publiques, privées et 404, nonces uniques et cohérents avec les scripts SSR, absence de violation CSP pour les pages légitimes testées ; injection d’un script inline sans nonce dans une réponse HTTP bloquée par le navigateur ; en-têtes entrants falsifiés sans effet sur le nonce serveur ; API dispatch anonyme refusée.
- Connexions/démos client et admin, navigation, recherche clavier, suivi et fermeture du dialogue : contrôlés desktop/mobile, sans erreur runtime.
- Huit tuiles et leurs images, légendes, animations verticales, mouvement réduit, contenu sans JavaScript et petits écrans : contrôlés.
- Formulaire public local : validation, aperçu/modification, PDF téléchargé, impression, grâce de 36 mois au-dessus de 10 millions, absence de persistance ou transmission des données saisies : contrôlés sous la nouvelle CSP.
- PDF : corpus de fichiers statiques, actifs, noms encodés, objets compressés, chiffrement, structure invalide, profondeur et décompression excessives ; saturation et retour à la normale après libération des workers.

Preuves : [sondes après correctifs](security-audit/hardening-local-evidence.json), [contrôles HTTP/navigateur](security-audit/hardening-browser-evidence.json), [audit npm](security-audit/hardening-npm-audit.json). Les preuves identifient le commit de base ; les sources testées incluent les correctifs de cette livraison.

Pour reproduire les sondes avec le site local sur 3000 :

```sh
node docs/security-audit/reproduce-local.cjs
# Autre port local uniquement :
SECURITY_AUDIT_PORT=3001 node docs/security-audit/reproduce-local.cjs
npm run typecheck
npm test
npm run build
npm audit
```

## 5. Avant production

Déployer cette révision puis vérifier les en-têtes HTTPS réels, les fonctions Node et le coût du rendu dynamique. Recetter les comptes de test autorisés avec Auth/MFA/récupération et le scanner réel (verdicts positifs, négatifs, absents et SHA-256 incorrects), ainsi que Turnstile avec de vrais paramètres de test. Les sondes de cette session ne valident ni hébergeur, configuration Auth, scanner, CAPTCHA distant, livraison email ni conformité.

Les autres points de l’audit — anti-abus, sauvegardes, conservation KYC, contrats et paramètres réels de la base — restent à vérifier. Aucune base Bolt distante, secret ou réglage fournisseur n’a été modifié. Ces trois corrections locales ne constituent pas une certification de sécurité globale.
