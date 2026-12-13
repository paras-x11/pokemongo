/**
 * Sets the local admin password for `npm run dev`.
 *
 *   npm run local-password
 *
 * You type the password twice (it is not shown on screen and not kept in the terminal history).
 * Only a one-way hash is written to .env as LOCAL_ADMIN_HASH. The password itself is never saved.
 * Run it again any time to change the password.
 */
import { randomBytes, scryptSync } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const MIN = 12
const SCRYPT = { N: 16384, r: 8, p: 1 } // must match vite-plugins/local-admin-core.ts

export function hashPassword(password, salt = randomBytes(16)) {
  return `scrypt$${salt.toString('hex')}$${scryptSync(password, salt, 64, SCRYPT).toString('hex')}`
}

/** Put LOCAL_ADMIN_HASH=... in the text of an .env file, replacing an older line. */
export function setEnvValue(text, key, value) {
  const line = `${key}=${value}`
  const re = new RegExp(`^${key}=.*$`, 'm')
  if (re.test(text)) return text.replace(re, () => line)
  const sep = text.length === 0 || text.endsWith('\n') ? '' : '\n'
  return `${text}${sep}${line}\n`
}

export function askHidden(question) {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin
    if (!stdin.isTTY) return reject(new Error('Run this in a normal terminal window (it needs to hide what you type).'))
    process.stdout.write(question)
    stdin.setRawMode(true)
    stdin.resume()
    stdin.setEncoding('utf8')
    let value = ''
    const finish = () => {
      stdin.setRawMode(false)
      stdin.pause()
      stdin.off('data', onData)
      process.stdout.write('\n')
    }
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          finish()
          return resolve(value)
        }
        if (ch === '\u0003') {
          finish()
          return reject(new Error('Cancelled.'))
        }
        if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1)
        else value += ch
      }
    }
    stdin.on('data', onData)
  })
}

async function main() {
  const envPath = join(process.cwd(), '.env')
  const first = await askHidden(`New local password (${MIN} to 200 characters): `)
  if (first.length < MIN || first.length > 200 || !first.trim()) {
    throw new Error(`Use ${MIN} to 200 characters and include at least one non-space character.`)
  }
  const second = await askHidden('Type it again: ')
  if (first !== second) throw new Error('The two passwords are not the same. Nothing was changed.')
  const text = existsSync(envPath) ? readFileSync(envPath, 'utf8') : ''
  writeFileSync(envPath, setEnvValue(text, 'LOCAL_ADMIN_HASH', hashPassword(first)), 'utf8')
  console.log('Done. The password hash was saved in .env. Restart "npm run dev", then sign in with the password.')
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  main().catch((e) => {
    console.error(e.message)
    process.exit(1)
  })
}
