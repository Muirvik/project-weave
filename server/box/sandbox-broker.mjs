// The only door between Weave and the Docker of its host (docs/accounts.md,
// "Sandboxes"). Whoever holds Docker's socket is root on the host, so Weave never gets
// it: this small program does, in a container of its own with no network, and answers on
// a socket of its own. It knows just what server/sandbox.calx and server/fence.calx ask
// for. A container isn't made from what was asked but written anew here, so whatever
// isn't in this file (privileged, devices, the host's folders or network, another image)
// can't be asked for, and only containers that carry this instance's label are touched.
import { createServer, request as httpRequest } from 'node:http'
import { chmodSync, rmSync } from 'node:fs'
import { connect } from 'node:net'
import { pathToFileURL } from 'node:url'

export const LABEL = 'weave.sandbox'
export const ROLE = 'weave.sandbox.role'

const ID = '[A-Za-z0-9][A-Za-z0-9_.-]{0,127}'
const NAME = /^loom-u_[A-Za-z0-9]{1,40}(-a_[A-Za-z0-9]{1,40})?$/
const SEEN = /^sandboxes\/u_[A-Za-z0-9]{1,40}(\.private\/a_[A-Za-z0-9]{1,40})?$/
const IP = /^(?:\d{1,3}(?:\.\d{1,3}){3}|[0-9a-fA-F:]+)$/
const CIDR = /^(?:\d{1,3}(?:\.\d{1,3}){3}\/(?:[0-9]|[12][0-9]|3[0-2])|[0-9a-fA-F:]+\/(?:[0-9]|[1-9][0-9]|1[01][0-9]|12[0-8]))$/
// The exact fence script (server/fence.calx): the broker supplies it itself so
// nothing calling the socket can run arbitrary commands as root with NET_ADMIN.
const FENCE_RULES = `
set -eu
conf=$1; gate=$2; port=$3; shift 3
if ip -4 rule show | grep -q '^1001:'; then exit 0; fi
v6=; [ -e /proc/net/if_inet6 ] && v6=1
fam() { case $1 in *:*) echo 6 ;; *) echo 4 ;; esac; }
add() { f=$1; shift; if [ "$f" = 6 ] && [ -z "$v6" ]; then return 0; fi; ip -"$f" rule add "$@"; }
for ns in $(sed -n 's/^[[:space:]]*nameserver[[:space:]][[:space:]]*\\([0-9A-Fa-f.:]*\\).*/\\1/p' "$conf"); do
  add "$(fam "$ns")" to "$ns" ipproto 17 dport 53 lookup main priority 1000
  add "$(fam "$ns")" to "$ns" ipproto 6 dport 53 lookup main priority 1000
done
if [ -n "$gate" ]; then add "$(fam "$gate")" to "$gate" ipproto 6 dport "$port" lookup main priority 1000; fi
for a in "$@"; do add "$(fam "$a")" to "$a" unreachable priority 1001; done
`
// What root in a sandbox needs to install packages, and no more: nothing that reaches the
// network's settings, raw packets, devices, mounts, other processes or the kernel.
export const SUDO_CAPS = ['CHOWN', 'DAC_OVERRIDE', 'FOWNER', 'FSETID', 'KILL', 'SETGID', 'SETUID', 'SETPCAP', 'AUDIT_WRITE', 'NET_BIND_SERVICE']
const MEMORY = 2 * 1024 ** 3
const CPUS = 2e9
const PIDS = 512
const MOST = 64

export class Refused extends Error {
  constructor(message, status = 403) {
    super(message)
    this.status = status
  }
}

const strings = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [])

function mounts(binds, c) {
  const out = []
  for (const bind of strings(binds)) {
    const [from, to] = bind.split(':')
    if (from !== to) throw new Refused('a sandbox sees a folder only at its own path')
    if (from === `${c.data}/acp`) {
      out.push({ Type: 'volume', Source: c.volume, Target: from, ReadOnly: true, VolumeOptions: { NoCopy: true, Subpath: 'acp' } })
      // The logins beside the agent programs stay out, whatever was asked.
      out.push({ Type: 'tmpfs', Target: `${from}/logins`, TmpfsOptions: { SizeBytes: 65536, Mode: 0o555 } })
      continue
    }
    const sub = from.startsWith(`${c.data}/`) ? from.slice(c.data.length + 1) : ''
    if (!SEEN.test(sub)) throw new Refused(`a sandbox can't see ${from}`)
    out.push({ Type: 'volume', Source: c.volume, Target: from, ReadOnly: false, VolumeOptions: { NoCopy: true, Subpath: sub } })
  }
  return out
}

/** The person's or agent's sandbox `name`, as Docker is to make it. */
export function sandboxBody(name, asked, c) {
  if (!NAME.test(name)) throw new Refused(`${name} isn't a sandbox's name`)
  const host = asked.HostConfig ?? {}
  // Weave asks again without it, and says so in its log.
  if (host.StorageOpt && Object.keys(host.StorageOpt).length > 0) throw new Refused("storage-opt isn't available here", 400)
  const labels = { [LABEL]: c.project, [ROLE]: 'box' }
  for (const [k, v] of Object.entries(asked.Labels ?? {})) {
    if (k.startsWith('loom.') && typeof v === 'string') labels[k] = v
  }
  const sudo = labels['loom.sudo'] === '1'
  const closed = host.NetworkMode === 'none'
  return {
    Image: c.image,
    Entrypoint: ['sleep'],
    Cmd: ['infinity'],
    User: c.user,
    Env: strings(asked.Env),
    WorkingDir: typeof asked.WorkingDir === 'string' ? asked.WorkingDir : '',
    Labels: labels,
    HostConfig: {
      Init: true,
      NetworkMode: closed ? 'none' : c.network,
      // So the sandbox still answers for its address behind the fence (server/sandbox.calx, `isolation`).
      Sysctls: closed ? {} : { 'net.ipv4.conf.all.rp_filter': '0', 'net.ipv4.conf.default.rp_filter': '0' },
      Mounts: mounts(host.Binds, c),
      CapDrop: ['ALL'],
      CapAdd: sudo ? SUDO_CAPS : [],
      SecurityOpt: sudo ? [] : ['no-new-privileges'],
      Privileged: false,
      Memory: MEMORY,
      NanoCpus: CPUS,
      PidsLimit: PIDS,
      LogConfig: { Type: 'json-file', Config: { 'max-size': '1m', 'max-file': '1' } },
    },
  }
}

/** The container that fences the network of the sandbox with the id `target`, and ends. */
export function fenceBody(target, asked, c) {
  const cmd = strings(asked.Cmd)
  if (cmd.length < 7 || cmd.length > 128 || cmd[0] !== '-c' || cmd[2] !== 'loom' || cmd[3] !== '/etc/resolv.conf') {
    throw new Refused("that isn't the fence")
  }
  const gateHost = cmd[4]
  const gatePort = cmd[5]
  if (gateHost !== '' && !IP.test(gateHost)) throw new Refused("that isn't a gate address")
  if (gatePort !== '' && !(/^\d{1,5}$/.test(gatePort) && Number(gatePort) >= 1 && Number(gatePort) <= 65535)) {
    throw new Refused("that isn't a gate port")
  }
  if ((gateHost === '') !== (gatePort === '')) throw new Refused("gate address and port go together")
  const blocked = cmd.slice(6)
  for (const net of blocked) {
    if (!CIDR.test(net)) throw new Refused(`that isn't a fenced range: ${net}`)
  }
  return {
    Image: c.image,
    Entrypoint: ['sh'],
    Cmd: ['-c', FENCE_RULES, 'loom', '/etc/resolv.conf', gateHost, gatePort, ...blocked],
    User: '0:0',
    AttachStdout: true,
    AttachStderr: true,
    Labels: { [LABEL]: c.project, [ROLE]: 'fence' },
    HostConfig: {
      AutoRemove: true,
      NetworkMode: `container:${target}`,
      CapDrop: ['ALL'],
      CapAdd: ['NET_ADMIN'],
      SecurityOpt: ['no-new-privileges'],
      Privileged: false,
      ReadonlyRootfs: true,
      Memory: 256 * 1024 ** 2,
      NanoCpus: 1e9,
      PidsLimit: 64,
    },
  }
}

/** What runs in a sandbox: never as another user than its own, and never privileged. */
export function execBody(asked) {
  return {
    AttachStdin: asked.AttachStdin === true,
    AttachStdout: asked.AttachStdout === true,
    AttachStderr: asked.AttachStderr === true,
    Tty: false,
    Env: strings(asked.Env),
    Cmd: strings(asked.Cmd),
    WorkingDir: typeof asked.WorkingDir === 'string' ? asked.WorkingDir : '',
    Privileged: false,
  }
}

const parse = (text) => {
  let v
  try {
    v = text ? JSON.parse(text) : {}
  } catch {
    throw new Refused("that isn't JSON", 400)
  }
  if (v === null || typeof v !== 'object' || Array.isArray(v)) throw new Refused("that isn't an object", 400)
  return v
}

export function broker(c) {
  // Asks Docker, and gives its status and its JSON.
  const ask = (path, method = 'GET') =>
    new Promise((resolve, reject) => {
      const r = httpRequest({ socketPath: c.docker, path, method, headers: { host: 'docker' } }, (res) => {
        const parts = []
        res.on('data', (d) => parts.push(d))
        res.on('error', reject)
        res.on('end', () => {
          let json = null
          try {
            json = JSON.parse(Buffer.concat(parts).toString())
          } catch {
            json = null
          }
          resolve({ status: res.statusCode ?? 500, json })
        })
      })
      r.on('error', reject)
      r.end()
    })

  // The full id of this instance's container `ref`. Every later call names that id, so
  // nothing can take the name's place in between.
  const own = async (ref, role) => {
    const { status, json } = await ask(`/containers/${ref}/json`)
    const labels = json?.Config?.Labels ?? {}
    if (status !== 200 || labels[LABEL] !== c.project) throw new Refused(`No such container: ${ref}`, 404)
    if (role && labels[ROLE] !== role) throw new Refused("only a sandbox takes that")
    return json.Id
  }

  const ownExec = async (id) => {
    const { status, json } = await ask(`/exec/${id}/json`)
    if (status !== 200) throw new Refused(`No such exec instance: ${id}`, 404)
    await own(json.ContainerID, 'box')
    return id
  }

  // What `method` on `url` becomes for Docker: a path, and a body if it takes one.
  const plan = async (method, url, text) => {
    const u = new URL(url, 'http://docker')
    const m = /^(\/v1\.\d{1,3})?(\/.*)$/.exec(u.pathname)
    if (!m) throw new Refused('unknown path', 404)
    const v = m[1] ?? ''
    const path = m[2]
    const q = u.searchParams
    const is = (verb, pattern) => (method === verb ? new RegExp(`^${pattern}$`).exec(path) : null)
    let hit
    if ((method === 'GET' || method === 'HEAD') && path === '/_ping') return { path: '/_ping' }
    if (is('GET', '/version')) return { path: `${v}/version` }

    if (is('GET', '/containers/json')) {
      const filters = parse(q.get('filters') ?? '')
      const label = Array.isArray(filters.label) ? strings(filters.label) : Object.keys(filters.label ?? {})
      label.push(`${LABEL}=${c.project}`)
      return { path: `${v}/containers/json?all=${q.get('all') === '1' ? 1 : 0}&filters=${encodeURIComponent(JSON.stringify({ label }))}` }
    }
    if ((hit = is('GET', `/containers/(${ID})/json`))) return { path: `${v}/containers/${await own(hit[1])}/json` }
    if (is('POST', '/containers/create')) {
      const asked = parse(text)
      const name = q.get('name') ?? ''
      const mode = asked.HostConfig?.NetworkMode ?? ''
      if (name === '' && typeof mode === 'string' && mode.startsWith('container:')) {
        const ref = mode.slice('container:'.length)
        if (!new RegExp(`^${ID}$`).test(ref)) throw new Refused("that isn't a sandbox")
        return { path: `${v}/containers/create`, body: fenceBody(await own(ref, 'box'), asked, c) }
      }
      const body = sandboxBody(name, asked, c)
      const there = await ask(`/containers/json?all=1&filters=${encodeURIComponent(JSON.stringify({ label: [`${LABEL}=${c.project}`] }))}`)
      if (Array.isArray(there.json) && there.json.length >= MOST) throw new Refused(`there are ${MOST} sandboxes already`, 409)
      return { path: `${v}/containers/create?name=${encodeURIComponent(name)}`, body }
    }
    if ((hit = is('POST', `/containers/(${ID})/start`))) return { path: `${v}/containers/${await own(hit[1])}/start` }
    if ((hit = is('POST', `/containers/(${ID})/stop`))) {
      const t = /^\d{1,3}$/.test(q.get('t') ?? '') ? `?t=${q.get('t')}` : ''
      return { path: `${v}/containers/${await own(hit[1])}/stop${t}` }
    }
    if ((hit = is('POST', `/containers/(${ID})/wait`))) {
      const condition = ['removed', 'next-exit', 'not-running'].includes(q.get('condition')) ? q.get('condition') : 'not-running'
      return { path: `${v}/containers/${await own(hit[1])}/wait?condition=${condition}` }
    }
    if ((hit = is('POST', `/containers/(${ID})/attach`))) {
      return { path: `${v}/containers/${await own(hit[1], 'fence')}/attach?stream=1&stdout=1&stderr=1` }
    }
    if ((hit = is('DELETE', `/containers/(${ID})`))) return { path: `${v}/containers/${await own(hit[1])}?force=1` }
    if ((hit = is('POST', `/containers/(${ID})/exec`))) {
      return { path: `${v}/containers/${await own(hit[1], 'box')}/exec`, body: execBody(parse(text)) }
    }
    if ((hit = is('POST', '/exec/([0-9a-f]{64})/start'))) {
      return { path: `${v}/exec/${await ownExec(hit[1])}/start`, body: { Detach: parse(text).Detach === true, Tty: false } }
    }
    if ((hit = is('GET', '/exec/([0-9a-f]{64})/json'))) return { path: `${v}/exec/${await ownExec(hit[1])}/json` }
    if ((hit = is('GET', '/images/(.+)/json'))) {
      if (decodeURIComponent(hit[1]) !== c.image) throw new Refused(`No such image: ${decodeURIComponent(hit[1])}`, 404)
      return { path: `${v}/images/${hit[1]}/json` }
    }
    throw new Refused(`Weave's sandboxes don't take ${method} ${path}`)
  }

  const refusal = (e, method, url) => {
    const status = e instanceof Refused ? e.status : 502
    if (status !== 404 && status !== 400) console.error(`refused: ${method} ${String(url).split('?')[0]}: ${e.message}`)
    return { status, body: JSON.stringify({ message: status === 502 ? 'the host\'s Docker did not answer' : e.message }) }
  }

  const server = createServer((req, res) => {
    const parts = []
    let size = 0
    req.on('data', (d) => {
      size += d.length
      if (size > c.most) req.destroy()
      else parts.push(d)
    })
    req.on('error', () => {})
    req.on('end', async () => {
      try {
        const p = await plan(req.method, req.url, Buffer.concat(parts).toString())
        const body = p.body === undefined ? null : JSON.stringify(p.body)
        const headers = { host: 'docker' }
        if (body !== null) Object.assign(headers, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) })
        const up = httpRequest({ socketPath: c.docker, path: p.path, method: req.method, headers }, (r) => {
          res.writeHead(r.statusCode ?? 502, r.headers)
          // A wait says it has begun by its headers, long before it has a body.
          res.flushHeaders()
          r.pipe(res)
        })
        up.on('error', (e) => {
          if (!res.headersSent) {
            const no = refusal(e, req.method, req.url)
            res.writeHead(no.status, { 'content-type': 'application/json' })
            res.end(no.body)
          } else res.destroy()
        })
        res.on('close', () => up.destroy())
        up.end(body ?? undefined)
      } catch (e) {
        const no = refusal(e, req.method, req.url)
        res.writeHead(no.status, { 'content-type': 'application/json' })
        res.end(no.body)
      }
    })
  })

  // `exec` and `attach` turn into a plain stream both ways once Docker has said yes. The
  // request's own body, if any, comes first on the socket.
  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy())
    const length = Number(req.headers['content-length'] ?? 0)
    let got = head
    const go = async () => {
      socket.pause()
      try {
        const p = await plan(req.method, req.url, got.subarray(0, length).toString())
        if (!/\/(attach|start)(\?|$)/.test(p.path)) throw new Refused("that isn't a stream")
        const body = p.body === undefined ? '' : JSON.stringify(p.body)
        const up = connect({ path: c.docker, allowHalfOpen: true })
        up.on('error', () => socket.destroy())
        up.on('close', () => socket.destroySoon())
        socket.on('close', () => up.destroy())
        up.write(`${req.method} ${p.path} HTTP/1.1\r\nHost: docker\r\nConnection: Upgrade\r\nUpgrade: tcp\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`)
        if (got.length > length) up.write(got.subarray(length))
        socket.pipe(up)
        up.pipe(socket)
      } catch (e) {
        const no = refusal(e, req.method, req.url)
        socket.end(`HTTP/1.1 ${no.status} Refused\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(no.body)}\r\nConnection: close\r\n\r\n${no.body}`)
      }
    }
    if (!Number.isInteger(length) || length < 0 || length > c.most) return socket.destroy()
    if (got.length >= length) return void go()
    const more = (d) => {
      got = Buffer.concat([got, d])
      if (got.length < length) return
      socket.off('data', more)
      void go()
    }
    socket.on('data', more)
  })
  server.requestTimeout = 0
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const need = (name) => {
    const v = process.env[name]
    if (!v) {
      console.error(`${name} isn't set`)
      process.exit(1)
    }
    return v
  }
  const c = {
    project: need('WEAVE_BOX_PROJECT'),
    image: need('WEAVE_SANDBOX_IMAGE'),
    network: need('WEAVE_BOX_NETWORK'),
    volume: need('WEAVE_BOX_VOLUME'),
    data: process.env.WEAVE_BOX_DATA ?? '/data',
    user: process.env.WEAVE_BOX_USER ?? '1000',
    docker: '/var/run/docker.sock',
    most: 16 * 1024 * 1024,
  }
  const at = process.env.WEAVE_BOX_SOCKET ?? '/run/weave/docker.sock'
  rmSync(at, { force: true })
  const server = broker(c)
  server.listen(at, () => {
    // Weave's own user connects; the folder it's in is shared with nothing else.
    chmodSync(at, 0o666)
    console.log(`sandboxes of ${c.project}: answering on ${at}`)
  })
  for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => process.exit(0))
}
