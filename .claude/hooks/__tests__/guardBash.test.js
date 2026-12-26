const { checkCommand } = require('../guard-bash');

describe('guard-bash checkCommand', () => {
  it.each([
    'git push origin main',
    'git -C ../Arth push origin main',
    'git push origin HEAD:main',
    'git push origin feat/x:refs/heads/main',
    'git push -u origin master',
    'git push --force origin feat/x',
    'git push -f',
    'git push --force-with-lease origin feat/x',
    'git push origin +feat/x',
    'git push origin --delete feat/x',
    'npm test && git push origin main',
    'gh pr merge 16 --squash',
    'gh api -X PUT repos/o/r/pulls/16/merge',
    'gh pr merge 16 --auto --merge',
    'gh pr edit 16 --add-label owner-approved',
    'gh pr edit 16 --add-label "auto-merge,owner-approved"',
    'gh api -X POST repos/o/r/issues/16/labels -f "labels[]=owner-approved"',
    'gh label create owner-approved',
  ])('blocks %s', command => {
    expect(checkCommand(command, 'feat/x')).not.toBeNull();
  });

  it('blocks a bare push while on main', () => {
    expect(checkCommand('git push', 'main')).not.toBeNull();
    expect(checkCommand('git push origin', 'main')).not.toBeNull();
  });

  it.each([
    'git push -u origin docs/collaboration-os',
    'git push',
    'git status',
    'git log origin/main --oneline',
    'gh pr view 16',
    'gh pr create --draft --title "docs: x"',
    'gh pr edit 16 --add-label auto-merge',
    'gh pr list --label owner-approved',
    'echo maintenance',
    'git commit -m "docs: explain why we never push origin main"',
  ])('allows %s', command => {
    expect(checkCommand(command, 'feat/x')).toBeNull();
  });
});
