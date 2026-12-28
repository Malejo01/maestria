/**
 * CF1: audita (sin IA, sólo lectura) las claves y los distractores de las
 * preguntas guardadas en `teacher_quizzes`, con las reglas de
 * `lib/validar-claves.ts`.
 *
 * Uso:
 *   npx tsx scripts/qa/auditar-claves-guardadas.ts --env=staging
 *
 * Se niega a correr sin `--env=staging` y se niega si la base no está marcada
 * como staging. No escribe en la base. Deja el JSON en `docs/calidad/`.
 *
 * Qué imprime: el N, la tasa por regla y por materia, y 10 ejemplos por regla
 * sin nombres (sólo el id del cuestionario, el número de pregunta y la consigna
 * cortada). Con N menor que 100 dice «sin significancia» y no saca porcentaje.
 * Las preguntas de los e2e (prefijo `E2E` o `stg-`, o «Pregunta de prueba») van
 * aparte y no entran en las tasas.
 *
 * Las respuestas cortas no entran en el N ni se miden acá (L13.3): así las tasas
 * se siguen pudiendo comparar con las auditorías anteriores.
 */
import * as fs from 'node:fs'
import * as path from 'node:path'
import { resolveDbTarget } from '../lib/db-target'
import {
  MOTIVO_DE_CLAVE,
  normalizarOpcion,
  REGLAS_DE_CLAVE,
  auditarClave,
  longitudDeLaClaveEnConjunto,
  sesgoDePosicion,
  tipoAuditable,
  type ReglaDeClave,
} from '../../lib/validar-claves'

const N_MINIMO = 100
/** Sin la regla que solo mira cortas: acá no se auditan. */
const REGLAS = REGLAS_DE_CLAVE.filter((r) => r !== 'corta_aceptadas_distintas')
const EJEMPLOS_POR_REGLA = 10
const LARGO_DE_CONSIGNA = 60
const TOPE_DE_CUESTIONARIOS = 5000

interface Fila {
  id: number
  title: string | null
  subject_name: string | null
  questions: unknown
}

interface Ejemplo {
  cuestionario: number
  pregunta: number
  tipo: string
  detalle: string
  consigna: string
}

interface Cuenta {
  n: number
  porRegla: Record<string, number>
}

const nuevaCuenta = (): Cuenta => ({ n: 0, porRegla: {} })

/** Consigna cortada y sin correos ni números largos (teléfonos, documentos). */
function anonimizar(texto: unknown): string {
  const t = String(texto ?? '').replace(/\s+/g, ' ').trim()
  const limpio = t.replace(/\S+@\S+/g, '…').replace(/\d{6,}/g, '…')
  return limpio.length > LARGO_DE_CONSIGNA ? limpio.slice(0, LARGO_DE_CONSIGNA) + '…' : limpio
}

const esDePrueba = (fila: Fila, preguntas: Record<string, unknown>[]): boolean =>
  /^(e2e|stg-)/i.test(String(fila.title ?? '').trim()) ||
  preguntas.some((p) => /pregunta de prueba/i.test(String(p?.question ?? '')) || /^(e2e|stg-)/i.test(String(p?.id ?? '')))

const pct = (x: number, n: number) => (n >= N_MINIMO ? `${((100 * x) / n).toFixed(1)} %` : `${x} (sin significancia, N=${n})`)

async function run() {
  if (!process.argv.includes('--env=staging')) {
    console.error('Este script sólo corre contra staging: agregá --env=staging.')
    process.exitCode = 1
    return
  }
  const target = await resolveDbTarget({ action: 'auditoría de sólo lectura de claves y distractores', destructive: false })
  if (target.environment !== 'staging') {
    console.error(`La base está marcada como «${target.environment}», no como staging. No corro.`)
    process.exitCode = 1
    return
  }

  const filas = (await target.sql`
    SELECT id, title, subject_name, questions
    FROM teacher_quizzes
    ORDER BY id
    LIMIT ${TOPE_DE_CUESTIONARIOS}
  `) as Fila[]

  const reales = { total: nuevaCuenta(), porMateria: new Map<string, Cuenta>(), preguntas: [] as unknown[] }
  const prueba = { cuestionarios: 0, total: nuevaCuenta() }
  const ejemplos = new Map<ReglaDeClave, Ejemplo[]>()
  const vistas = new Set<string>()
  const unicas = { total: nuevaCuenta(), preguntas: [] as unknown[] }
  let cuestionariosReales = 0
  let sinAuditar = 0

  for (const fila of filas) {
    const preguntas = Array.isArray(fila.questions) ? (fila.questions as Record<string, unknown>[]) : []
    const deprueba = esDePrueba(fila, preguntas)
    if (deprueba) prueba.cuestionarios++
    else cuestionariosReales++
    const materia = (fila.subject_name ?? 'sin materia').trim().toLowerCase() || 'sin materia'
    const cuentaMateria = reales.porMateria.get(materia) ?? nuevaCuenta()
    reales.porMateria.set(materia, cuentaMateria)

    preguntas.forEach((p, i) => {
      const tipo = tipoAuditable(p)
      if (!tipo || tipo === 'short_answer') {
        sinAuditar++
        return
      }
      const destino = deprueba ? [prueba.total] : [reales.total, cuentaMateria]
      for (const c of destino) c.n++
      if (!deprueba) reales.preguntas.push(p)
      const huella = normalizarOpcion(p?.question) + '|' + (Array.isArray(p?.options) ? (p.options as unknown[]).map(normalizarOpcion).join('|') : '')
      const nueva = !deprueba && !vistas.has(huella)
      if (nueva) {
        vistas.add(huella)
        unicas.total.n++
        unicas.preguntas.push(p)
      }
      const reglas = new Map<ReglaDeClave, string>()
      for (const h of auditarClave(p)) if (!reglas.has(h.regla)) reglas.set(h.regla, h.detalle)
      for (const [regla, detalle] of reglas) {
        for (const c of destino) c.porRegla[regla] = (c.porRegla[regla] ?? 0) + 1
        if (nueva) unicas.total.porRegla[regla] = (unicas.total.porRegla[regla] ?? 0) + 1
        if (deprueba) continue
        const lista = ejemplos.get(regla) ?? []
        if (lista.length < EJEMPLOS_POR_REGLA) {
          lista.push({ cuestionario: fila.id, pregunta: i + 1, tipo, detalle, consigna: anonimizar(p?.question) })
          ejemplos.set(regla, lista)
        }
      }
    })
  }

  const N = reales.total.n
  const posicion = sesgoDePosicion(reales.preguntas)
  const longitud = longitudDeLaClaveEnConjunto(reales.preguntas)
  const posicionUnicas = sesgoDePosicion(unicas.preguntas)

  console.log(`Base: ${target.environment} (${target.host})`)
  console.log(`Cuestionarios: ${filas.length} (de prueba/e2e: ${prueba.cuestionarios}, reales: ${cuestionariosReales})`)
  console.log(`N (preguntas auditables, sin las de prueba): ${N}${N < N_MINIMO ? ' · SIN SIGNIFICANCIA (N < 100): sólo cantidades' : ''}`)
  console.log(`Preguntas de prueba auditadas aparte: ${prueba.total.n} · de otros tipos, no auditadas: ${sinAuditar}\n`)

  console.log('Por regla (preguntas reales):')
  for (const regla of REGLAS) {
    console.log(`  ${regla}: ${pct(reales.total.porRegla[regla] ?? 0, N)} — ${MOTIVO_DE_CLAVE[regla]}`)
  }

  console.log(`\nSin repetidas (mismo enunciado y opciones, por copias de cuestionarios): N=${unicas.total.n}`)
  for (const regla of REGLAS) if (unicas.total.porRegla[regla]) console.log(`  ${regla}: ${pct(unicas.total.porRegla[regla], unicas.total.n)}`)

  console.log('\nPor materia:')
  const materias = [...reales.porMateria.entries()].filter(([, c]) => c.n > 0).sort((a, b) => b[1].n - a[1].n)
  for (const [materia, c] of materias) {
    const hallazgos = REGLAS.filter((r) => c.porRegla[r]).map((r) => `${r}=${pct(c.porRegla[r], c.n)}`)
    console.log(`  ${materia} (N=${c.n})${c.n < N_MINIMO ? ' sin significancia' : ''}: ${hallazgos.join(', ') || 'sin hallazgos'}`)
  }

  console.log('\nSesgo de posición (conjunto, opción múltiple):')
  for (const s of posicion) {
    const veredicto = s.sesgado === null ? 'sin significancia' : s.sesgado ? 'SESGADO' : 'parejo'
    console.log(`  ${s.opciones} opciones, N=${s.n}: ${s.conteo.join('/')} (esperado ${s.esperado.toFixed(1)} c/u, chi2=${s.chi2.toFixed(2)}) → ${veredicto}`)
  }
  for (const s of posicionUnicas) console.log(`  (sin repetidas) ${s.opciones} opciones, N=${s.n}: ${s.conteo.join('/')} (chi2=${s.chi2.toFixed(2)}) → ${s.sesgado === null ? 'sin significancia' : s.sesgado ? 'SESGADO' : 'parejo'}`)
  console.log(`Sesgo de longitud (conjunto): la correcta es la única más larga en ${longitud.masLarga} de ${longitud.n} (el azar daría ~${longitud.esperadoPorAzar.toFixed(1)})`)

  console.log('\nEjemplos (anonimizados):')
  for (const regla of REGLAS) {
    const lista = ejemplos.get(regla) ?? []
    if (!lista.length) continue
    console.log(`\n[${regla}]`)
    for (const e of lista) console.log(`- cuestionario ${e.cuestionario}, pregunta ${e.pregunta} (${e.tipo}): ${e.detalle} · «${e.consigna}»`)
  }

  const salida = {
    fecha: new Date().toISOString().slice(0, 10),
    base: target.environment,
    n_minimo_para_porcentaje: N_MINIMO,
    cuestionarios: { total: filas.length, de_prueba: prueba.cuestionarios, reales: cuestionariosReales },
    N,
    significativo: N >= N_MINIMO,
    preguntas_de_prueba: prueba.total,
    preguntas_de_otros_tipos_sin_auditar: sinAuditar,
    por_regla: Object.fromEntries(REGLAS.map((r) => [r, { casos: reales.total.porRegla[r] ?? 0, tasa: N >= N_MINIMO ? (reales.total.porRegla[r] ?? 0) / N : null }])),
    sin_repetidas: { n: unicas.total.n, casos: unicas.total.porRegla, sesgo_de_posicion: posicionUnicas },
    por_materia: Object.fromEntries(
      materias.map(([m, c]) => [m, { n: c.n, significativo: c.n >= N_MINIMO, casos: c.porRegla }]),
    ),
    sesgo_de_posicion: posicion,
    sesgo_de_longitud: longitud,
    // El repo es público y staging es un clon de producción: el JSON versionado lleva dónde está cada caso, no la consigna (va solo a la consola).
    ejemplos: Object.fromEntries(REGLAS.map((r) => [r, (ejemplos.get(r) ?? []).map(({ consigna: _consigna, ...resto }) => resto)])),
  }
  const carpeta = path.join(__dirname, '..', '..', 'docs', 'calidad')
  fs.mkdirSync(carpeta, { recursive: true })
  const archivo = path.join(carpeta, 'claves-guardadas-2026-12-20.json')
  fs.writeFileSync(archivo, JSON.stringify(salida, null, 2) + '\n')
  console.log(`\nJSON: ${path.relative(path.join(__dirname, '..', '..'), archivo)}`)
}

run().catch((error) => {
  console.error('❌', error instanceof Error ? error.message : error)
  process.exitCode = 1
})
