import { BRAND } from '../brand';

/** Replace this object to reuse the module in another Next.js project. */
export const ADMIN_CONFIG = {
  productName: BRAND.name,
  label: 'Administration',
  accent: '#FD640F',
  publicHome: '/',
  navigation: [
    { slug: '', label: 'Vue d’ensemble', icon: 'overview', description: 'Registre privé du groupe, soldes internes et validations.' },
    { slug: 'demandes', label: 'Demandes', icon: 'requests', description: 'Toutes les demandes clients et dépôts soumis à décision.' },
    { slug: 'candidatures', label: 'Demandes publiques', icon: 'requests', description: 'Dossiers envoyés à l’admin depuis le formulaire public.' },
    { slug: 'clients', label: 'Clients', icon: 'clients', description: 'Personnes et entreprises du groupe privé.' },
    { slug: 'comptes', label: 'Comptes internes', icon: 'accounts', description: 'Références personnelles internes non routables, poches par devise.' },
    { slug: 'transactions', label: 'Opérations', icon: 'transactions', description: 'Écritures internes et références justificatives.' },
    { slug: 'validations', label: 'Validations', icon: 'requests', description: 'Dépôts en attente de traitement dans le registre intégré.' },
    { slug: 'depots', label: 'Entrées et sorties', icon: 'transactions', description: 'Consignation de flux réalisés hors plateforme, sans exécution bancaire.' },
    { slug: 'virements', label: 'Transferts internes', icon: 'transactions', description: 'Entre comptes de même devise au sein du même espace.' },
    { slug: 'cartes', label: 'Cartes', icon: 'accounts', description: 'Fiches nominatives et références masquées, sans émission bancaire.' },
    { slug: 'credits', label: 'Crédits', icon: 'requests', description: 'Demandes clients, montant retenu, décision et notices distinctes.' },
    { slug: 'notifications', label: 'Notifications', icon: 'notifications', description: 'Catalogue des événements et canaux espace client / email.' },
    { slug: 'equipe', label: 'Équipe et rôles', icon: 'clients', description: 'Habilitations des identités administrateur déjà provisionnées.' },
    { slug: 'journal', label: 'Journal d’audit', icon: 'documents', description: 'Traçabilité des actions du registre privé.' },
    { slug: 'securite', label: 'Sécurité · 2FA', icon: 'settings', description: 'Authentification TOTP et renforcement de la session.' },
    { slug: 'contenus', label: 'Contenus du site', icon: 'content', description: 'Pages et informations publiques.' },
    { slug: 'documents', label: 'Documents', icon: 'documents', description: 'Noms des documents clients acceptés par le service email.' },
    { slug: 'parametres', label: 'Paramètres', icon: 'settings', description: 'Identité et configuration du projet.' },
  ],
} as const;
export type AdminSectionSlug = typeof ADMIN_CONFIG.navigation[number]['slug'];
export function getAdminSection(slug: string) { return ADMIN_CONFIG.navigation.find(item => item.slug === slug); }
