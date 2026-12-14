import { createHash } from 'node:crypto'
import { isIP } from 'node:net'

const windowMs = 15 * 60_000
const keyFor = address => createHash('sha256').update(address).digest('hex')

export function clientAddress(req, trustProxy = false) {
  const forwarded = req.headers['x-real-ip']
  const address = trustProxy && isIP(forwarded) ? forwarded : req.socket.remoteAddress
  return address.replace(/^::ffff:(?=\d+\.)/i, '')
}

function retry(ms) {
  const retryAfter = Math.max(1, Math.ceil(ms / 1000))
  return Object.assign(new Error('登录验证已限流，请在 '+retryAfter+' 秒后重试'), { status: 429, retryAfter })
}

// Single administrator, one server process. Check the limit before running scrypt.
export function loginGuard(db, now = Date.now) {
  db.exec('CREATE TABLE IF NOT EXISTS login_failures (source TEXT NOT NULL, at INTEGER NOT NULL)')
  const clean = db.prepare('DELETE FROM login_failures WHERE at <= ?')
  const list = db.prepare('SELECT source, at FROM login_failures WHERE at > ? ORDER BY at DESC')
  const add = db.prepare('INSERT INTO login_failures VALUES (?, ?)')
  const clear = db.prepare('DELETE FROM login_failures WHERE source = ?')
  let busy = false

  function remaining(address) {
    const t = now()
    const rows = list.all(t - windowMs * 2)
    const key = keyFor(address)
    const local = rows.filter(row => row.source === key)
    const global = rows.filter(row => row.at > t - windowMs)
    const localUntil = local.length >= 5 && local[0].at - local[4].at < windowMs
      ? local[0].at + windowMs : 0
    // A short, capped account-wide cooldown avoids indefinite account lockout.
    const globalUntil = global.length >= 12
      ? global[0].at + Math.min(60_000, 5000 * 2 ** (global.length - 12)) : 0
    return Math.max(0, localUntil - t, globalUntil - t)
  }
  async function verify(address, operation) {
    if (busy) throw retry(1000)
    const delay = remaining(address)
    if (delay) throw retry(delay)
    busy = true
    try {
      const result = await operation()
      clear.run(keyFor(address))
      return result
    } catch (error) {
      if (error.status === 401) {
        add.run(keyFor(address), now())
        const delay = remaining(address)
        if (delay) throw retry(delay)
      }
      throw error
    } finally {
      busy = false
    }
  }
  function sweep() { clean.run(now() - windowMs * 2) }
  sweep()
  return { verify, sweep, remaining }
}
