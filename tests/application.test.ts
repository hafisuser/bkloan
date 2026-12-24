import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { APPLICATION_GROUPS, EXPERTISES, applicationSections, creditRows, localDate, validIban, validateApplication, type ApplicationValues } from '../lib/application';
import { validateIntake } from '../lib/application-intake/validation';
import { calculateLoan } from '../lib/loan';
import { buildApplicationPdf } from '../lib/application-pdf';

const valid: ApplicationValues = {
  lastName: 'Noël', firstName: 'Élodie', address: '12 rue des Écoles', email: 'elodie@example.fr',
  phone: '+33 6 12 34 56 78', country: 'France', birthDate: '1990-06-15', birthPlace: 'Lyon',
  gender: 'Ne souhaite pas préciser', maritalStatus: 'Célibataire', identityNumber: 'TEST-123', nationality: 'Française',
  employment: 'Sans emploi', income: '1200.50', otherIncome: '0', expenses: '500',
  madeIn: 'Lyon', date: localDate(), expertise: 'Prêt', amount: '25000', repaymentMonths: '60', currency: 'EUR',
};

test('demande valide pour les trois expertises sans informations professionnelles non applicables', () => {
  for (const expertise of EXPERTISES) assert.deepEqual(validateApplication({ ...valid, expertise }, true), {});
});

test('les champs obligatoires et la certification sont vérifiés', () => {
  const errors = validateApplication({}, false);
  for (const field of APPLICATION_GROUPS.flatMap(group => group.fields).filter(field => !field.optional)) assert.ok(errors[field.key], field.key);
  assert.ok(errors.certified);
  assert.ok(validateApplication(valid, false).certified);
});

test('emails, téléphones, dates impossibles et futures sont refusés', () => {
  for (const [key, value] of [['email', 'invalid'], ['phone', 'abc'], ['birthDate', '2001-02-29'], ['birthDate', '2999-01-01'], ['date', '2026-04-31']]) {
    assert.ok(validateApplication({ ...valid, [key]: value }, true)[key], key);
  }
});

test('revenus et charges sont positifs ou nuls et limités à deux décimales', () => {
  for (const key of ['income', 'otherIncome', 'expenses']) for (const value of ['-1', 'NaN', 'Infinity', '1.123', '1000000000001']) assert.ok(validateApplication({ ...valid, [key]: value }, true)[key]);
});

test('numéros bancaires facultatifs, contrôle IBAN et SWIFT si renseignés', () => {
  assert.ok(validIban('FR76 3000 6000 0112 3456 7890 189'));
  assert.ok(!validIban('FR76 3000 6000 0112 3456 7890 188'));
  assert.deepEqual(validateApplication({ ...valid, iban: 'FR7630006000011234567890189', swift: 'AGRIFRPP' }, true), {});
  const errors = validateApplication({ ...valid, iban: 'not an iban', swift: 'wrong' }, true);
  assert.ok(errors.iban && errors.swift);
});

test('le calcul financier conserve exactement les règles du simulateur', () => {
  const simulation = calculateLoan({ amount: 25000, repaymentMonths: 60, currency: 'EUR' });
  const sections = applicationSections(valid);
  assert.deepEqual(sections.find(section => section.title.includes('crédit'))?.rows, creditRows(simulation));
  assert.equal(simulation.firstPaymentCents, 47917);
  assert.equal(simulation.graceMonths, 3);
  for (const values of ([{ amount: '' }, { amount: '4999' }, { repaymentMonths: '0' }, { repaymentMonths: '1.5' }, { currency: 'XYZ' }] as ApplicationValues[])) assert.ok(validateApplication({ ...valid, ...values }, true).credit);
});

test('les données personnelles sont du texte et figurent dans le récapitulatif sans HTML', () => {
  const sections = applicationSections({ ...valid, lastName: '<script>alert(1)</script>' });
  assert.equal(sections[1].rows[0][1], '<script>alert(1)</script>');
  assert.equal(sections.at(-1)?.rows[0][1], 'Lyon');
});

test('PDF français multipage généré avec toutes les rubriques et valeurs longues', () => {
  const fonts = {
    regular: readFileSync('public/fonts/NotoSans-Regular.ttf').toString('base64'),
    bold: readFileSync('public/fonts/NotoSans-Bold.ttf').toString('base64'),
  };
  const pdf = buildApplicationPdf({ ...valid, address: 'Adresse très longue à Évry. '.repeat(10) }, fonts);
  const bytes = Buffer.from(pdf.output('arraybuffer'));
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
  assert.ok(pdf.getNumberOfPages() >= 2);
  assert.ok(bytes.length > 10000);
});

test('validation serveur en liste blanche et transmission explicite des données sensibles', () => {
  assert.equal(validateIntake(valid, true), true);
  assert.equal(validateIntake({ ...valid, iban: 'FR7630006000011234567890189', socialSecurity: 'TEST-SSN' }, true), true);
  assert.equal(validateIntake(valid, false), false);
  assert.equal(validateIntake({ ...valid, extra: 'unexpected' }, true), false);
  assert.equal(validateIntake({ ...valid, email: 'invalid' }, true), false);
  const source = readFileSync('components/ApplicationForm.tsx', 'utf8');
  assert.doesNotMatch(source, /localStorage|sessionStorage|indexedDB|navigator\.sendBeacon/);
  assert.match(source, /fetch\('\/api\/applications'/);
  assert.match(source, /Envoyer à l’admin/);
  assert.match(source, /submissionConsent/);
  assert.match(source, /TurnstileField/);
  assert.match(source, /fieldset disabled={!ready}/);
  assert.match(readFileSync('app/api/applications/route.ts', 'utf8'), /client_application_submit|submitApplication/);
  assert.match(readFileSync('components/Investors.tsx', 'utf8'), /href="\/demande"/);
});

test('les raccourcis stratégiques ouvrent le formulaire sans retirer la simulation', () => {
  for (const name of ['CapitalaHeader', 'LoanSimulator', 'Footer', 'Investors']) {
    const source = readFileSync(`components/${name}.tsx`, 'utf8');
    assert.match(source, /<Link href="\/demande"/);
    assert.match(source, /Faire une demande|FAIRE UNE DEMANDE/);
  }
  const header = readFileSync('components/CapitalaHeader.tsx', 'utf8');
  assert.match(header, /SIMULER UN PRÊT/);
  assert.match(header, /"label": "FAIRE UNE DEMANDE".*"href": "\/demande"/);
});
