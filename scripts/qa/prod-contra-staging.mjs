/**
 * Levanta un BUILD de producción (`next start -p 3100`) contra la base de
 * STAGING, para medir rendimiento sin tocar producción.
 *
 *   npm run build
 *   MAESTRIA_RAIZ_ENV="C:/ruta/al/repo" node scripts/qa/prod-contra-staging.mjs [--puerto=3100]
 *
 * Misma lógica que scripts/dev-staging.mjs: lee `.env.staging.local` y
 * `.env.local` (de la carpeta `MAESTRIA_RAIZ_ENV`, o del cwd si no está) y se
 * niega a arrancar si falta staging o si su base es la misma que la de
 * producción. Nunca imprime el contenido de los .env.
 *
 * Los valores de staging pisan a los de `.env.local` (Next no pisa una
 * variable que ya está en el entorno); lo que staging no define sigue saliendo
 * de `.env.local`.
 */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const raiz = process.env.MAESTRIA_RAIZ_ENV || process.cwd()

function leer(archivo) {
  const ruta = join(raiz, archivo)
  if (!existsSync(ruta)) return {}
  return Object.fromEntries(
    readFileSync(ruta, 'utf8')
      .split(/\r?\n/)
      .map((linea) => linea.match(/^([A-Z0-9_]+)=(.*)$/))
      .filter(Boolean)
      .map(([, clave, valor]) => [clave, valor.replace(/^["']|["']$/g, '')]),
  )
}

const hostDe = (url) => {
  try {
    return new URL(url).host
  } catch {
    return null
  }
}

const staging = leer('.env.staging.local')
const local = leer('.env.local')

if (!staging.DATABASE_URL) {
  console.error('Falta .env.staging.local con DATABASE_URL (carpeta de MAESTRIA_RAIZ_ENV o cwd). Ver docs/staging.md §2.')
  process.exit(1)
}

const hostStaging = hostDe(staging.DATABASE_URL)
if (!hostStaging || hostStaging === hostDe(local.DATABASE_URL)) {
  console.error('La DATABASE_URL de .env.staging.local apunta a la misma base que .env.local. No arranco.')
  process.exit(1)
}

const puerto = process.argv.find((a) => a.startsWith('--puerto='))?.slice(9) ?? '3100'
console.log(`→ next start (build de producción) contra STAGING · ${hostStaging} · puerto ${puerto}`)

const hijo = spawn('npx', ['next', 'start', '-p', puerto], {
  stdio: 'inherit',
  shell: true,
  // `.env.local` queda como base; staging manda. DEV_LOGIN nunca se hereda.
  env: { ...process.env, ...local, ...staging, DEV_LOGIN: '' },
})
hijo.on('exit', (codigo) => process.exit(codigo ?? 0))
