const { classify } = require('../riskPaths');

describe('risk gate classification', () => {
  it.each([
    ['src/features/settings/screens/SettingsScreen.tsx'],
    ['src/ui/Button.tsx'],
    ['src/features/transactions/__tests__/list.test.tsx'],
    ['docs/STATUS.md'],
    ['README.md'],
  ])('treats %s as low risk', path => {
    expect(classify([path], [])).toMatchObject({ risk: 'low', passes: true });
  });

  it.each([
    ['src/core/budgets.ts'],
    ['src/data/db/migrations.ts'],
    ['src/data/security/appLock.ts'],
    ['src/features/lock/AppLockGate.tsx'],
    ['android/app/src/main/java/in/arthapp/app/MainActivity.kt'],
    ['ios/Arth/Info.plist'],
    ['.github/workflows/ci.yml'],
    ['.claude/hooks/guard-bash.js'],
    ['scripts/riskPaths.js'],
    ['CLAUDE.md'],
    ['package.json'],
    ['package-lock.json'],
    ['docs/adr/0007-x.md'],
    ['docs/FINANCIAL_DOMAIN.md'],
    ['src/features/foo/addMigrationHelper.ts'],
  ])('treats %s as high risk', path => {
    expect(classify([path], [])).toMatchObject({ risk: 'high', passes: false });
  });

  it('is high risk if any one file is', () => {
    const r = classify(['src/ui/Card.tsx', 'src/core/money.ts'], []);
    expect(r.risk).toBe('high');
    expect(r.reasons).toEqual(['src/core/money.ts']);
  });

  it('lets a high-risk PR pass only with the owner-approved label', () => {
    expect(classify(['src/core/money.ts'], ['owner-approved']).passes).toBe(
      true,
    );
    expect(classify(['src/core/money.ts'], ['auto-merge']).passes).toBe(false);
  });

  it('fails closed when no files are listed', () => {
    expect(classify([], [])).toMatchObject({ risk: 'high', passes: false });
  });
});
