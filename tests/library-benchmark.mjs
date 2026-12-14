import assert from 'node:assert/strict'

// In-memory search only. Keep fixture creation and result checks outside timing.
export async function benchmarkSearch(lab) {
  const rows = await lab.evaluate(() => {
    const records = Array.from({ length: 10_000 }, (_, id) => ({
      id,
      quote: '前提条件と例 and example. '.repeat(16) + (id % 10 === 0 ? '読み色' : '復習'),
      note: id % 25 === 0 ? 'What is Tenant Isolation?' : '例を確認する',
    }))
    const normalize = (s) => s.normalize('NFC').toLowerCase()
    return ['読み色', 'tenant isolation', '例', '不存在'].map((query) => {
      const samples = []
      let hits = []
      for (let trial = 0; trial < 21; trial++) {
        const start = performance.now()
        hits = records.filter(({ quote, note }) =>
          normalize(quote).includes(query) || normalize(note).includes(query),
        )
        if (trial) samples.push(performance.now() - start)
      }
      samples.sort((a, b) => a - b)
      return { count: hits.length, median: (samples[9] + samples[10]) / 2, p95: samples[18] }
    })
  })
  assert.deepEqual(rows.map((row) => row.count), [1000, 400, 10000, 0])
  console.log('PASS 10k search (count, median and p95 ms)', JSON.stringify(rows))
}
