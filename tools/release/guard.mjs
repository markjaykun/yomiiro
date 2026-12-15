import assert from 'node:assert/strict'

export function verifyTarget(remote, branch, head, visibility) {
  assert.ok(remote.id === 1497286683 && remote.full_name === 'markjaykun/yomiiro' &&
    remote.default_branch === 'main', 'Unexpected repository or default branch')
  assert.ok(['private','public'].includes(visibility) && remote.visibility === visibility &&
    remote.private === (visibility === 'private'), 'Verify the requested visibility')
  assert.ok(branch.protected && branch.commit.sha === head, 'Use the current protected main')
}

// Merging a draft advances the manifest without publishing a tag. A label for
// that baseline still finds an open draft but cannot block the next version.
export function draftOptions(version, boundary) {
  assert.match(version,/^\d+\.\d+\.\d+$/)
  assert.match(boundary,/^[a-f0-9]{40}$/)
  return {labels:['draft from ' + version],lastReleaseSha:boundary}
}
