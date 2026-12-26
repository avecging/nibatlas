import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('keeps routine staging deployment free of demo catalogue mutations', () => {
  const workflow = readFileSync('.github/workflows/deploy-staging.yml', 'utf8');
  expect(workflow).not.toContain('--include-seed');
  expect(workflow).not.toContain('publish-staging-phone-fixture.sh');
  expect(workflow).not.toContain('staging-phone-location.sql');
  expect(workflow).toContain('node scripts/deploy/database.mjs staging');
  expect(workflow).toContain('ISOLATED_STAGING_ENABLED');
  expect(workflow).toContain('environment: staging-isolated');
});
