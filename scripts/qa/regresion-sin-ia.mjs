// CP5 · LS504 — La regresión e2e completa sin IA, por tramos.
//
// Corre todos los `e2e/*.spec.ts` menos los que usan IA real (la constante EXCLUIDOS, cada uno con su motivo),
// en tramos de 15 archivos, de a un worker, contra un servidor SIN claves de IA (el de :3100 de `loop6`).
//
//   E2E_BASE=http://localhost:3100 node scripts/qa/regresion-sin-ia.mjs [--desde=<n> | --humo | --solo=a,b,c] [--comparar=<resumen.json>] [--sin-preparar]
//
// CS4 · La regresión como rutina (C148):
// - `--humo` corre solo HUMO (20 specs, en un tramo); `--solo=a,b` corre esos (con o sin `.spec.ts`); no se combinan entre sí ni con `--desde`.
// - Antes de correr llama a la preparación de CS1 (`preparar-staging-e2e.ts --env=staging --aplicar`); si falla, corta.
//   `--sin-preparar` la saltea y queda escrito en el resumen.
// - Cuenta `ai_usage_log` de staging (solo lectura) antes y después; si cambió, sale con error aunque todo pase (`ia` en el resumen).
// - `--comparar=<resumen anterior>` imprime los archivos que pasaron a rojo y los que se arreglaron.
// - Humo y `--solo` escriben `resumen-humo.json` / `resumen-solo.json`: `resumen.json` es el de la completa y no se pisa.
// - Siempre un solo worker (los specs comparten la base de staging y el dev server).
//
// - Sin E2E_BASE se niega. Con el puerto de desarrollo por defecto (el que puede tener claves) también.
// - `--desde=<n>` (n desde 1) retoma en el tramo n: los anteriores no se corren.
// - Por tramo escribe el JSON de Playwright en `test-results/regresion/tramo-<n>.json` (PLAYWRIGHT_JSON_OUTPUT_NAME;
//   no se lee de stdout) y las salidas de los tests en `test-results/regresion/tramo-<n>/`.
// - Al final escribe `test-results/regresion/resumen.json`: por archivo, pasó, falló, salteado y la primera línea del error.
//   L63-6: `salteadosPorVariable` (y un aviso en pantalla) lista los casos que no se probaron porque faltó una variable.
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
  'com2h-medir-costo.spec.ts': 'COM2h: mide el costo por alumno gratis con IA real (generación y verificador) si COM2H_FASE está puesta; sin ella se saltea solo.',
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

/**
 * El humo (CS4 · C148): 20 specs que cubren las cuatro entradas y lo nuevo de `loop6`. Nombre sin `.spec.ts` -> motivo.
 * Ninguno puede estar en EXCLUIDOS (lo exige el test).
 */
export const HUMO = {
  'bv-portal': 'Portal: entrada del alumno sin cuenta.',
  'by-volver': 'Portal: volver a lo que venía haciendo.',
  'cr1-portal-lo-practicado': 'Portal: lo practicado, lo nuevo de CR.',
  autodidacta: '«Me preparo solo»: el recorrido base.',
  'cq1-cobro-del-diagnostico': '«Me preparo solo»: el cobro del diagnóstico.',
  'ls53-accesibilidad-alumno': '«Me preparo solo»: accesibilidad de la pantalla del alumno.',
  'bs0b-invitado': '/aula: entrada de invitados.',
  'docente-e-invitado': '/aula: el docente y el invitado en la misma aula.',
  banco: 'Docente: el banco de preguntas.',
  'bo5-banco-a-tarea': 'Docente: del banco a una tarea.',
  'cl3-mas-erradas': 'Docente: las más erradas.',
  'cq5-quienes-erraron': 'Docente: quiénes erraron.',
  'cr3-como-respondieron': 'Docente: «Ver cómo respondieron».',
  'cr4-reportadas-en-el-banco': 'Docente: preguntas reportadas en el banco.',
  'bz-seguimiento': 'Instituto: seguimiento.',
  'co2-sugerencia-vencida': 'Instituto: sugerencia vencida.',
  'cr2-sugerencia-vencida-en-hoy': 'Instituto: sugerencia vencida en «Hoy».',
  'teclado-capas': 'Transversal: teclado en las capas propias.',
  permisos: 'Transversal: quién entra a qué.',
  accesibilidad: 'Transversal: accesibilidad general.',
}

const conExtension = (n) => (n.endsWith('.spec.ts') ? n : `${n}.spec.ts`)

/** Los archivos del humo, con extensión. */
export function archivosDelHumo(humo = HUMO) {
  return Object.keys(humo).map(conExtension)
}

/**
 * Lee las banderas de la corrida. `--humo`, `--solo` y `--desde` son excluyentes entre sí.
 * @returns {{ desde: number, humo: boolean, solo: string[] | null, comparar: string | null, sinPreparar: boolean }}
 */
export function leerOpciones(argv) {
  const humo = argv.includes('--humo')
  const sinPreparar = argv.includes('--sin-preparar')
  const argSolo = argv.find((a) => a === '--solo' || a.startsWith('--solo='))
  let solo = null
  if (argSolo !== undefined) {
    solo = argSolo.startsWith('--solo=')
      ? argSolo.slice('--solo='.length).split(',').map((n) => n.trim()).filter(Boolean).map(conExtension)
      : []
    if (!solo.length) throw new Error('--solo pide al menos un nombre: --solo=a,b,c')
  }
  const hayDesde = argv.some((a) => a.startsWith('--desde'))
  if (hayDesde && (humo || solo)) throw new Error('--desde no se combina con --humo ni con --solo.')
  if (humo && solo) throw new Error('--humo y --solo no se combinan.')
  const desde = leerDesde(argv)
  const argComparar = argv.find((a) => a === '--comparar' || a.startsWith('--comparar='))
  let comparar = null
  if (argComparar !== undefined) {
    comparar = argComparar.startsWith('--comparar=') ? argComparar.slice('--comparar='.length).trim() : ''
    if (!comparar) throw new Error('--comparar pide la ruta de un resumen anterior: --comparar=<resumen.json>')
  }
  return { desde, humo, solo, comparar, sinPreparar }
}

/**
 * Qué se corre: la completa (tramos de 15), el humo (un tramo) o `--solo` (un tramo). Corta si un nombre de `--solo` no existe.
 * @param {{ humo: boolean, solo: string[] | null }} opciones
 * @param {string[]} existentes los `*.spec.ts` de e2e/
 * @returns {{ modo: 'completa' | 'humo' | 'solo', tramos: string[][] }}
 */
export function armarPlan(opciones, existentes, excluidos = EXCLUIDOS, humo = HUMO) {
  if (opciones.humo) return { modo: 'humo', tramos: [archivosDelHumo(humo)] }
  if (opciones.solo) {
    const faltan = opciones.solo.filter((n) => !existentes.includes(n))
    if (faltan.length) throw new Error(`--solo: no existe en e2e/: ${faltan.join(', ')}. No se corrió nada.`)
    return { modo: 'solo', tramos: [opciones.solo] }
  }
  return { modo: 'completa', tramos: partirEnTramos(existentes.filter((n) => !(n in excluidos))) }
}

/** Nombre del resumen: la completa tiene el suyo y no se pisa con el humo ni con `--solo`. */
export function nombreDeResumen(modo) {
  return modo === 'completa' ? 'resumen.json' : `resumen-${modo}.json`
}

/**
 * Compara dos resúmenes por archivo (solo los que están en los dos): quiénes pasaron a rojo, quiénes se arreglaron
 * y cuáles siguen en rojo. Un archivo está en rojo si falló algún test.
 */
export function compararResumenes(anterior, actual) {
  const rojo = (f) => (f.fallo ?? 0) > 0
  const previo = new Map((anterior.archivos ?? []).map((f) => [f.archivo, f]))
  const nuevosRojos = []
  const arreglados = []
  const siguenRojos = []
  for (const f of actual.archivos ?? []) {
    const p = previo.get(f.archivo)
    if (!p) continue
    if (rojo(f) && !rojo(p)) nuevosRojos.push(f.archivo)
    else if (!rojo(f) && rojo(p)) arreglados.push(f.archivo)
    else if (rojo(f) && rojo(p)) siguenRojos.push(f.archivo)
  }
  return { nuevosRojos, arreglados, siguenRojos }
}

/**
 * La regla del gasto en IA: las dos fotos del conteo tienen que ser iguales. Una foto que falta cuenta como cambio.
 * @param {{ filas: number, costo: number } | null | undefined} antes
 * @param {{ filas: number, costo: number } | null | undefined} despues
 */
export function iaCambio(antes, despues) {
  if (!antes || !despues) return true
  return Number(antes.filas) !== Number(despues.filas) || Number(antes.costo) !== Number(despues.costo)
}

/** Código de salida: distinto de 0 con algún rojo o si el conteo de IA cambió, aunque todos los tests pasen. */
export function codigoDeSalida(archivos, ia) {
  return archivos.some((f) => f.fallo > 0) || iaCambio(ia?.antes, ia?.despues) ? 1 : 0
}

/** SELECT de solo lectura del conteo y del costo (`estimated_cost_usd`, como lib/ai-usage.ts). Exige `deployment_env = staging`. */
export async function contarIaDeStaging() {
  const { neon } = await import('@neondatabase/serverless')
  // En un worktree (.claude/worktrees/<n>) no hay .env*: se lee el de la carpeta principal, sin copiarlo.
  const carpeta = carpetaConEnvDeStaging()
  if (!carpeta) throw new Error('Falta .env.staging.local para contar ai_usage_log.')
  const archivo = join(carpeta, '.env.staging.local')
  const url = readFileSync(archivo, 'utf8').match(/^\s*(?:export\s+)?DATABASE_URL\s*=\s*(.*?)\r?$/m)?.[1]?.trim().replace(/^["']|["']$/g, '')
  if (!url) throw new Error('Falta DATABASE_URL en .env.staging.local')
  const sql = neon(url)
  const [env] = await sql`SELECT environment FROM deployment_env LIMIT 1`
  if (env?.environment !== 'staging') throw new Error('El conteo de IA solo corre contra una base marcada staging.')
  const [fila] = await sql`SELECT COUNT(*)::int AS filas, COALESCE(SUM(estimated_cost_usd), 0)::float8 AS costo FROM ai_usage_log`
  return { filas: fila.filas, costo: fila.costo }
}

/** La carpeta que tiene `.env.staging.local`: la del repo o, en un worktree (.claude/worktrees/<n>), la principal. */
export function carpetaConEnvDeStaging(raiz = RAIZ) {
  // La carpeta principal solo se busca desde un worktree (`.claude/worktrees/<n>`): desde la principal, tres niveles más
  // arriba ya está fuera del repo y podría haber un .env.staging.local ajeno.
  const enWorktree = /[\\/]\.claude[\\/]worktrees[\\/][^\\/]+$/.test(raiz)
  return [raiz, ...(enWorktree ? [join(raiz, '..', '..', '..')] : [])].find((c) => existsSync(join(c, '.env.staging.local')))
}

/** El entorno del proceso hijo sin lo que le ganaría al archivo de staging (dotenv no pisa variables ya definidas). */
export function entornoSinDestinoHeredado(env = process.env) {
  const limpio = { ...env }
  for (const clave of ['DATABASE_URL', 'CONFIRM_PRODUCTION', 'DB_TARGET']) delete limpio[clave]
  return limpio
}

/**
 * La preparación de CS1, solo contra staging. Devuelve el estado de salida. Corre el script de este árbol, pero desde la
 * carpeta que tiene `.env.staging.local` (db-target lo busca en el directorio actual): en un worktree no hay `.env*`.
 */
function prepararStaging() {
  const carpeta = carpetaConEnvDeStaging()
  if (!carpeta) {
    console.error('Falta .env.staging.local (ni en este árbol ni en la carpeta principal).')
    return 1
  }
  // Con `shell` (Windows) la ruta va entre comillas: «Math Malejo» tiene un espacio.
  const script = join(RAIZ, 'scripts', 'qa', 'preparar-staging-e2e.ts')
  const r = spawnSync('npx', ['tsx', process.platform === 'win32' ? `"${script}"` : script, '--env=staging', '--aplicar'], {
    cwd: carpeta,
    env: entornoSinDestinoHeredado(),
    shell: process.platform === 'win32',
    stdio: 'inherit',
  })
  return r.status
}

const sinColores = (t) => String(t).replace(/\u001b\[[0-9;]*m/g, '')

/**
 * L63-6 · Las variables de entorno que nombra el motivo de un salteo y no están puestas en esta corrida. Quedan afuera las llaves
 * del servidor (`MAESTRIA_*`, `META_*`: acá no se leen) y las de IA real (`*_IA_REAL`: esta regresión nunca las pone).
 * @param {string} motivo
 * @param {Record<string, string | undefined>} [entorno]
 * @returns {string[]}
 */
export function variablesQueFaltan(motivo, entorno = process.env) {
  const nombres = String(motivo).match(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g) ?? []
  return [...new Set(nombres)].filter((n) => !/^(MAESTRIA|META)_|_IA_REAL$/.test(n) && !entorno[n])
}

/** L63-6 · De las filas del resumen: por variable que faltó, los casos salteados. */
export function salteadosPorVariable(filas) {
  const juntos = new Map()
  for (const f of filas) {
    for (const [variable, casos] of Object.entries(f.porVariable ?? {})) {
      juntos.set(variable, [...(juntos.get(variable) ?? []), ...casos.map((c) => `${f.archivo}: ${c}`)])
    }
  }
  return [...juntos.keys()].sort().map((variable) => ({ variable, casos: juntos.get(variable) }))
}

/**
 * Resume el JSON de Playwright de un tramo: por archivo, cuántos pasaron, fallaron y se saltearon, y la primera línea del primer error.
 * @param {any} reporte el JSON de Playwright
 * @param {string[]} [archivosDelTramo]
 * @param {Record<string, string | undefined>} [entorno]
 */
export function resumirReporte(reporte, archivosDelTramo = [], entorno = process.env) {
  const porArchivo = new Map(archivosDelTramo.map((a) => [a, { archivo: a, paso: 0, fallo: 0, salteado: 0, error: null }]))
  const recorrer = (suite, archivo) => {
    const propio = suite.file ? suite.file.replace(/\\/g, '/').split('/').pop() : archivo
    for (const spec of suite.specs ?? []) {
      const a = spec.file ? spec.file.replace(/\\/g, '/').split('/').pop() : propio
      if (!a) continue
      const fila = porArchivo.get(a) ?? { archivo: a, paso: 0, fallo: 0, salteado: 0, error: null }
      porArchivo.set(a, fila)
      for (const t of spec.tests ?? []) {
        if (t.status === 'skipped') {
          fila.salteado += 1
          const motivo = (t.annotations ?? []).map((n) => n.description ?? '').join(' ')
          for (const v of variablesQueFaltan(motivo, entorno)) {
            fila.porVariable ??= {}
            fila.porVariable[v] = [...(fila.porVariable[v] ?? []), spec.title]
          }
        }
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

export async function main(argv = process.argv.slice(2), entorno = process.env) {
  let base, opciones, plan
  try {
    base = validarBase(entorno)
    opciones = leerOpciones(argv)
    plan = armarPlan(opciones, listarSpecs())
  } catch (e) {
    console.error(e.message)
    return 1
  }
  const { desde } = opciones
  const tramos = plan.tramos
  if (desde > tramos.length) {
    console.error(`--desde=${desde} pasa del último tramo (hay ${tramos.length}).`)
    return 1
  }
  let anterior = null
  if (opciones.comparar) {
    try {
      anterior = JSON.parse(readFileSync(resolve(opciones.comparar), 'utf8'))
    } catch (e) {
      console.error(`--comparar: no se pudo leer ${opciones.comparar} (${e.message}). No se corrió nada.`)
      return 1
    }
  }
  if (opciones.sinPreparar) console.log('Preparación de staging salteada (--sin-preparar).')
  else {
    console.log('Preparando staging (CS1)...')
    const estado = prepararStaging()
    if (estado !== 0) {
      console.error(`La preparación de staging falló (salió con ${estado}): sin datos al día los rojos no dicen nada. No se corrió nada.`)
      return 1
    }
  }
  let antes
  try {
    antes = await contarIaDeStaging()
  } catch (e) {
    console.error(`No se pudo contar ai_usage_log antes de correr: ${e.message}. No se corrió nada.`)
    return 1
  }
  mkdirSync(DIR_SALIDA, { recursive: true })
  const rutaResumen = join(DIR_SALIDA, nombreDeResumen(plan.modo))
  let archivos = []
  if (desde > 1 && existsSync(rutaResumen)) {
    const previo = JSON.parse(readFileSync(rutaResumen, 'utf8'))
    const anteriores = new Set(tramos.slice(0, desde - 1).flat())
    archivos = (previo.archivos ?? []).filter((f) => anteriores.has(f.archivo))
  }
  const cuerpo = (ia) => ({
    base,
    modo: plan.modo,
    preparado: !opciones.sinPreparar,
    tramos: tramos.length,
    excluidos: Object.keys(EXCLUIDOS),
    ia,
    salteadosPorVariable: salteadosPorVariable(archivos),
    archivos,
  })
  console.log(`Regresión sin IA (${plan.modo}) contra ${base}: ${tramos.flat().length} specs en ${tramos.length} tramos, desde el ${desde}.`)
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
    writeFileSync(rutaResumen, JSON.stringify(cuerpo({ antes, despues: null }), null, 2))
  }
  let despues = null
  try {
    despues = await contarIaDeStaging()
  } catch (e) {
    console.error(`No se pudo contar ai_usage_log después de correr: ${e.message}. Se toma como cambio.`)
  }
  const ia = { antes, despues }
  writeFileSync(rutaResumen, JSON.stringify(cuerpo(ia), null, 2))
  const rojos = archivos.filter((f) => f.fallo > 0)
  console.log(`Resumen en ${rutaResumen}: ${archivos.length} archivos, ${rojos.length} con fallas.`)
  const porVariable = salteadosPorVariable(archivos)
  if (porVariable.length) {
    console.log('OJO: hubo casos salteados porque falta una variable (no quedaron probados):')
    for (const { variable, casos } of porVariable) console.log(`  ${variable} (${casos.length}): ${casos.join(' | ')}`)
  }
  if (anterior) {
    const c = compararResumenes(anterior, { archivos })
    console.log(`Contra ${opciones.comparar}:`)
    console.log(`  pasaron a rojo (${c.nuevosRojos.length}): ${c.nuevosRojos.join(', ') || '-'}`)
    console.log(`  arreglados (${c.arreglados.length}): ${c.arreglados.join(', ') || '-'}`)
    console.log(`  siguen en rojo (${c.siguenRojos.length}): ${c.siguenRojos.join(', ') || '-'}`)
  }
  if (iaCambio(antes, despues)) {
    console.error(`ai_usage_log CAMBIÓ: antes ${JSON.stringify(antes)}, después ${JSON.stringify(despues)}. Hubo gasto de IA (puede ser de otra sesión que usó staging mientras tanto; el conteo es de la tabla entera): la corrida falla.`)
  } else console.log(`ai_usage_log sin cambios (${antes.filas} filas, USD ${antes.costo}).`)
  return codigoDeSalida(archivos, ia)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exit(await main())
