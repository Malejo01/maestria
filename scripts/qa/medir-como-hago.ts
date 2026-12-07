/**
 * AN5 + AT1 · «¿Cómo hago…?»: cuánto acierta el buscador.
 *
 * 45 preguntas ficticias, cada una con la acción o el artículo que corresponde. Las 30 de AN5 (10 por persona) y,
 * desde AT1, 10 más sobre lo que sumaron AO, AP y AS (imprimir, banco, calendario, importar alumnos, en vivo,
 * pistas, mandar a un solo alumno):
 *   - Mónica: clases particulares, 55+, celular, escribe como habla.
 *   - Laura: tres cursos, 90 alumnos, apurada (frases cortas).
 *   - Martín: nivel superior, PDF, diagnóstico.
 *
 *   npx tsx scripts/qa/medir-como-hago.ts           # SIMULADO: sin red ni claves. Informe a la carpeta temporal.
 *   npx tsx scripts/qa/medir-como-hago.ts --real    # IA real (lo corre el lead). Informe a docs/calidad/.
 *
 * GUARDIA de --real: ANTES de la primera llamada fija en `process.env` MAESTRIA_MODELO_AYUDA=anthropic/claude-haiku-5-5,
 * MAESTRIA_ESFUERZO_AYUDA=bajo y MAESTRIA_MODELO_RESPALDO=ninguno, y se niega a correr si el modelo resuelto no es de
 * Anthropic (sin clave de Claude el registro cae a Gemini, que en este loop tiene tope USD 0). Cuenta el costo con el
 * precio de Haiku 5.5 (USD 0,10 entrada / 0,50 salida por millón) y corta antes de pasar USD 0,50.
 * Claves: del entorno o de .env.staging.local (sólo las de Claude; nunca se imprimen). No escribe en ninguna base.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { ACCIONES, articulosDeAyuda, type ArticuloDeAyuda } from '../../lib/como-hago'
import { Gasto, costoUsd, verificarSoloAnthropic } from './rehacer-muestra'

export const MODELO_AYUDA = 'anthropic/claude-haiku-5-5'
export const PRECIO_HAIKU = { input: 0.1, output: 0.5 }
export const TOPE_USD = 0.5
export const INFORME_REAL = 'docs/calidad/como-hago-at1-2026-12-07.md'
/** Peor caso de una llamada: el índice (~1.500 tokens) más la pregunta, y una respuesta corta. */
export const PEOR_CASO_TOKENS = { entrada: 5000, salida: 500 }

export type Persona = 'Mónica' | 'Laura' | 'Martín'

export interface PreguntaDeMedicion {
  persona: Persona
  pregunta: string
  /** Ids de acción o slugs de artículo que se aceptan como acierto. */
  esperado: readonly string[]
}

export const PREGUNTAS: readonly PreguntaDeMedicion[] = [
  // Mónica
  { persona: 'Mónica', pregunta: 'hola quiero ponerle una tarea a mi alumno nuevo como hago', esperado: ['armar-tarea', 'armar-una-tarea'] },
  { persona: 'Mónica', pregunta: 'donde pongo el nombre del chico que me va a venir a clase', esperado: ['agregar-alumno'] },
  { persona: 'Mónica', pregunta: 'el programa lo tengo en una foto del celular se puede subir', esperado: ['subir-programa', 'cargar-el-programa'] },
  { persona: 'Mónica', pregunta: 'como le mando a la mamá de Lucas como viene el nene', esperado: ['informe-familia'] },
  { persona: 'Mónica', pregunta: 'quiero ver como le va a mi alumna con las fracciones', esperado: ['ver-ficha'] },
  { persona: 'Mónica', pregunta: 'se me trabó la pantalla y no anda nada donde aviso', esperado: ['algo-no-anduvo', 'reportar-un-problema'] },
  { persona: 'Mónica', pregunta: 'donde quedaron las tareas que ya hice', esperado: ['mis-tareas'] },
  { persona: 'Mónica', pregunta: 'como se cargan los temas de la materia', esperado: ['cargar-temario', 'cargar-el-programa'] },
  { persona: 'Mónica', pregunta: 'cuanto sale esto y que me dan gratis', esperado: ['planes-y-pagos'] },
  { persona: 'Mónica', pregunta: 'yo doy clases particulares en mi casa, eso cambia algo', esperado: ['como-das-clases'] },
  // Laura
  { persona: 'Laura', pregunta: 'crear grupo 3ro B', esperado: ['crear-grupo'] },
  { persona: 'Laura', pregunta: 'mandar tarea a todo el curso', esperado: ['mandar-tarea'] },
  { persona: 'Laura', pregunta: 'generar 10 preguntas de ecuaciones', esperado: ['generar-cuestionario'] },
  { persona: 'Laura', pregunta: 'agregar alumnos nuevos al curso rápido', esperado: ['agregar-alumno', 'grupos-y-alumnos'] },
  { persona: 'Laura', pregunta: 'pasarle el link del curso a los chicos', esperado: ['crear-grupo', 'grupos-y-alumnos'] },
  { persona: 'Laura', pregunta: 'armar tarea nueva para 2do A', esperado: ['armar-tarea', 'armar-una-tarea'] },
  { persona: 'Laura', pregunta: 'exportar cuestionario a moodle', esperado: ['exportar-a-moodle'] },
  { persona: 'Laura', pregunta: 'cuántos alumnos entran en el plan', esperado: ['planes-y-pagos'] },
  { persona: 'Laura', pregunta: 'ver las tareas que ya mandé', esperado: ['mis-tareas'] },
  { persona: 'Laura', pregunta: 'una pregunta salió mal, cómo la reporto', esperado: ['algo-no-anduvo', 'reportar-un-problema'] },
  // Martín
  { persona: 'Martín', pregunta: 'subir el programa de la cátedra en PDF', esperado: ['subir-programa', 'cargar-el-programa'] },
  { persona: 'Martín', pregunta: 'cómo hago un diagnóstico para los alumnos antes de arrancar la cursada', esperado: ['diagnostico'] },
  { persona: 'Martín', pregunta: 'mandar una práctica distinta a cada alumno según el diagnóstico', esperado: ['repartir-la-practica'] },
  { persona: 'Martín', pregunta: 'el área de la materia está mal, cómo la cambio', esperado: ['el-area-de-la-materia'] },
  { persona: 'Martín', pregunta: 'cargar la unidad 3 con sus temas', esperado: ['cargar-temario', 'cargar-el-programa'] },
  { persona: 'Martín', pregunta: 'ver la ficha de un alumno y qué tiene que reforzar', esperado: ['ver-ficha'] },
  { persona: 'Martín', pregunta: 'generar un cuestionario de la unidad 2', esperado: ['generar-cuestionario', 'armar-tarea', 'armar-una-tarea'] },
  { persona: 'Martín', pregunta: 'llevar las preguntas al aula virtual de la facultad', esperado: ['exportar-a-moodle'] },
  { persona: 'Martín', pregunta: 'enviar un informe del desempeño a un alumno', esperado: ['informe-familia', 'ver-ficha'] },
  { persona: 'Martín', pregunta: 'asignar el cuestionario a la comisión', esperado: ['mandar-tarea'] },
  // AT1 · Lo de AO, AP y AS.
  { persona: 'Mónica', pregunta: 'quiero imprimir la tarea para que mi alumno la haga en papel', esperado: ['imprimir-tarea', 'imprimir-una-tarea'] },
  { persona: 'Mónica', pregunta: 'mi alumna tiene examen el viernes, donde lo anoto para que me avise', esperado: ['calendario-examenes', 'calendario-de-examenes'] },
  { persona: 'Mónica', pregunta: 'quiero mandarle una tarea solo a Lucas y no a los otros', esperado: ['mandar-a-un-alumno'] },
  { persona: 'Mónica', pregunta: 'el nene me dijo que pidió una pista, donde veo eso', esperado: ['ver-pistas', 'seguimiento-en-vivo'] },
  { persona: 'Laura', pregunta: 'pasar la lista del curso desde el excel a los alumnos', esperado: ['importar-alumnos'] },
  { persona: 'Laura', pregunta: 'ver quién está haciendo la tarea ahora mismo', esperado: ['en-vivo', 'seguimiento-en-vivo'] },
  { persona: 'Laura', pregunta: 'imprimir el examen con dos temas', esperado: ['imprimir-tarea', 'imprimir-una-tarea'] },
  { persona: 'Martín', pregunta: 'guardar las preguntas buenas para usarlas en otros cuestionarios', esperado: ['banco-de-preguntas'] },
  { persona: 'Martín', pregunta: 'ver los exámenes de todos mis alumnos en un mes', esperado: ['calendario-examenes', 'calendario-de-examenes'] },
  { persona: 'Martín', pregunta: 'subir un csv con los estudiantes de la comisión', esperado: ['importar-alumnos'] },
  // AT6a · Lo que se pregunta en el buscador y el índice no contestaba.
  { persona: 'Laura', pregunta: 'ver quién no entregó la tarea y recordárselo por whatsapp al curso', esperado: ['quien-falta'] },
  { persona: 'Martín', pregunta: 'quiero importar preguntas que tengo en un archivo de moodle', esperado: ['importar-preguntas'] },
  { persona: 'Martín', pregunta: 'corregir las respuestas largas de los alumnos y ponerles nota', esperado: ['corregir-respuestas'] },
  { persona: 'Mónica', pregunta: 'me llegan muchos mails de MaestrIA, donde elijo cuales recibir', esperado: ['mails-que-recibis'] },
  { persona: 'Mónica', pregunta: 'donde veo mi cuenta y mis datos', esperado: ['mi-cuenta'] },
]

export interface Resultado {
  accion: string | null
  articulo: string | null
}

/** ¿La respuesta es una de las esperadas? «No sé» (nada elegido) nunca acierta. */
export function acierta(r: Resultado, esperado: readonly string[]): boolean {
  return (r.accion !== null && esperado.includes(r.accion)) || (r.articulo !== null && esperado.includes(r.articulo))
}

export interface FilaDeMedicion {
  pregunta: PreguntaDeMedicion
  resultado: Resultado | null
  ok: boolean
  error?: string
}

export function resumir(filas: readonly FilaDeMedicion[]): { total: number; aciertos: number; porcentaje: number; porPersona: Record<string, { total: number; aciertos: number }> } {
  const porPersona: Record<string, { total: number; aciertos: number }> = {}
  for (const f of filas) {
    const p = (porPersona[f.pregunta.persona] ??= { total: 0, aciertos: 0 })
    p.total += 1
    if (f.ok) p.aciertos += 1
  }
  const aciertos = filas.filter((f) => f.ok).length
  return { total: filas.length, aciertos, porcentaje: filas.length ? Math.round((aciertos / filas.length) * 100) : 0, porPersona }
}

/** Lo que fija --real dentro del proceso, antes de la primera llamada. */
export function entornoDeAyuda(): Record<string, string> {
  return { MAESTRIA_MODELO_AYUDA: MODELO_AYUDA, MAESTRIA_ESFUERZO_AYUDA: 'bajo', MAESTRIA_MODELO_RESPALDO: 'ninguno' }
}

export function costoDeLlamada(tokens: { entrada: number; salida: number }): number {
  return costoUsd(PRECIO_HAIKU, tokens)
}

// ─── El simulador: elige por palabras en común, sin red ──────────────────────

const sinAcentos = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const raices = (t: string) => new Set(sinAcentos(t).split(/[^a-z0-9ñ]+/).filter((w) => w.length >= 4).map((w) => w.slice(0, 5)))

/** El «modelo» simulado: la acción o el artículo con más raíces en común con la pregunta; sin al menos 2, «no sé». */
export function elegirSimulado(pregunta: string, articulos: readonly ArticuloDeAyuda[]): Resultado {
  const mias = raices(pregunta)
  const puntaje = (texto: string) => [...raices(texto)].filter((r) => mias.has(r)).length
  let mejor: { tipo: 'accion' | 'articulo'; id: string; puntos: number } | null = null
  for (const a of ACCIONES) {
    const puntos = puntaje(`${a.titulo} ${a.sinonimos.join(' ')}`)
    if (puntos > (mejor?.puntos ?? 0)) mejor = { tipo: 'accion', id: a.id, puntos }
  }
  for (const g of articulos) {
    const puntos = puntaje(`${g.titulo} ${g.resumen}`)
    if (puntos > (mejor?.puntos ?? 0)) mejor = { tipo: 'articulo', id: g.slug, puntos }
  }
  if (!mejor || mejor.puntos < 2) return { accion: null, articulo: null }
  return mejor.tipo === 'accion' ? { accion: mejor.id, articulo: null } : { accion: null, articulo: mejor.id }
}

// ─── El informe ──────────────────────────────────────────────────────────────

export function armarInforme(
  filas: readonly FilaDeMedicion[],
  datos: { modo: 'real' | 'simulado'; gastoUsd: number; modelo: string; cortes: readonly string[] },
): string {
  const r = resumir(filas)
  const l: string[] = [
    '# «¿Cómo hago…?»: medición de acierto (AN5 + AT1)',
    '',
    datos.modo === 'real'
      ? `Modo: **real**, modelo \`${datos.modelo}\`, esfuerzo bajo, sin respaldo. Costo: **USD ${datos.gastoUsd.toFixed(4)}** (tope USD ${TOPE_USD.toFixed(2)}).`
      : 'Modo: **simulado** (sin red): elige por palabras en común. Sirve para probar el script y el informe; **no mide a la IA**.',
    '',
    `**Acierto: ${r.aciertos} de ${r.total} (${r.porcentaje} %).**`,
    '',
    '| Persona | Aciertos |',
    '|---|---|',
    ...Object.entries(r.porPersona).map(([p, v]) => `| ${p} | ${v.aciertos} de ${v.total} |`),
    '',
    `## Las ${filas.length} preguntas`,
    '',
    '| # | Persona | Pregunta | Esperado | Respuesta | Acierta |',
    '|---|---|---|---|---|---|',
    ...filas.map((f, i) => {
      const dado = f.resultado ? (f.resultado.accion ?? f.resultado.articulo ?? 'no sé') : `error: ${f.error ?? 'sin respuesta'}`
      return `| ${i + 1} | ${f.pregunta.persona} | ${f.pregunta.pregunta.replace(/\|/g, '/')} | ${f.pregunta.esperado.join(' o ')} | ${dado} | ${f.ok ? 'sí' : 'no'} |`
    }),
  ]
  if (datos.cortes.length) l.push('', '## Cortes', '', ...datos.cortes.map((c) => `- ${c}`))
  return l.join('\n') + '\n'
}

// ─── Corrida ─────────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2)
  const real = args.includes('--real')
  const maxUsd = Math.min(TOPE_USD, Number(args.find((a) => a.startsWith('--max-usd='))?.slice(10) ?? TOPE_USD))
  if (!Number.isFinite(maxUsd) || maxUsd <= 0) throw new Error('--max-usd tiene que ser un número mayor que 0.')
  const salida = args.find((a) => a.startsWith('--salida='))?.slice(9) ?? (real ? join(process.cwd(), INFORME_REAL) : join(tmpdir(), 'como-hago-an5-simulado.md'))

  const { leerGuias } = await import('../../lib/ayuda-server')
  const articulos = articulosDeAyuda(await leerGuias())
  const gasto = new Gasto(maxUsd)
  const filas: FilaDeMedicion[] = []
  const cortes: string[] = []
  let modelo = 'simulado'

  if (!real) {
    for (const p of PREGUNTAS) {
      const resultado = elegirSimulado(p.pregunta, articulos)
      filas.push({ pregunta: p, resultado, ok: acierta(resultado, p.esperado) })
    }
  } else {
    // Sólo las claves de IA (de .env.staging.local y, si no están ahí, de .env.local), como medir-claves.ts.
    const { cargarClavesDeIA } = await import('./lib/entorno')
    cargarClavesDeIA()
    // GUARDIA: se fija ANTES de importar el registro y de la primera llamada.
    Object.assign(process.env, entornoDeAyuda())

    const { modeloPara } = await import('../../lib/modelos-ia')
    const elegido = modeloPara('ayuda')
    verificarSoloAnthropic([{ uso: 'ayuda', proveedor: elegido.proveedor, id: elegido.id }])
    if (elegido.respaldoId) throw new Error(`Guardia: el uso «ayuda» tiene respaldo (${elegido.respaldoId}) y tiene que ser ninguno.`)
    modelo = elegido.id

    const { responderComoHago } = await import('../../lib/como-hago-ia')
    for (const p of PREGUNTAS) {
      if (!gasto.entra(costoDeLlamada(PEOR_CASO_TOKENS))) {
        cortes.push(`Se cortó antes de «${p.pregunta}»: el tope de USD ${maxUsd} no deja otra llamada.`)
        filas.push({ pregunta: p, resultado: null, ok: false, error: 'no se llamó (tope)' })
        continue
      }
      try {
        let usage: { inputTokens?: number; outputTokens?: number } | undefined
        const r = await responderComoHago({ pregunta: p.pregunta, articulos, onUsage: (u) => (usage = u) })
        gasto.agregar('anthropic', costoDeLlamada({ entrada: usage?.inputTokens ?? PEOR_CASO_TOKENS.entrada, salida: usage?.outputTokens ?? PEOR_CASO_TOKENS.salida }))
        const resultado = { accion: r.accion?.id ?? null, articulo: r.articulo?.slug ?? null }
        filas.push({ pregunta: p, resultado, ok: acierta(resultado, p.esperado) })
      } catch (e) {
        filas.push({ pregunta: p, resultado: null, ok: false, error: e instanceof Error ? e.message.slice(0, 100) : String(e) })
      }
      console.log(`${filas.length}/${PREGUNTAS.length} · gasto USD ${gasto.total.toFixed(4)}`)
    }
  }

  mkdirSync(dirname(salida), { recursive: true })
  writeFileSync(salida, armarInforme(filas, { modo: real ? 'real' : 'simulado', gastoUsd: gasto.total, modelo, cortes }))
  const r = resumir(filas)
  console.log(`Acierto: ${r.aciertos} de ${r.total} (${r.porcentaje} %) · ${real ? 'real' : 'simulado'}`)
  console.log(`Informe: ${salida}`)
  console.log(`Gasto: USD ${gasto.total.toFixed(4)}`)
}

if (/medir-como-hago\.ts$/.test(process.argv[1] ?? '')) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e)
    process.exit(1)
  })
}
