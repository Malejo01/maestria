// CP5 · LS504 — La regresión e2e completa sin IA, por tramos.
//
// Corre todos los `e2e/*.spec.ts` menos los que usan IA real (la constante EXCLUIDOS, cada uno con su motivo),
// en tramos de 15 archivos, de a un worker, contra un servidor SIN claves de IA (el de :3100 de `loop6`).
//
//   E2E_BASE=http://localhost:3100 node scripts/qa/regresion-sin-ia.mjs [--desde=<n>]
//
// - Sin E2E_BASE se niega. Con el puerto de desarrollo por defecto (el que puede tener claves) también.
// - `--desde=<n>` (n desde 1) retoma en el tramo n: los anteriores no se corren.
// - Por tramo escribe el JSON de Playwright en `test-results/regresion/tramo-<n>.json` (PLAYWRIGHT_JSON_OUTPUT_NAME;
//   no se lee de stdout) y las salidas de los tests en `test-results/regresion/tramo-<n>/`.
// - Al final escribe `test-results/regresion/resumen.json`: por archivo, pasó, falló, salteado y la primera línea del error.
//   Con `--desde` conserva lo ya resumido de los tramos anteriores si existe el resumen.
//
// La lógica pura se exporta para `tests/regresion-sin-ia.test.ts`; la corrida solo arranca si esto es el punto de entrada.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const AQUI = dirname(fileURLToPath(import.meta.url))
export const RAIZ = resolve(AQUI, '..', '..')
export const DIR_E2E = join(RAIZ, 'e2e')
export const DIR_SALIDA = join(RAIZ, 'test-results', 'regresion')
export const TAMANO_DE_TRAMO = 15

// Mismo texto que `MENSAJE_FALTA_BASE` de e2e/base-regla.ts (el test lo compara).
export const MENSAJE_FALTA_BASE =
  'Falta E2E_BASE: indicá la dirección del servidor, por ejemplo E2E_BASE=http://localhost:3100 para `loop6`; ' +
  `:3000 solo si lo escribís vos (E2E_BASE=http://localhost:${'30' + '00'}). No hay valor por defecto.`
export const MENSAJE_PUERTO_DE_DESARROLLO =
  'Esta regresión no corre contra el servidor de desarrollo por defecto (puede tener claves de IA y gastar): usá el de `loop6` (E2E_BASE=http://localhost:3100), sin claves.'

const PUERTO_DE_DESARROLLO = '3000'
const HOSTS_LOCALES = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]', '::1'])

/**
 * Specs con IA real (o que llaman a la IA sin atajarla). Nombre del archivo en `e2e/` -> motivo en una línea.
 * Un spec con un solo test de IA real que ya se saltea solo (`test.skip(!process.env.X_IA_REAL)`: cq1, cq3) NO va acá.
 */
export const EXCLUIDOS = {
  'aa4-registro.spec.ts': 'Generación del cuestionario con IA real si AA4_IA_REAL=1; es el alta completa de una docente.',
  'ae5-recorrido.spec.ts': 'Lee un PDF de programa con IA real si AE5_IA_REAL=1; recorrido largo del alta de materia.',
  'ar1-laura.spec.ts': 'Recorrido de Laura: simula la IA en el navegador pero hay lectura y generación en el servidor; excluido por la lista de LS504.',
  'ar1-martin.spec.ts': 'Recorrido de Martín: guarda las preguntas por SQL pero pasa por la lectura de programa en el servidor; excluido por la lista de LS504.',
  'ar1-monica.spec.ts': 'Recorrido de Mónica: alta de materia con lectura de programa en el servidor; excluido por la lista de LS504.',
  'bf2-carla.spec.ts': 'Lectura de PDF, generación (Haiku + verificador) y pista con IA real si BF2_IA_REAL o BP_IA_REAL.',
  'bp-agus.spec.ts': 'Solo corre con BP_IA_REAL=1: generación y verificación con IA real.',
  'bp-br.spec.ts': 'Recorrido BP con IA real (BP_IA_REAL=1).',
  'bp-laura.spec.ts': 'Recorrido BP con IA real (BP_IA_REAL=1).',
  'bp-martin.spec.ts': 'Recorrido BP con IA real (BP_IA_REAL=1).',
  'bp-monica.spec.ts': 'Recorrido BP con IA real (BP_IA_REAL=1).',
  'bp-sofi.spec.ts': 'Recorrido BP con IA real (BP_IA_REAL=1).',
  'bp-valen.spec.ts': 'Recorrido BP con IA real (BP_IA_REAL=1), sin interceptar la generación.',
  'bv7-recorrido.spec.ts': 'Solo con BV7_IA_REAL=1: generación y TP con IA real, sin interceptar.',
  'capturas-ayuda.spec.ts': 'Capturas de la ayuda sin atajo de la IA (lista de LS504); no son regresión.',
  'capturas-portada.spec.ts': 'Capturas de la portada sin atajo de la IA (lista de LS504); no son regresión.',
  'g1-recorrido.spec.ts': 'Solo corre con G1_IA_REAL=1: los prompts contra la IA de verdad.',
  'ls170-capturas.spec.ts': 'Capturas LS170 sin atajo de la IA (lista de LS504).',
  'ls171-capturas.spec.ts': 'Capturas LS171 sin atajo de la IA (lista de LS504).',
  'ls187-tokens.spec.ts': 'Recorrido LS187 de tokens; en la lista de LS504 (aborta los pedidos a IA, pero sigue siendo captura de recorrido).',
}

/**
 * Valida `E2E_BASE`: la pide siempre y se niega con el puerto de desarrollo por defecto. Devuelve la dirección sin barra final.
 * @param {Record<string, string | undefined>} [entorno]
 */
export function validarBase(entorno = process.env) {
  const valor = (entorno.E2E_BASE ?? '').trim()
  if (!valor) throw new Error(MENSAJE_FALTA_BASE)
  let url
  try {
    url = new URL(/^[a-z]+:\/\//i.test(valor) ? valor : `http://${valor}`)
  } catch {
    throw new Error(`E2E_BASE no es una dirección válida: ${valor}`)
  }
  if (HOSTS_LOCALES.has(url.hostname) && url.port === PUERTO_DE_DESARROLLO) throw new Error(MENSAJE_PUERTO_DE_DESARROLLO)
  return valor.replace(/\/+$/, '')
}

/** Todos los `*.spec.ts` de un directorio, ordenados. */
export function listarSpecs(dir = DIR_E2E) {
  return readdirSync(dir).filter((n) => n.endsWith('.spec.ts')).sort()
}

/** Los specs que entran: todos los de `e2e/` menos los excluidos. */
export function specsQueEntran(dir = DIR_E2E, excluidos = EXCLUIDOS) {
  return listarSpecs(dir).filter((n) => !(n in excluidos))
}

/**
 * Parte la lista en tramos de `tamano` (el último puede ser más chico).
 * @param {string[]} lista
 * @param {number} [tamano]
 * @returns {string[][]}
 */
export function partirEnTramos(lista, tamano = TAMANO_DE_TRAMO) {
  const tramos = []
  for (let i = 0; i < lista.length; i += tamano) tramos.push(lista.slice(i, i + tamano))
  return tramos
}

/**
 * Tramos numerados desde 1; con `desde` saltea los anteriores.
 * @param {string[][]} tramos
 * @param {number} [desde]
 * @returns {{ n: number, archivos: string[] }[]}
 */
export function tramosNumerados(tramos, desde = 1) {
  return tramos.map((archivos, i) => ({ n: i + 1, archivos })).filter((t) => t.n >= desde)
}

/** Lee `--desde=<n>` (entero >= 1). Sin la opción, 1. */
export function leerDesde(argv) {
  const arg = argv.find((a) => a.startsWith('--desde='))
  if (arg === undefined) return 1
  const texto = arg.slice('--desde='.length)
  if (!/^\d+$/.test(texto) || Number(texto) < 1) throw new Error(`--desde pide un número entero desde 1 (se recibió «${texto}»).`)
  return Number(texto)
}

const sinColores = (t) => String(t).replace(/\u001b\[[0-9;]*m/g, '')

/** Resume el JSON de Playwright de un tramo: por archivo, cuántos pasaron, fallaron y se saltearon, y la primera línea del primer error. */
export function resumirReporte(reporte, archivosDelTramo = []) {
  const porArchivo = new Map(archivosDelTramo.map((a) => [a, { archivo: a, paso: 0, fallo: 0, salteado: 0, error: null }]))
  const recorrer = (suite, archivo) => {
    const propio = suite.file ? suite.file.replace(/\\/g, '/').split('/').pop() : archivo
    for (const spec of suite.specs ?? []) {
      const a = spec.file ? spec.file.replace(/\\/g, '/').split('/').pop() : propio
      if (!a) continue
      const fila = porArchivo.get(a) ?? { archivo: a, paso: 0, fallo: 0, salteado: 0, error: null }
      porArchivo.set(a, fila)
      for (const t of spec.tests ?? []) {
        if (t.status === 'skipped') fila.salteado += 1
        else if (t.status === 'unexpected') {
          fila.fallo += 1
          if (!fila.error) {
            const err = (t.results ?? []).map((r) => r.error?.message ?? r.errors?.[0]?.message).find(Boolean)
            fila.error = sinColores(err ?? 'sin mensaje').split('\n').find((l) => l.trim()) ?? 'sin mensaje'
            fila.error = `${spec.title}: ${fila.error.trim()}`
          }
        } else fila.paso += 1
      }
    }
    for (const hija of suite.suites ?? []) recorrer(hija, propio)
  }
  for (const suite of reporte.suites ?? []) recorrer(suite, null)
  for (const e of reporte.errors ?? []) {
    // Error de carga (p. ej. un import roto): sin tests, pero no puede quedar como «sin resultado».
    const archivo = e.location?.file?.replace(/\\/g, '/').split('/').pop()
    const fila = archivo && porArchivo.get(archivo)
    if (fila && fila.paso + fila.fallo + fila.salteado === 0) {
      fila.fallo += 1
      fila.error = sinColores(e.message ?? 'error de carga').split('\n').find((l) => l.trim()) ?? 'error de carga'
    }
  }
  return [...porArchivo.values()]
}

/** Corre un tramo con Playwright; el JSON va a un archivo, no a stdout. */
function correrTramo(tramo, base) {
  const json = join(DIR_SALIDA, `tramo-${tramo.n}.json`)
  const salida = join(DIR_SALIDA, `tramo-${tramo.n}`)
  const archivos = tramo.archivos.map((a) => `e2e/${a}`)
  const r = spawnSync('npx', ['playwright', 'test', ...archivos, '--workers=1', '--reporter=json', `--output=${salida}`], {
    cwd: RAIZ,
    shell: process.platform === 'win32',
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, E2E_BASE: base, PLAYWRIGHT_JSON_OUTPUT_NAME: json },
  })
  if (!existsSync(json)) return { json: null, estado: r.status }
  return { json: JSON.parse(readFileSync(json, 'utf8')), estado: r.status }
}

export function main(argv = process.argv.slice(2), entorno = process.env) {
  let base, desde
  try {
    base = validarBase(entorno)
    desde = leerDesde(argv)
  } catch (e) {
    console.error(e.message)
    return 1
  }
  const tramos = partirEnTramos(specsQueEntran())
  if (desde > tramos.length) {
    console.error(`--desde=${desde} pasa del último tramo (hay ${tramos.length}).`)
    return 1
  }
  mkdirSync(DIR_SALIDA, { recursive: true })
  const rutaResumen = join(DIR_SALIDA, 'resumen.json')
  let archivos = []
  if (desde > 1 && existsSync(rutaResumen)) {
    const previo = JSON.parse(readFileSync(rutaResumen, 'utf8'))
    const anteriores = new Set(tramos.slice(0, desde - 1).flat())
    archivos = (previo.archivos ?? []).filter((f) => anteriores.has(f.archivo))
  }
  console.log(`Regresión sin IA contra ${base}: ${tramos.flat().length} specs en ${tramos.length} tramos, desde el ${desde}.`)
  for (const tramo of tramosNumerados(tramos, desde)) {
    console.log(`Tramo ${tramo.n}/${tramos.length}: ${tramo.archivos.length} archivos`)
    const { json, estado } = correrTramo(tramo, base)
    const filas = json
      ? resumirReporte(json, tramo.archivos)
      : tramo.archivos.map((a) => ({ archivo: a, paso: 0, fallo: 0, salteado: 0, error: `sin reporte (Playwright salió con ${estado})` }))
    archivos.push(...filas)
    const total = (k) => filas.reduce((s, f) => s + f[k], 0)
    console.log(`  pasaron ${total('paso')}, fallaron ${total('fallo')}, salteadas ${total('salteado')}`)
    // Se guarda después de cada tramo: si la corrida se corta, `--desde` retoma.
    writeFileSync(rutaResumen, JSON.stringify({ base, tramos: tramos.length, excluidos: Object.keys(EXCLUIDOS), archivos }, null, 2))
  }
  const rojos = archivos.filter((f) => f.fallo > 0)
  console.log(`Resumen en ${rutaResumen}: ${archivos.length} archivos, ${rojos.length} con fallas.`)
  return rojos.length ? 1 : 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exit(main())
