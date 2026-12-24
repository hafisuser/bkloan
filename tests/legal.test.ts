import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from './helpers/render';
import test from 'node:test';
import LegalDocument from '../components/LegalDocument';
import { LEGAL_DRAFT_NOTICE, LEGAL_NOTICES, TERMS_OF_USE } from '../lib/legal';
import { BRAND } from '../lib/brand';

test('les deux textes juridiques sont des projets explicites avec coordonnées et points manquants', () => {
  assert.match(LEGAL_DRAFT_NOTICE, /Version de travail/);
  assert.match(LEGAL_DRAFT_NOTICE, /ne constitue pas un avis juridique/);
  const notices = LEGAL_NOTICES.sections.flatMap(section => section.paragraphs).join('\n');
  for (const expected of [BRAND.name, BRAND.descriptor, BRAND.address, ...BRAND.phones.map(phone => phone.label)]) assert.ok(`${LEGAL_NOTICES.intro}\n${notices}`.includes(expected), expected);
  for (const expected of [/À compléter/, /registre du commerce/, /adresse email/, /rattachement juridique/, /autorisation/, /hébergeur effectif/]) assert.match(notices, expected);
});

test('les textes décrivent les outils réels sans promettre un financement ou un envoi', () => {
  const terms = TERMS_OF_USE.sections.flatMap(section => section.paragraphs).join('\n');
  for (const expected of [/mensualités dégressives/, /ne comporte ni paiement, ni intérêts/, /n’est pas un TAEG/, /Lorsque la fonction serveur est activée/, /ne joint pas le PDF téléchargé/, /sans exécution de paiement externe ni accord automatique/, /relevés et reçus ne certifient pas un mouvement bancaire/, /ne constitue pas une signature électronique certifiée/, /droits impératifs des consommateurs/]) assert.match(terms, expected);
  const privacy = LEGAL_NOTICES.sections.find(section => section.id === 'donnees-personnelles')!.paragraphs.join('\n');
  assert.match(privacy, /absence de dépôt des formulaires ne signifie pas absence de tout traitement technique/);
  assert.match(privacy, /responsable du traitement/);
  assert.match(privacy, /bénéficiaires, demandes de gestion, réclamations/);
});

test('les sommaires ont des ancres uniques et les documents peuvent être rendus côté serveur', () => {
  for (const document of [LEGAL_NOTICES, TERMS_OF_USE]) {
    assert.equal(new Set(document.sections.map(section => section.id)).size, document.sections.length);
    const html = renderToStaticMarkup(createElement(LegalDocument, { document }));
    for (const section of document.sections) {
      assert.match(section.id, /^[a-z-]+$/);
      assert.ok(html.includes(`href="#${section.id}"`));
      assert.ok(html.includes(`id="${section.id}"`));
      assert.ok(section.paragraphs.length > 0);
    }
    assert.ok(html.includes('Projet non validé.'));
    assert.ok(html.includes(BRAND.name));
  }
});

test('les pages provisoires et les liens du pied de page sont correctement raccordés', () => {
  for (const path of ['mentions-legales', 'conditions-utilisation']) {
    const page = readFileSync(`app/${path}/page.tsx`, 'utf8');
    assert.match(page, /<LegalDocument document=/);
    assert.match(page, /index: false/);
    assert.ok(readFileSync('components/Footer.tsx', 'utf8').includes(`href="/${path}"`));
  }
  assert.match(readFileSync('components/Footer.tsx', 'utf8'), /href="\/mentions-legales#donnees-personnelles"/);
  const form = readFileSync('components/ApplicationForm.tsx', 'utf8');
  assert.match(form, /href="\/conditions-utilisation" target="_blank" rel="noopener noreferrer"/);
  assert.match(form, /href="\/mentions-legales#donnees-personnelles" target="_blank"/);
});
