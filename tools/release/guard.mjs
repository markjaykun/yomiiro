import assert from 'node:assert/strict'

export function verifyTarget(remote, branch, head, visibility) {
  assert.ok(remote.id === 1497286683 && remote.full_name === 'markjaykun/yomiiro' &&
    remote.default_branch === 'main', 'Unexpected repository or default branch')
  assert.ok(['private','public'].includes(visibility) && remote.visibility === visibility &&
    remote.private === (visibility === 'private'), 'Verify the requested visibility')
  assert.ok(branch.protected && branch.commit.sha === head, 'Use the current protected main')
}
