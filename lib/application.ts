import { translator, INTL_LOCALES, type Locale } from './i18n/core';
import { calculateLoan, formatMoney, formatRate, type Currency, type LoanSimulation } from './loan';

export const EXPERTISES = ['Prêt', 'Investissement', 'Crédit-bail'] as const;
export const CERTIFICATION = 'Je certifie sur l’honneur l’exactitude des informations fournies et j’autorise l’établissement à vérifier ces données.';
export interface ApplicationField {
  key: string; label: string; type?: 'text' | 'email' | 'tel' | 'date' | 'number';
  options?: readonly string[]; optional?: boolean; maxLength?: number;
}
export const APPLICATION_GROUPS: { title: string; fields: ApplicationField[] }[] = [
  { title: 'Identité de la personne', fields: [
    { key: 'lastName', label: 'Nom' }, { key: 'firstName', label: 'Prénoms' },
    { key: 'address', label: 'Adresse', maxLength: 300 }, { key: 'email', label: 'Email', type: 'email' },
    { key: 'phone', label: 'N° de téléphone', type: 'tel' }, { key: 'country', label: 'Pays' },
    { key: 'birthDate', label: 'Date de naissance', type: 'date' }, { key: 'birthPlace', label: 'Lieu de naissance' },
    { key: 'gender', label: 'Genre', options: ['Femme', 'Homme', 'Autre', 'Ne souhaite pas préciser'] },
    { key: 'maritalStatus', label: 'Statut matrimonial', options: ['Célibataire', 'Marié(e)', 'Pacsé(e) / union civile', 'En concubinage', 'Divorcé(e)', 'Veuf / veuve', 'Ne souhaite pas préciser'] },
    { key: 'identityNumber', label: 'N° de pièce d’identité' }, { key: 'nationality', label: 'Nationalité' },
  ] },
  { title: 'Informations professionnelles', fields: [
    { key: 'employment', label: 'Situation professionnelle / Employment status', options: ['Salarié(e)', 'Indépendant(e)', 'Chef(fe) d’entreprise', 'Fonctionnaire', 'Retraité(e)', 'Étudiant(e)', 'Sans emploi', 'Autre'] },
    { key: 'occupation', label: 'Profession / Occupation', optional: true },
    { key: 'position', label: 'Fonction / Job title', optional: true },
    { key: 'sector', label: 'Secteur d’activité / Business sector', optional: true },
    { key: 'category', label: 'Catégorie socioprofessionnelle', optional: true },
    { key: 'companyNumber', label: 'N° d’immatriculation de l’entreprise', optional: true },
    { key: 'socialSecurity', label: 'N° de sécurité sociale', optional: true },
    { key: 'businessAddress', label: 'Adresse professionnelle', optional: true, maxLength: 300 },
  ] },
  { title: 'Revenus et charges mensuels', fields: [
    { key: 'income', label: 'Revenus mensuels', type: 'number' },
    { key: 'otherIncome', label: 'Autres revenus mensuels', type: 'number' },
    { key: 'expenses', label: 'Charges mensuelles', type: 'number' },
    { key: 'iban', label: 'IBAN', optional: true, maxLength: 34 },
    { key: 'swift', label: 'SWIFT / BIC', optional: true, maxLength: 11 },
  ] },
  { title: 'Déclaration', fields: [
    { key: 'madeIn', label: 'Fait à / Made in' }, { key: 'date', label: 'Date', type: 'date' },
  ] },
];
export type ApplicationValues = Record<string, string>;
export type ApplicationSection = { title: string; rows: [string, string][] };
export function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function validIban(value: string): boolean {
  const iban = value.replace(/\s/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const character of rearranged) {
    for (const digit of /[A-Z]/.test(character) ? String(character.charCodeAt(0) - 55) : character) {
      remainder = (remainder * 10 + Number(digit)) % 97;
    }
  }
  return remainder === 1;
}
export function validateApplication(values: ApplicationValues, certified: boolean): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const { fields } of APPLICATION_GROUPS) for (const field of fields) {
    const value = (values[field.key] || '').trim();
    if (!value && !field.optional) errors[field.key] = 'Ce champ est obligatoire.';
    if (!value) continue;
    if (value.length > (field.maxLength || 254) || /[\x00-\x1f\x7f]/.test(value)) errors[field.key] = 'Valeur trop longue ou caractères non autorisés.';
    if (field.options && !field.options.includes(value)) errors[field.key] = 'Choisissez une valeur proposée.';
    if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) errors[field.key] = 'Indiquez un email valide.';
    if (field.type === 'tel' && !/^\+?[\d ().-]{6,30}$/.test(value)) errors[field.key] = 'Indiquez un numéro de téléphone valide.';
    if (field.type === 'number' && (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 1e12 || !/^\d+(\.\d{1,2})?$/.test(value))) errors[field.key] = 'Indiquez un montant positif ou nul, avec au plus deux décimales.';
    if (field.type === 'date' && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value || value > localDate() || value < '1900-01-01')) errors[field.key] = 'Indiquez une date valide, entre 1900 et aujourd’hui.';
  }
  if (!EXPERTISES.includes(values.expertise as typeof EXPERTISES[number])) errors.expertise = 'Choisissez une expertise.';
  try { calculateLoan({ amount: Number(values.amount), repaymentMonths: Number(values.repaymentMonths), currency: values.currency as Currency }); }
  catch (error) { errors.credit = (error as Error).message; }
  if (values.iban?.trim() && !validIban(values.iban)) errors.iban = 'Vérifiez le format et la clé de contrôle de l’IBAN.';
  if (values.swift?.trim() && !/^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(values.swift.replace(/\s/g, '').toUpperCase())) errors.swift = 'Un code SWIFT / BIC comporte 8 ou 11 caractères.';
  if (!certified) errors.certified = 'Veuillez accepter la déclaration avant de continuer.';
  return errors;
}
export function creditRows(simulation: LoanSimulation, locale: Locale = 'fr'): [string, string][] {
  const tr = translator(locale);
  const money = (cents: number) => formatMoney(cents, simulation.currency, INTL_LOCALES[locale]);
  const rows: [string, string][] = [
    ['Montant', money(simulation.amountCents)], ['Devise', simulation.currency],
    ['Durée de remboursement (hors grâce)', `${simulation.repaymentMonths} mois`],
    ['Taux nominal annuel', formatRate(simulation.annualRatePercent, INTL_LOCALES[locale])],
    ['Période de grâce sans paiement ni intérêts', `${simulation.graceMonths} mois`],
    ['Mensualités dégressives', `De ${money(simulation.firstPaymentCents)} à ${money(simulation.lastPaymentCents)}`],
    ['Première mensualité', `Mois ${simulation.graceMonths + 1}`],
    ['Total des intérêts', money(simulation.totalInterestCents)], ['Total à rembourser (hors frais)', money(simulation.totalRepaymentCents)],
    ['Nombre de mensualités payantes', String(simulation.repaymentMonths)],
    ['Durée totale, grâce comprise', `${simulation.totalMonths} mois`],
  ];
  return rows.map(([label, value]) => [tr(label), tr(value)]);
}
export const CREDIT_NOTICE = 'Estimation indicative à capital constant, hors frais, assurance et garanties. Le taux n’est pas un TAEG. Le barème s’applique dans la devise choisie, sans conversion. Aucun accord de financement. Pour l’investissement et le crédit-bail, ces chiffres sont une illustration de prêt, pas des conditions d’investissement ni des loyers contractuels.';
export function applicationSections(values: ApplicationValues, locale: Locale = 'fr'): ApplicationSection[] {
  const tr = translator(locale);
  const simulation = calculateLoan({ amount: Number(values.amount), repaymentMonths: Number(values.repaymentMonths), currency: values.currency as Currency });
  const groups = APPLICATION_GROUPS.map(group => ({ title: tr(group.title), rows: group.fields.map(field => {
    let value = values[field.key]?.trim() || tr('Non renseigné / sans objet');
    if (field.options) value = tr(value);
    if (field.type === 'date' && values[field.key]) value = new Date(value + 'T12:00:00Z').toLocaleDateString(INTL_LOCALES[locale], { timeZone: 'UTC' });
    if (field.type === 'number' && values[field.key]) value = formatMoney(Math.round(Number(value) * 100), simulation.currency, INTL_LOCALES[locale]);
    return [tr(field.label), value] as [string, string];
  }) }));
  return [{ title: tr('Objet de la demande'), rows: [[tr('Expertise'), tr(values.expertise)]] }, ...groups.slice(0, 2), { title: tr('Informations sur le crédit — estimation'), rows: creditRows(simulation, locale) }, ...groups.slice(2)];
}
