import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'

// Observe the lab renderer only. Native crypto and separate workers can use
// memory outside V8. Sampling gives a lower bound, never a process RSS limit.
export async function measureLab(page, session) {
  const mib = 1024 * 1024
  const sample = async () => {
    const usage = await session.send('Runtime.getHeapUsage')
    return usage.usedSize + usage.backingStorageSize
  }
  const collect = async () => {
    await session.send('HeapProfiler.collectGarbage')
    return sample()
  }
  const baseline = await collect()
  let high = baseline
  let retained = baseline
  const button = page.locator('button')
  for (let i = 1; i <= 5; i++) {
    await button.click()
    const deadline = performance.now() + 15000
    do {
      high = Math.max(high, await sample())
      assert.ok(performance.now() < deadline, 'Lab round timed out')
      await delay(5)
    } while (await button.isDisabled())
    const report = await page.locator('pre').innerText()
    assert.doesNotMatch(report, /FAIL/)
    assert.match(report, /^PASS +8 MiB backup round trip/m)
    retained = await collect()
    console.log('Lab round', i, 'post-GC MiB', (retained / mib).toFixed(2))
  }
  console.log('Baseline MiB', (baseline / mib).toFixed(2),
    'sampled high MiB', (high / mib).toFixed(2))
  // At minimum we should see the synthetic payload during key derivation.
  assert.ok(high - baseline >= 7 * mib, 'Did not observe the backup allocation')
  assert.ok(retained - baseline < 8 * mib, 'A full payload may be retained')
}
