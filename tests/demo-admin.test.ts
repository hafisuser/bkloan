import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

function sourceFiles(root: string): string[] {
  return readdirSync(root, { withFileTypes: true }).flatMap(entry => {
    const path=join(root,entry.name);
    return entry.isDirectory()?sourceFiles(path):/\.(?:ts|tsx)$/.test(path)?[path]:[];
  });
}

test('administration : routes et profils publics de démonstration supprimés', () => {
  for(const path of ['app/demo-admin','components/demo-admin','lib/demo-admin','lib/platform-admin/demo.ts']) assert.equal(existsSync(path),false,path);
  for(const root of ['app','components','lib']) for(const path of sourceFiles(root)) {
    assert.doesNotMatch(readFileSync(path,'utf8'),/demo-admin|DemoAdminView|DemoAccessProvider|DEMO_USERS|DEMO_PASSWORD|platformDemoSnapshot/,path);
  }
});

test('connexion administrateur réelle conservée, sans lien ni choix de profil démo', () => {
  const login=readFileSync('app/admin/(public)/connexion/page.tsx','utf8');
  assert.match(login,/<AdminAuthForm mode="login" configured=\{configured\}/);
  assert.match(login,/getAdminIdentity\(\)/);
  assert.doesNotMatch(login,/demo|démonstration/i);
  const selector=readFileSync('components/portal/PortalAuthPanel.tsx','utf8');
  assert.match(selector,/access === 'admin'/);
  assert.doesNotMatch(selector,/accès internes|demo-admin/);
  assert.match(readFileSync('lib/admin/auth.ts','utf8'),/if \(!identity\) redirect\('\/admin\/connexion'\)/);
  const bridge=readFileSync('lib/platform-admin/bridge.ts','utf8');
  assert.match(bridge,/await requireAdmin\(\)/);assert.match(bridge,/auth\.auth\.getUser\(\)/);assert.doesNotMatch(bridge,/getAuthenticatorAssuranceLevel|currentLevel.*aal2/);
});

test('démonstration client et protections de lecture seule inchangées', () => {
  assert.ok(existsSync('app/espace-client/demo/[[...section]]/page.tsx'));
  assert.match(readFileSync('components/portal/PortalAuthPanel.tsx','utf8'),/access === 'client'.*href="\/espace-client\/demo"/);
  const form=readFileSync('components/group-finance/GroupForm.tsx','utf8');
  assert.match(form,/demo \? readOnlyDemo : mutateGroupFinance/);
  assert.match(form,/disabled=\{!enabled \|\| pending \|\| !!demo\}/);
  assert.match(readFileSync('proxy.ts','utf8'),/adminConfig = adminPortal \? getAdminAuthConfig\(\) : null/);
});
