import { createServer } from 'node:http'
import { once } from 'node:events'
import assert from 'node:assert/strict'

// Local deny-only proxy for a disposable browser. Count attempts without
// retaining request URLs, headers or bodies. Never forward a connection.
export async function startSink() {
  let attempts = 0
  let unattributed = 0
  // Also observed with no extension loaded on Chrome for Testing 156.
  // Block these too. Never treat a shared destination as proof of origin.
  function count(host) {
    if (['accounts.google.com:443', 'update.googleapis.com:443', 'update.googleapis.com'].includes(host)) {
      unattributed++
    } else {
      if (host === 'content-autofill.googleapis.com:443') console.warn('Blocked browser Autofill endpoint')
      attempts++
    }
  }
  let control = false
  let navigating = false
  let fixtureTunnels = 0
  const server = createServer((request, response) => {
    if (!control && request.url === 'http://control.invalid/') control = true
    else count(request.headers.host)
    response.writeHead(403, { Connection: 'close', 'Content-Type': 'text/html' }).end('<link rel="icon" href="data:,">blocked')
  })
  server.on('connect', (request, socket) => {
    // Browsers may preconnect before Playwright fulfills a navigation.
    // Count those separately only during the synthetic site exercise.
    if (navigating && ['fixture.invalid:443', 'embedded.invalid:443'].includes(request.url)) {
      fixtureTunnels++
    } else {
      count(request.url)
    }
    socket.on('error', () => socket.destroy())
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return {
    url: 'http://127.0.0.1:' + server.address().port,
    async verify(context) {
      const page = await context.newPage()
      const response = await page.goto('http://control.invalid/')
      assert.equal(response?.status(), 403)
      assert.ok(control, 'Browser did not reach the local sink')
      await page.close()
    },
    beginFixtureNavigation() {
      assert.equal(attempts, 0, 'Unexpected proxy traffic before navigation')
      navigating = true
    },
    check() {
      assert.equal(attempts, 0, 'Unexpected browser proxy traffic')
      console.log('Blocked fixture tunnels', fixtureTunnels)
      if (unattributed) {
        console.warn('INCONCLUSIVE blocked requests to browser baseline hosts', unattributed)
        if (process.env.STRICT_PROXY === '1') assert.fail('Unattributed proxy activity')
      } else {
        console.log('PASS no unexpected proxy traffic')
      }
    },
    close() {
      server.close()
      server.closeAllConnections()
    },
  }
}
