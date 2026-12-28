// The broker against a stand-in for Docker: what it passes on, and what it refuses.
//
//     node --test server/box/sandbox-broker.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, request } from 'node:http'
import { mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { broker, LABEL, ROLE } from './sandbox-broker.mjs'

const dir = mkdtempSync(join(tmpdir(), 'broker-'))
const c = { project: 'p', image: 'weave:1', network: 'p-boxes', volume: 'p_weave-data', data: '/data', user: '1000', docker: join(dir, 'docker.sock'), most: 1 << 20 }
const MINE = 'a'.repeat(64)
const labels = { mine: { [LABEL]: 'p', [ROLE]: 'box' }, theirs: { [LABEL]: 'other', [ROLE]: 'box' }, plain: {} }
const seen = []

const docker = createServer((req, res) => {
  let text = ''
  req.on('data', (d) => (text += d))
  req.on('end', () => {
    const name = /^\/containers\/([^/]+)\/json/.exec(req.url)?.[1]
    if (name && name !== 'json') {
      const l = name === MINE ? labels.mine : labels[name]
      res.writeHead(l ? 200 : 404).end(JSON.stringify(l ? { Id: MINE, Config: { Labels: l } } : {}))
      return
    }
    if (req.url.startsWith('/containers/json')) return res.writeHead(200).end('[]')
    seen.push({ method: req.method, url: req.url, body: text ? JSON.parse(text) : null })
    // As Docker does: a wait's headers come at once, its body much later.
    if (req.url.includes('/wait')) return void (res.writeHead(200), res.flushHeaders())
    res.writeHead(201).end('{"Id":"x"}')
  })
})
const door = broker(c)
await new Promise((r) => docker.listen(c.docker, r))
await new Promise((r) => door.listen(join(dir, 'door.sock'), r))
test.after(() => {
  docker.closeAllConnections()
  door.closeAllConnections()
  docker.close()
  door.close()
})

const ask = (method, path, body) =>
  new Promise((resolve, reject) => {
    const r = request({ socketPath: join(dir, 'door.sock'), method, path: `/v1.47${path}` }, (res) => {
      resolve(res.statusCode)
      if (path.includes('/wait')) res.destroy()
      else res.resume()
    })
    r.on('error', reject)
    r.end(body ? JSON.stringify(body) : undefined)
  })

const make = (host = {}, more = {}, name = 'loom-u_1') => ask('POST', `/containers/create?name=${name}`, { Image: c.image, HostConfig: host, ...more })

test('a sandbox is written anew, so nothing asked for beyond it gets through', async () => {
  seen.length = 0
  const asked = { Privileged: true, CapAdd: ['SYS_ADMIN'], NetworkMode: 'host', PidMode: 'host', Sysctls: { 'net.ipv4.ip_forward': '1' }, Devices: [{ PathOnHost: '/dev/sda' }], Binds: ['/data/sandboxes/u_1:/data/sandboxes/u_1:Z', '/data/acp:/data/acp:ro'] }
  assert.equal(await make(asked, { Image: 'evil', User: '0', Entrypoint: ['sh'] }), 201)
  const { body } = seen[0]
  assert.equal(body.Image, c.image)
  assert.equal(body.User, '1000')
  assert.deepEqual(body.Entrypoint, ['sleep'])
  assert.equal(body.HostConfig.Privileged, false)
  assert.equal(body.HostConfig.NetworkMode, 'p-boxes')
  assert.deepEqual(body.HostConfig.CapAdd, [])
  assert.deepEqual(body.HostConfig.SecurityOpt, ['no-new-privileges'])
  assert.deepEqual(body.HostConfig.Sysctls, { 'net.ipv4.conf.all.rp_filter': '0', 'net.ipv4.conf.default.rp_filter': '0' })
  assert.equal(body.HostConfig.PidMode, undefined)
  assert.equal(body.HostConfig.Devices, undefined)
  assert.equal(body.HostConfig.Binds, undefined)
  assert.deepEqual(body.HostConfig.Mounts.map((m) => [m.Type, m.VolumeOptions?.Subpath ?? m.Target, m.ReadOnly]), [['volume', 'sandboxes/u_1', false], ['volume', 'acp', true], ['tmpfs', '/data/acp/logins', undefined]])
  assert.equal(body.Labels[LABEL], 'p')
})

test("no folder but the sandbox's own", async () => {
  for (const bind of ['/:/', '/etc:/etc', '/data:/data', '/data/loom.db:/data/loom.db', '/data/sandboxes/u_1/../..:/data/sandboxes/u_1/../..', '/data/sandboxes/u_1:/x', '/var/run/docker.sock:/var/run/docker.sock']) {
    assert.equal(await make({ Binds: [bind] }), 403, bind)
  }
  assert.equal(await make({}, {}, 'weave-weave-1'), 403)
})

test("only this instance's containers", async () => {
  for (const other of ['theirs', 'plain', 'none']) {
    assert.equal(await ask('POST', `/containers/${other}/stop`), 404)
    assert.equal(await ask('DELETE', `/containers/${other}`), 404)
    assert.equal(await ask('POST', `/containers/${other}/exec`, { Cmd: ['id'] }), 404)
  }
  assert.equal(await ask('POST', '/containers/mine/stop'), 201)
  seen.length = 0
  assert.equal(await ask('POST', '/containers/mine/exec', { Cmd: ['id'], User: '0', Privileged: true }), 201)
  assert.equal(seen[0].body.User, undefined)
  assert.equal(seen[0].body.Privileged, false)
})

test('nothing else of Docker', async () => {
  for (const [m, p] of [['GET', '/images/json'], ['POST', '/images/create?fromImage=x'], ['POST', '/build'], ['GET', '/volumes'], ['POST', '/networks/create'], ['GET', '/info'], ['GET', '/secrets'], ['PUT', '/containers/mine/archive?path=/'], ['GET', '/containers/mine/logs']]) {
    assert.equal(await ask(m, p), 403, `${m} ${p}`)
  }
})

test('a wait answers at once', { timeout: 3000 }, async () => {
  assert.equal(await ask('POST', '/containers/mine/wait?condition=next-exit'), 200)
})

test('a fence container runs only the broker fence script with checked ranges', async () => {
  seen.length = 0
  const ok = await ask('POST', '/containers/create', {
    Image: c.image,
    Cmd: ['-c', 'ignored caller script', 'loom', '/etc/resolv.conf', '172.30.246.2', '4000', '10.0.0.0/8', 'fc00::/7'],
    HostConfig: { NetworkMode: 'container:mine', CapAdd: ['NET_ADMIN'] },
  })
  assert.equal(ok, 201)
  assert.equal(seen[0].body.Cmd[0], '-c')
  assert.ok(seen[0].body.Cmd[1].includes('unreachable priority 1001'))
  assert.ok(!seen[0].body.Cmd[1].includes('ignored caller script'))
  assert.deepEqual(seen[0].body.Cmd.slice(2), ['loom', '/etc/resolv.conf', '172.30.246.2', '4000', '10.0.0.0/8', 'fc00::/7'])
  for (const bad of [
    ['-c', 'ip rule del priority 1001'],
    ['-c', 'x', 'loom', '/etc/passwd', '', '', '10.0.0.0/8'],
    ['-c', 'x', 'loom', '/etc/resolv.conf', '172.30.246.2;id', '4000', '10.0.0.0/8'],
    ['-c', 'x', 'loom', '/etc/resolv.conf', '172.30.246.2', '99999', '10.0.0.0/8'],
    ['-c', 'x', 'loom', '/etc/resolv.conf', '172.30.246.2', '4000', '10.0.0.0/8;id'],
  ]) {
    assert.equal(
      await ask('POST', '/containers/create', { Image: c.image, Cmd: bad, HostConfig: { NetworkMode: 'container:mine' } }),
      403,
      bad.join(' '),
    )
  }
})
