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
 * Sólo se usa `.env.staging.local`. De `.env.local` (producción) se toman las
 * claves de IA y nada más; los mails quedan apagados.
 *
 * `--sin-ia` (EQC2.1): no lee `.env.local` ni presta ninguna clave, y vacía las que haya en el entorno: para medir sin gastar y en una
 * carpeta que no tiene ese archivo. Sin él no hay host de producción con qué comparar, así que manda `deployment_env`, que se exige igual. Además de comparar los
 * hosts, lee la fila `deployment_env` de la base y exige `staging`.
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
const sinIa = process.argv.includes('--sin-ia')
const local = sinIa ? {} : leer('.env.local')

if (!staging.DATABASE_URL || !staging.AUTH_SECRET) {
  console.error('.env.staging.local tiene que definir DATABASE_URL y AUTH_SECRET (carpeta de MAESTRIA_RAIZ_ENV o cwd). Ver docs/staging.md §2.')
  process.exit(1)
}

const hostStaging = hostDe(staging.DATABASE_URL)
const hostProduccion = hostDe(local.DATABASE_URL)
if (!hostStaging || (!sinIa && (!hostProduccion || hostStaging === hostProduccion))) {
  console.error('No puedo comprobar que staging y producción sean bases distintas (falta DATABASE_URL en alguno de los dos archivos, o es la misma). No arranco.')
  process.exit(1)
}

// La fila `deployment_env` es la fuente de verdad de qué es una base (CLAUDE.md, «Environments»).
const { neon } = await import('@neondatabase/serverless')
let ambiente = null
try {
  const filas = await neon(staging.DATABASE_URL)`SELECT environment FROM deployment_env LIMIT 1`
  ambiente = filas[0]?.environment ?? null
} catch {
  ambiente = null
}
if (ambiente !== 'staging') {
  console.error(`La base de .env.staging.local no se declara «staging» en deployment_env (dice: ${ambiente ?? 'nada'}). No arranco.`)
  process.exit(1)
}

const puerto = process.argv.find((a) => a.startsWith('--puerto='))?.slice(9) ?? '3100'
console.log(`→ next start (build de producción) contra STAGING · ${hostStaging} · puerto ${puerto}`)

// Sólo staging, más una lista explícita y corta de `.env.local`: las claves de IA.
// Nada de producción pasa de largo: ni AUTH_SECRET, ni AUTH_URL, ni mails, pagos, webhooks o CRON_SECRET.
const DE_PRODUCCION = ['ANTHROPIC_API_KEY', 'GOOGLE_GENERATIVE_AI_API_KEY', 'AI_GATEWAY_API_KEY']
const prestadas = Object.fromEntries(DE_PRODUCCION.filter((k) => local[k]).map((k) => [k, local[k]]))

const hijo = spawn('npx', ['next', 'start', '-p', puerto], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, ...prestadas, ...staging, ...(sinIa ? Object.fromEntries(DE_PRODUCCION.map((k) => [k, ''])) : {}), DEV_LOGIN: '', MAESTRIA_MAILS_ACTIVOS: '' },
})
hijo.on('exit', (codigo) => process.exit(codigo ?? 0))
