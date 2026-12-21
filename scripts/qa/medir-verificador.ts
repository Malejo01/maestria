/**
 * Tanda CB · CB1 — Matriz de confusión del verificador de preguntas.
 *
 * Corre SOLO `verificarPregunta` (lib/verificar-pregunta.ts), con los plazos de producción (4 s la llamada a ciegas,
 * 6 s la coherencia con contenido), sobre un set fijo de n = 120:
 *   · 60 de docs/calidad/claves-set-2026-12-07.json: las claves mal (6) y 54 buenas, con semilla fija;
 *   · 30 de docs/calidad/otras-materias-set-2026-12-07.json: las que tienen algún error (8) y 22 más;
 *   · 30 nuevas de Superior, ficticias (15 de Didáctica general y 15 de Química y Ciencias Naturales), generadas con
 *     Haiku SIN verificador y guardadas en docs/calidad/verificador-cb1-set-nuevo.json.
 *
 * Etiqueta de verdad: la que ya traen los sets viejos; las 30 nuevas las etiqueta Opus (el juez de medir-claves). Donde
 * el verificador y la etiqueta no coinciden, Opus vuelve a leer la pregunta (esfuerzo medio) y esa lectura manda.
 * Variante informativa: el mismo verificador con Haiku sobre las mismas 120 (cambia sólo MAESTRIA_MODELO_VERIFICAR_PREGUNTA
 * dentro del proceso).
 *
 *   npx tsx scripts/qa/medir-verificador.ts                                  (en seco, IA simulada, sin red)
 *   cd <carpeta principal> && npx tsx --tsconfig <worktree>/tsconfig.json <worktree>/scripts/qa/medir-verificador.ts --real --env=staging --max-usd=1.2
 *
 * Opciones: --max-usd= (corta al pasarse, con estimateCostUsd) · --concurrencia=6 · --semilla=20261220 · --salida-dir=<carpeta del repo>
 * Guardia: corta ANTES de la primera llamada si algún modelo (generación, verificador, juez, respaldo) no es de Anthropic.
 * No escribe en la base: no importa `lib/db` ni hace INSERT; `resolveDbTarget` sólo lee la marca de ambiente para
 * exigir que el destino sea staging.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import {
  HAIKU,
  SISTEMA_DEL_JUEZ_OTRAS,
  SONNET,
  VARIANTES,
  exigirModelosAnthropic,
  fijarModelosDeProduccion,
  hayError,
  itemParaElJuez,
  percentil,
  type EtiquetaAmpliada,
  type Pedido,
} from './medir-claves'

// ─── Tipos y cuentas puras (se importan en los tests, sin efectos) ───────────

type Preg = Record<string, unknown> & { type: string; question: string }

export type ClaveDeModelo = 'sonnet' | 'haiku'
export const MODELOS_A_MEDIR: ClaveDeModelo[] = ['sonnet', 'haiku']

export interface Item {
  id: string
  origen: 'claves' | 'otras' | 'nuevo'
  materia: string
  tipo: string
  numerica: boolean
  pregunta: Preg
  etiqueta: EtiquetaAmpliada
  /** Para el juez y la relectura: de qué materia, nivel y temas es. */
  pedido?: Pick<Pedido, 'materia' | 'nivel' | 'grado' | 'temas'>
}

export interface Medicion {
  id: string
  estado: 'ok' | 'mal' | 'sin_verificar' | 'no_aplica'
  causa: 'ciego' | 'coherencia' | 'vencido' | null
  entrada: number
  salida: number
  ms: number
  costoUsd: number
  /** CB2b: por qué marcó «mal» (lo que dijo el verificador), para leerlo después. */
  motivo?: string
}

export interface Verdad {
  claveMal: boolean
  conError: boolean
}

export const verdadDe = (e: EtiquetaAmpliada): Verdad => ({ claveMal: e.clave_correcta === false, conError: hayError(e) })

/** Generador pseudoaleatorio con semilla (mulberry32): el mismo set cada vez. */
export function aleatorioConSemilla(semilla: number): () => number {
  let a = semilla >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** `n` elementos al azar (con semilla), sin repetir, en el orden original. */
export function elegir<T>(xs: T[], n: number, semilla: number): T[] {
  const rnd = aleatorioConSemilla(semilla)
  const idx = xs.map((_, i) => i)
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[idx[i], idx[j]] = [idx[j], idx[i]]
  }
  return idx.slice(0, Math.min(n, xs.length)).sort((a, b) => a - b).map((i) => xs[i])
}

export interface SetViejo {
  pedidos: Pedido[]
  preguntas: { id: string; pedido: string; pregunta: Record<string, unknown> }[]
  etiquetas: Record<string, EtiquetaAmpliada>
}

/** Los ítems de un set viejo, con su materia, tipo y etiqueta. Sólo las preguntas con etiqueta. */
export function itemsDeSet(set: SetViejo, origen: Item['origen'], prefijo: string): Item[] {
  return set.preguntas.flatMap((p) => {
    const etiqueta = set.etiquetas[p.id]
    const pedido = set.pedidos.find((x) => x.id === p.pedido)
    if (!etiqueta || !pedido) return []
    const pregunta = p.pregunta as Preg
    return [{ id: `${prefijo}:${p.id}`, origen, materia: pedido.materia, tipo: pregunta.type, numerica: pregunta.type === 'numeric', pregunta, etiqueta, pedido }]
  })
}

/**
 * Arma la muestra: de `claves`, todas las de clave mal más buenas hasta 60; de `otras`, todas las que tienen algún error
 * más buenas hasta 30; las nuevas, tal cual. «Buena» = sin ninguno de los seis defectos.
 */
export function armarMuestra(claves: Item[], otras: Item[], nuevas: Item[], semilla: number): Item[] {
  const malas = claves.filter((i) => i.etiqueta.clave_correcta === false)
  const buenasClaves = claves.filter((i) => !hayError(i.etiqueta))
  const conErrorOtras = otras.filter((i) => hayError(i.etiqueta))
  const buenasOtras = otras.filter((i) => !hayError(i.etiqueta))
  return [
    ...malas,
    ...elegir(buenasClaves, 60 - malas.length, semilla),
    ...conErrorOtras,
    ...elegir(buenasOtras, 30 - conErrorOtras.length, semilla + 1),
    ...nuevas,
  ]
}

const porcentaje = (a: number, b: number) => (b ? (100 * a) / b : 0)

export interface Grupo {
  n: number
  vencidas: number
  pctVencidas: number
  costoPorPreguntaUsd: number
  salidaPromedio: number
  p50Ms: number
  p90Ms: number
}

function grupo(ms: Medicion[]): Grupo {
  const n = ms.length
  const vencidas = ms.filter((m) => m.causa === 'vencido').length
  const suma = (f: (m: Medicion) => number) => ms.reduce((s, m) => s + f(m), 0)
  return {
    n,
    vencidas,
    pctVencidas: porcentaje(vencidas, n),
    costoPorPreguntaUsd: n ? suma((m) => m.costoUsd) / n : 0,
    salidaPromedio: n ? suma((m) => m.salida) / n : 0,
    p50Ms: percentil(ms.map((m) => m.ms), 50),
    p90Ms: percentil(ms.map((m) => m.ms), 90),
  }
}

export interface Metricas {
  llamadas: number
  ok: number
  mal: number
  sinVerificar: number
  noAplica: number
  /** Positivas «clave mal»: cuántas hay, cuántas atrapó el verificador (estado mal), cuántas dejó pasar (ok) y cuántas quedaron sin verificar. */
  claveMal: { n: number; atrapadas: number; pasaron: number; sinVerificar: number; recallPct: number }
  /** Lo mismo con cualquiera de los seis defectos. */
  conError: { n: number; atrapadas: number; pasaron: number; sinVerificar: number; recallPct: number }
  /** Falsos «mal»: preguntas sin ningún defecto que el verificador marcó «mal», por la llamada que lo dijo. */
  buenas: { n: number; falsosMal: number; ciego: number; coherencia: number; pctFalsosMal: number; pctCiego: number; pctCoherencia: number }
  global: Grupo
  porMateria: Record<string, Grupo>
  porTipo: { numerica: Grupo; noNumerica: Grupo }
  porOrigen: Record<string, Grupo>
}

export function calcularMetricas(items: Item[], meds: Medicion[], verdad: Map<string, Verdad>): Metricas {
  const porId = new Map(items.map((i) => [i.id, i]))
  const con = meds.filter((m) => porId.has(m.id))
  const cuenta = (campo: keyof Verdad) => {
    const positivas = con.filter((m) => verdad.get(m.id)?.[campo])
    const atrapadas = positivas.filter((m) => m.estado === 'mal').length
    const pasaron = positivas.filter((m) => m.estado === 'ok').length
    const sinVerificar = positivas.filter((m) => m.estado === 'sin_verificar').length
    return { n: positivas.length, atrapadas, pasaron, sinVerificar, recallPct: porcentaje(atrapadas, positivas.length) }
  }
  const buenas = con.filter((m) => verdad.get(m.id) && !verdad.get(m.id)?.conError)
  const falsos = buenas.filter((m) => m.estado === 'mal')
  const ciego = falsos.filter((m) => m.causa === 'ciego').length
  const coherencia = falsos.filter((m) => m.causa === 'coherencia').length
  const agrupar = (clave: (i: Item) => string) => {
    const mapa: Record<string, Medicion[]> = {}
    for (const m of con) (mapa[clave(porId.get(m.id) as Item)] ??= []).push(m)
    return Object.fromEntries(Object.entries(mapa).map(([k, v]) => [k, grupo(v)]))
  }
  return {
    llamadas: con.length,
    ok: con.filter((m) => m.estado === 'ok').length,
    mal: con.filter((m) => m.estado === 'mal').length,
    sinVerificar: con.filter((m) => m.estado === 'sin_verificar').length,
    noAplica: con.filter((m) => m.estado === 'no_aplica').length,
    claveMal: cuenta('claveMal'),
    conError: cuenta('conError'),
    buenas: { n: buenas.length, falsosMal: falsos.length, ciego, coherencia, pctFalsosMal: porcentaje(falsos.length, buenas.length), pctCiego: porcentaje(ciego, buenas.length), pctCoherencia: porcentaje(coherencia, buenas.length) },
    global: grupo(con),
    porMateria: agrupar((i) => i.materia),
    porTipo: { numerica: grupo(con.filter((m) => porId.get(m.id)?.numerica)), noNumerica: grupo(con.filter((m) => !porId.get(m.id)?.numerica)) },
    porOrigen: agrupar((i) => i.origen),
  }
}

export interface Acuerdo {
  comparables: number
  coinciden: number
  pct: number
  /** Matriz 2x2 sobre las comparables: filas Sonnet, columnas Haiku. */
  sonnetOkHaikuOk: number
  sonnetOkHaikuMal: number
  sonnetMalHaikuOk: number
  sonnetMalHaikuMal: number
  /** Del total de las marcadas «mal» por Sonnet, cuántas también marcó Haiku. */
  haikuCubreASonnetPct: number
  /** Cuántas preguntas se quedan sin comparar porque alguno de los dos no verificó. */
  noComparables: number
}

export function acuerdoEntre(sonnet: Medicion[], haiku: Medicion[]): Acuerdo {
  const h = new Map(haiku.map((m) => [m.id, m]))
  let comparables = 0
  let noComparables = 0
  const c = { oo: 0, om: 0, mo: 0, mm: 0 }
  for (const s of sonnet) {
    const o = h.get(s.id)
    if (!o) continue
    const valido = (m: Medicion) => m.estado === 'ok' || m.estado === 'mal'
    if (!valido(s) || !valido(o)) {
      noComparables++
      continue
    }
    comparables++
    if (s.estado === 'ok' && o.estado === 'ok') c.oo++
    else if (s.estado === 'ok') c.om++
    else if (o.estado === 'ok') c.mo++
    else c.mm++
  }
  return {
    comparables,
    coinciden: c.oo + c.mm,
    pct: porcentaje(c.oo + c.mm, comparables),
    sonnetOkHaikuOk: c.oo,
    sonnetOkHaikuMal: c.om,
    sonnetMalHaikuOk: c.mo,
    sonnetMalHaikuMal: c.mm,
    haikuCubreASonnetPct: porcentaje(c.mm, c.mm + c.mo),
    noComparables,
  }
}

/** Preguntas donde el veredicto de algún modelo (ok o mal) no coincide con la etiqueta de «hay algún error». */
export function desacuerdos(items: Item[], medsPorModelo: Record<string, Medicion[]>, verdad: Map<string, Verdad>): string[] {
  const ids = new Set<string>()
  for (const ms of Object.values(medsPorModelo)) {
    for (const m of ms) {
      if (m.estado !== 'ok' && m.estado !== 'mal') continue
      const v = verdad.get(m.id)
      if (v && (m.estado === 'mal') !== v.conError) ids.add(m.id)
    }
  }
  return items.map((i) => i.id).filter((id) => ids.has(id))
}

// ─── Informe ─────────────────────────────────────────────────────────────────

const f1 = (v: number) => v.toFixed(1).replace('.', ',')
const pc = (v: number) => `${f1(v)} %`
const dolar = (v: number) => `US$${v.toFixed(4).replace('.', ',')}`
const segs = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`
const NOMBRE: Record<ClaveDeModelo, string> = { sonnet: 'Sonnet (producción)', haiku: 'Haiku (variante)' }

export interface Resultado {
  simulado: boolean
  fecha: string
  topeUsd: number
  gastoUsd: number
  gastoPorFase: Record<string, number>
  cortado: string | null
  n: Record<string, number>
  relecturas: { revisadas: number; cambiaronVerdad: number }
  metricas: Partial<Record<ClaveDeModelo, Metricas>>
  metricasConLaEtiquetaInicial: Partial<Record<ClaveDeModelo, Metricas>>
  acuerdo: Acuerdo | null
  /** Qué llamadas quedaron hechas por modelo (si el tope cortó antes de terminar). */
  llamadasHechas: Record<string, number>
  fallidas: { id: string; modelo: ClaveDeModelo; estado: string; causa: string | null; verdad: Verdad }[]
}

function tablaPrincipal(r: Resultado): string {
  const ms = MODELOS_A_MEDIR.filter((m) => r.metricas[m])
  const fila = (titulo: string, f: (m: Metricas) => string) => `| ${titulo} | ${ms.map((k) => f(r.metricas[k] as Metricas)).join(' | ')} |`
  return [
    `| | ${ms.map((k) => NOMBRE[k]).join(' | ')} |`,
    `|---|${ms.map(() => '---').join('|')}|`,
    fila('Preguntas medidas', (m) => String(m.llamadas)),
    fila('Recall de claves mal', (m) => `${m.claveMal.atrapadas} de ${m.claveMal.n} (${pc(m.claveMal.recallPct)})`),
    fila('Recall de cualquier error', (m) => `${m.conError.atrapadas} de ${m.conError.n} (${pc(m.conError.recallPct)})`),
    fila('Falsos «mal» (sobre las sin defecto)', (m) => `${m.buenas.falsosMal} de ${m.buenas.n} (${pc(m.buenas.pctFalsosMal)})`),
    fila('  por la llamada a ciegas', (m) => `${m.buenas.ciego} (${pc(m.buenas.pctCiego)})`),
    fila('  por la coherencia', (m) => `${m.buenas.coherencia} (${pc(m.buenas.pctCoherencia)})`),
    fila('Vencidas (plazo)', (m) => `${m.global.vencidas} de ${m.global.n} (${pc(m.global.pctVencidas)})`),
    fila('Latencia p50 / p90', (m) => `${segs(m.global.p50Ms)} / ${segs(m.global.p90Ms)}`),
    fila('Costo por pregunta', (m) => dolar(m.global.costoPorPreguntaUsd)),
    fila('Tokens de salida por pregunta (promedio)', (m) => String(Math.round(m.global.salidaPromedio))),
  ].join('\n')
}

function tablaDeGrupos(r: Resultado, titulo: string, claves: (m: Metricas) => [string, Grupo][]): string {
  const ms = MODELOS_A_MEDIR.filter((m) => r.metricas[m])
  const nombres = [...new Set(ms.flatMap((k) => claves(r.metricas[k] as Metricas).map(([n]) => n)))]
  const cab = `| ${titulo} | ${ms.map((k) => `${NOMBRE[k]}: n · costo · salida · vencidas · p50/p90`).join(' | ')} |`
  const celda = (g?: Grupo) => (g ? `${g.n} · ${dolar(g.costoPorPreguntaUsd)} · ${Math.round(g.salidaPromedio)} · ${pc(g.pctVencidas)} · ${segs(g.p50Ms)}/${segs(g.p90Ms)}` : 's/d')
  return [
    cab,
    `|---|${ms.map(() => '---').join('|')}|`,
    ...nombres.map((n) => `| ${n} | ${ms.map((k) => celda(claves(r.metricas[k] as Metricas).find(([x]) => x === n)?.[1])).join(' | ')} |`),
  ].join('\n')
}

export function informeMarkdown(r: Resultado): string {
  const a = r.acuerdo
  const s = r.metricas.sonnet
  const h = r.metricas.haiku
  return [
    '# CB1 · Matriz de confusión del verificador de preguntas',
    '',
    `${r.simulado ? '**EN SECO**: IA simulada, sólo prueba el script; los números no sirven para decidir.' : 'Modelos reales contra staging, con los plazos de producción (4 s la llamada a ciegas, 6 s la coherencia con contenido).'} Fecha ${r.fecha}. Gasto medido: ${dolar(r.gastoUsd)} (tope ${dolar(r.topeUsd)}). Por fase: ${Object.entries(r.gastoPorFase).map(([k, v]) => `${k} ${dolar(v)}`).join(' · ')}.`,
    '',
    r.cortado ? `**La corrida se cortó: ${r.cortado}** Llamadas hechas: ${Object.entries(r.llamadasHechas).map(([k, v]) => `${k} ${v}`).join(' · ')}. Los números de abajo son parciales.` : `Llamadas hechas: ${Object.entries(r.llamadasHechas).map(([k, v]) => `${k} ${v}`).join(' · ')}. Corrida completa.`,
    '',
    'Muestra: temarios y preguntas ficticios, sin datos reales. ' + Object.entries(r.n).map(([k, v]) => `${k} ${v}`).join(' · ') + '.',
    '',
    '## Cómo se lee',
    '',
    '- **Etiqueta de verdad**: la de cada set viejo, y la de Opus para las 30 nuevas. Donde el veredicto de un modelo (ok o mal) no coincide con «la pregunta tiene algún error», Opus la releyó con esfuerzo medio y esa lectura manda. ' + `Se releyeron ${r.relecturas.revisadas} preguntas y la lectura cambió la verdad de ${r.relecturas.cambiaronVerdad}.`,
    '- **Recall de claves mal**: de las preguntas cuya clave está mal, cuántas marcó «mal». Una «sin verificar» (vencida) cuenta como no atrapada. «Cualquier error» suma los otros cinco defectos (más de una correcta, explicación que contradice, contenido falso, fuera del temario, nivel).',
    '- **Falso «mal»**: pregunta sin ningún defecto que el verificador marcó «mal». Se reparte por la llamada que lo dijo (`ciego` o `coherencia`, el campo `causa` de CB0). En producción un «mal» hace descartar o rehacer la pregunta.',
    '- **Vencida**: «sin verificar» porque una llamada llegó al plazo. El costo de una vencida queda subregistrado (no trae tokens).',
    '- La latencia es por pregunta (las dos llamadas salen a la vez), medida desde que arranca hasta que vuelve el veredicto, con varias preguntas a la vez como en un cuestionario.',
    '',
    '## Tabla principal',
    '',
    s || h ? tablaPrincipal(r) : 'Sin mediciones.',
    '',
    ...(r.metricasConLaEtiquetaInicial.sonnet
      ? [
          'Con la etiqueta inicial, sin relecturas: ' +
            MODELOS_A_MEDIR.filter((m) => r.metricasConLaEtiquetaInicial[m]).map((k) => {
              const m = r.metricasConLaEtiquetaInicial[k] as Metricas
              return `${NOMBRE[k]}: recall de claves mal ${pc(m.claveMal.recallPct)}, falsos «mal» ${pc(m.buenas.pctFalsosMal)}`
            }).join('; ') + '.',
          '',
        ]
      : []),
    '## Por materia',
    '',
    s || h ? tablaDeGrupos(r, 'Materia', (m) => Object.entries(m.porMateria)) : '',
    '',
    '## Por tipo de pregunta',
    '',
    s || h ? tablaDeGrupos(r, 'Tipo', (m) => [['Numérica', m.porTipo.numerica], ['No numérica', m.porTipo.noNumerica]]) : '',
    '',
    '## Por origen del set',
    '',
    s || h ? tablaDeGrupos(r, 'Origen', (m) => Object.entries(m.porOrigen)) : '',
    '',
    '## Acuerdo entre Haiku y Sonnet',
    '',
    a
      ? [
          `- Comparables (las dos dieron ok o mal): ${a.comparables}. Coinciden ${a.coinciden} (${pc(a.pct)}). No comparables (alguna vencida o ilegible): ${a.noComparables}.`,
          `- Sonnet ok / Haiku ok: ${a.sonnetOkHaikuOk} · Sonnet ok / Haiku mal: ${a.sonnetOkHaikuMal} · Sonnet mal / Haiku ok: ${a.sonnetMalHaikuOk} · Sonnet mal / Haiku mal: ${a.sonnetMalHaikuMal}.`,
          `- De las que Sonnet marcó «mal», Haiku también marcó ${pc(a.haikuCubreASonnetPct)}.`,
        ].join('\n')
      : 'Sin datos de las dos variantes.',
    '',
    '## Claves mal o errores que no atrapó el verificador, y falsos «mal»',
    '',
    r.fallidas.length
      ? r.fallidas
          .map((f) => `- ${f.id} · ${NOMBRE[f.modelo]}: veredicto ${f.estado}${f.causa ? ` (${f.causa})` : ''}; verdad: ${f.verdad.claveMal ? 'clave mal' : f.verdad.conError ? 'con algún error' : 'sin defecto'}.`)
          .join('\n')
      : 'Ninguno.',
    '',
  ].join('\n')
}

// ─── CB2: la comparación lado a lado con CB1 ────────────────────────────────

export interface Comparacion {
  claveMal: { cb1: string; cb2: string }
  conError: { cb1: string; cb2: string }
  falsosMal: { cb1: number; cb2: number }
  costoPorPreguntaUsd: { cb1: number; cb2: number; bajaPct: number }
  p90Ms: { cb1: number; cb2: number }
  salidaPromedio: { cb1: number; cb2: number }
  criterios: { recall: boolean; falsosMal: boolean; costo: boolean; p90: boolean }
  seIntegra: boolean
}

/** Los cuatro criterios de CB2 contra CB1. El p90 puede subir hasta 0,2 s (margen de ruido). */
export function comparar(cb2: Metricas | undefined, cb1: Metricas | undefined): Comparacion | null {
  if (!cb2 || !cb1) return null
  const bajaPct = cb1.global.costoPorPreguntaUsd ? (100 * (cb1.global.costoPorPreguntaUsd - cb2.global.costoPorPreguntaUsd)) / cb1.global.costoPorPreguntaUsd : 0
  const criterios = {
    recall: cb2.claveMal.atrapadas >= cb1.claveMal.atrapadas && cb2.claveMal.n === cb1.claveMal.n,
    falsosMal: cb2.buenas.falsosMal <= cb1.buenas.falsosMal,
    costo: bajaPct >= 30,
    p90: cb2.global.p90Ms <= cb1.global.p90Ms + 200,
  }
  return {
    claveMal: { cb1: `${cb1.claveMal.atrapadas} de ${cb1.claveMal.n}`, cb2: `${cb2.claveMal.atrapadas} de ${cb2.claveMal.n}` },
    conError: { cb1: `${cb1.conError.atrapadas} de ${cb1.conError.n}`, cb2: `${cb2.conError.atrapadas} de ${cb2.conError.n}` },
    falsosMal: { cb1: cb1.buenas.falsosMal, cb2: cb2.buenas.falsosMal },
    costoPorPreguntaUsd: { cb1: cb1.global.costoPorPreguntaUsd, cb2: cb2.global.costoPorPreguntaUsd, bajaPct },
    p90Ms: { cb1: cb1.global.p90Ms, cb2: cb2.global.p90Ms },
    salidaPromedio: { cb1: cb1.global.salidaPromedio, cb2: cb2.global.salidaPromedio },
    criterios,
    seIntegra: criterios.recall && criterios.falsosMal && criterios.costo && criterios.p90,
  }
}

export function informeComparado(r: Resultado, cb1: Resultado): string {
  const c = comparar(r.metricas.sonnet, cb1.metricas.sonnet)
  const m = r.metricas.sonnet
  const m1 = cb1.metricas.sonnet
  const sino = (b: boolean) => (b ? 'sí' : 'no')
  return [
    '# CB2b · La coherencia sin falsos «mal»',
    '',
    `${r.simulado ? '**EN SECO**: IA simulada, sólo prueba el script; los números no sirven para decidir.' : 'Sonnet real contra staging, con los plazos de producción.'} Fecha ${r.fecha}. Gasto medido: ${dolar(r.gastoUsd)} (tope ${dolar(r.topeUsd)}). Misma muestra y misma verdad que CB1 (etiqueta más relectura de Opus, sin volver a pagarla). ${r.cortado ? `**Se cortó: ${r.cortado}**` : 'Corrida completa.'}`,
    '',
    'Cambio: sólo el prompt de coherencia, que aclara que una explicación simplificada o que no detalla todos los pasos no es un error. Sin brevedad y sin techos nuevos.',
    '',
    '## CB1 contra CB2',
    '',
    c && m && m1
      ? [
          '| | CB1 (Sonnet) | CB2 (Sonnet) | Criterio |',
          '|---|---|---|---|',
          `| Preguntas medidas | ${m1.llamadas} | ${m.llamadas} | |`,
          `| Recall de claves mal | ${c.claveMal.cb1} | ${c.claveMal.cb2} | sigue igual: ${sino(c.criterios.recall)} |`,
          `| Recall de cualquier error | ${c.conError.cb1} | ${c.conError.cb2} | informativo |`,
          `| Falsos «mal» | ${m1.buenas.falsosMal} de ${m1.buenas.n} (${pc(m1.buenas.pctFalsosMal)}) | ${m.buenas.falsosMal} de ${m.buenas.n} (${pc(m.buenas.pctFalsosMal)}) | 9 o menos: ${sino(c.criterios.falsosMal)} |`,
          `|   por la llamada a ciegas | ${m1.buenas.ciego} | ${m.buenas.ciego} | |`,
          `|   por la coherencia | ${m1.buenas.coherencia} | ${m.buenas.coherencia} | |`,
          `| Vencidas | ${m1.global.vencidas} | ${m.global.vencidas} | |`,
          `| Latencia p50 | ${segs(m1.global.p50Ms)} | ${segs(m.global.p50Ms)} | |`,
          `| Latencia p90 | ${segs(m1.global.p90Ms)} | ${segs(m.global.p90Ms)} | no sube más de 0,2 s: ${sino(c.criterios.p90)} |`,
          `| Costo por pregunta | ${dolar(m1.global.costoPorPreguntaUsd)} | ${dolar(m.global.costoPorPreguntaUsd)} | baja 30 % o más (${f1(c.costoPorPreguntaUsd.bajaPct)} %): ${sino(c.criterios.costo)} |`,
          `| Tokens de salida por pregunta | ${Math.round(m1.global.salidaPromedio)} | ${Math.round(m.global.salidaPromedio)} | |`,
          '',
          `**Veredicto: ${c.seIntegra ? 'SE INTEGRA' : 'NO SE INTEGRA'}.**`,
        ].join('\n')
      : 'Sin mediciones comparables.',
    '',
    '## Por tipo (CB2)',
    '',
    m ? tablaDeGrupos(r, 'Tipo', (x) => [['Numérica', x.porTipo.numerica], ['No numérica', x.porTipo.noNumerica]]) : '',
    '',
    '## Por materia (CB2)',
    '',
    m ? tablaDeGrupos(r, 'Materia', (x) => Object.entries(x.porMateria)) : '',
    '',
    '## Claves mal o errores que no atrapó, y falsos «mal» (CB2)',
    '',
    r.fallidas.length ? r.fallidas.map((f) => `- ${f.id}: veredicto ${f.estado}${f.causa ? ` (${f.causa})` : ''}; verdad: ${f.verdad.claveMal ? 'clave mal' : f.verdad.conError ? 'con algún error' : 'sin defecto'}.`).join('\n') : 'Ninguno.',
    '',
  ].join('\n')
}

// ─── IA simulada y llamadas reales ───────────────────────────────────────────

type Ctx = {
  real: boolean
  maxUsd: number
  concurrencia: number
  semilla: number
  gastado: number
  fase: string
  porFase: Record<string, number>
  cortar: AbortController
  ia: Awaited<ReturnType<typeof import('./medir-claves').iaSimulada>> | null
  salidaDir: string
  /** CB2: sólo Sonnet (sin la variante de Haiku). */
  soloSonnet?: boolean
  /** CB2: la verdad ya fijada por CB1 (etiqueta más relectura): no se vuelve a pagar a Opus. */
  verdadPrevia?: Map<string, Verdad>
  /** CB2: sólo estas preguntas (para una piloto chica). */
  soloIds?: string[]
}

function gastar(ctx: Ctx, costo: number) {
  ctx.gastado += costo
  ctx.porFase[ctx.fase] = (ctx.porFase[ctx.fase] ?? 0) + costo
  if (ctx.gastado >= ctx.maxUsd && !ctx.cortar.signal.aborted) {
    console.log(`Tope de gasto alcanzado (${dolar(ctx.gastado)} de ${dolar(ctx.maxUsd)}): se corta.`)
    ctx.cortar.abort()
  }
}

async function enPool<T, R>(xs: T[], n: number, f: (x: T) => Promise<R>, señal: AbortSignal): Promise<R[]> {
  const out: R[] = []
  let i = 0
  const worker = async () => {
    while (i < xs.length && !señal.aborted) {
      const x = xs[i++]
      out.push(await f(x))
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, n) }, worker))
  return out
}

/** El juez real (Opus): una llamada por tanda de 15, con el esquema ampliado. */
async function juzgarConOpus(ctx: Ctx, items: Record<string, unknown>[], sistema: string): Promise<Map<string, EtiquetaAmpliada>> {
  const salida = new Map<string, EtiquetaAmpliada>()
  for (let i = 0; i < items.length; i += 15) {
    if (ctx.cortar.signal.aborted) break
    const tanda = items.slice(i, i + 15)
    if (ctx.ia) {
      const { etiquetas, costoUsd } = await ctx.ia.juzgar(tanda)
      gastar(ctx, costoUsd)
      for (const e of etiquetas) salida.set(e.id, e)
      continue
    }
    const { z } = await import('zod')
    const { generateObject } = await import('ai')
    const { modeloPara, opcionesDeEsfuerzo, evaluadorDeCalidad } = await import('../../lib/modelos-ia')
    const { estimateCostUsd, usageDelSdk } = await import('./lib/evaluator')
    const esquema = z.object({
      items: z.array(
        z.object({
          id: z.string(),
          respuesta_del_juez: z.string(),
          clave_correcta: z.boolean(),
          mas_de_una_correcta: z.boolean(),
          explicacion_contradice: z.boolean(),
          contenido_falso: z.boolean(),
          fuera_del_temario: z.boolean(),
          nivel_inadecuado: z.boolean(),
          nota: z.string(),
        }),
      ),
    })
    const r = (await generateObject({
      model: modeloPara('evaluar_calidad', {}, process.env).modelo,
      schema: esquema,
      maxOutputTokens: 16000,
      maxRetries: 1,
      abortSignal: ctx.cortar.signal,
      system: sistema,
      prompt: `PREGUNTAS (JSON):\n${JSON.stringify(tanda, null, 1)}`,
      providerOptions: { anthropic: opcionesDeEsfuerzo('medio') } as never,
    } as never)) as unknown as { object: { items: EtiquetaAmpliada[] }; usage: Parameters<typeof usageDelSdk>[0] }
    gastar(ctx, estimateCostUsd(evaluadorDeCalidad(process.env).id, usageDelSdk(r.usage)))
    for (const e of r.object.items) salida.set(e.id, e)
  }
  return salida
}

const conContextoDelPedido = (i: Item) => ({ ...itemParaElJuez(i.id, i.pregunta), ...(i.pedido ? { materia: i.pedido.materia, nivel: i.pedido.nivel, grado: i.pedido.grado, temas_pedidos: i.pedido.temas } : {}) })

export const SISTEMA_DE_RELECTURA =
  SISTEMA_DEL_JUEZ_OTRAS +
  ' Esta es una SEGUNDA LECTURA: la etiqueta anterior y el verificador automático no coinciden sobre cada pregunta. Cada ítem trae "etiqueta_anterior" y "veredicto_del_verificador" (con su motivo). ' +
  'Resolvela de nuevo desde cero, con todas las cuentas y revisando el contenido, sin darle la razón a ninguno de los dos: decidí vos y respondé con los mismos campos.'

// ─── El set nuevo (Superior, ficticio) ───────────────────────────────────────

const TF_MC: Pedido['tipos'] = ['multiple_choice', 'true_false']
interface PedidoNuevo extends Pedido {
  cantidad: number
}
export const PEDIDOS_NUEVOS: PedidoNuevo[] = [
  { id: 'did-1', materia: 'Didáctica general', nivel: 'Superior', grado: '1', cantidad: 8, temas: ['El currículum y la planificación: objetivos, contenidos y criterios de evaluación', 'La transposición didáctica y el contrato didáctico'], tipos: TF_MC },
  { id: 'did-2', materia: 'Didáctica general', nivel: 'Superior', grado: '1', cantidad: 8, temas: ['Estrategias de enseñanza y secuencias didácticas', 'Evaluación de los aprendizajes: diagnóstica, formativa y sumativa'], tipos: TF_MC },
  { id: 'qui-1', materia: 'Química', nivel: 'Superior', grado: '1', cantidad: 8, temas: ['Estequiometría: moles, masas molares y reactivo limitante', 'Soluciones: concentración molar y pH'], tipos: ['multiple_choice', 'numeric', 'true_false'] },
  { id: 'nat-1', materia: 'Ciencias Naturales', nivel: 'Superior', grado: '1', cantidad: 8, temas: ['Los seres vivos: clasificación y niveles de organización', 'La materia: propiedades, estados y cambios', 'El ciclo del agua y el flujo de energía en los ecosistemas'], tipos: TF_MC },
]

/** Recorta lo generado a 15 de Didáctica y 15 de Química + Naturales (8 y 7). */
export const CUPO_NUEVO: Record<string, number> = { 'did-1': 8, 'did-2': 7, 'qui-1': 8, 'nat-1': 7 }

async function generarNuevas(ctx: Ctx): Promise<SetViejo & { costo: number }> {
  const { generateQuiz } = await import('../../lib/quiz-generation')
  const { estimateCostUsd } = await import('../../lib/ai-usage')
  const { idModeloPara } = await import('../../lib/modelos-ia')
  const generador = ctx.real ? idModeloPara('generar_cuestionario') : 'simulado'
  const preguntas: SetViejo['preguntas'] = []
  let costo = 0
  for (const p of PEDIDOS_NUEVOS) {
    if (ctx.cortar.signal.aborted) break
    const topics = p.temas.map((name, i) => ({ id: `t${i + 1}`, name }))
    const uso = { e: 0, s: 0 }
    try {
      const r = await generateQuiz(
        { subject: p.materia, subjectUnits: [{ name: 'Unidad 1', topics }], topics, mode: 'practico' as const, previousQuestions: [], questionCount: p.cantidad, nivel: p.nivel, grado: p.grado, carrera: '', difficulty: 'intermedio', explicitQuestionTypes: p.tipos as never[] } as never,
        (u) => { uso.e += u?.inputTokens ?? 0; uso.s += u?.outputTokens ?? 0 },
        undefined,
        { ...(ctx.ia ? { modelo: ctx.ia.modelo as never } : {}), signal: ctx.cortar.signal },
      )
      const c = estimateCostUsd(generador, uso.e, uso.s)
      costo += c
      gastar(ctx, c)
      if (!r.ok) {
        console.log(`${p.id}: sin preguntas (${r.message})`)
        continue
      }
      ;(r.questions as unknown as Record<string, unknown>[]).slice(0, CUPO_NUEVO[p.id]).forEach((q, i) => preguntas.push({ id: `${p.id}-${i + 1}`, pedido: p.id, pregunta: q }))
      console.log(`${p.id}: ${preguntas.filter((x) => x.pedido === p.id).length} preguntas · ${dolar(ctx.gastado)} acumulado`)
    } catch (e) {
      console.log(`${p.id}: ERROR ${(e instanceof Error ? e.message : String(e)).slice(0, 160)}`)
    }
  }
  return { pedidos: PEDIDOS_NUEVOS, preguntas, etiquetas: {}, costo }
}

// ─── El verificador ──────────────────────────────────────────────────────────

async function medirTodas(ctx: Ctx, clave: ClaveDeModelo, items: Item[]): Promise<Medicion[]> {
  const { verificarPregunta } = await import('../../lib/verificar-pregunta')
  const { estimateCostUsd } = await import('../../lib/ai-usage')
  let modelo: unknown
  let idCosto = clave === 'sonnet' ? 'claude-sonnet-5-5' : 'claude-haiku-5-5'
  if (ctx.real) {
    // Sólo cambia el verificador; la generación, el juez y el respaldo siguen como en producción.
    fijarModelosDeProduccion(process.env, VARIANTES[clave])
    exigirModelosAnthropic(process.env)
    const { modeloPara, idModeloPara } = await import('../../lib/modelos-ia')
    modelo = modeloPara('verificar_pregunta', {}, process.env).modelo
    idCosto = idModeloPara('verificar_pregunta', process.env)
  }
  return enPool(
    items,
    ctx.concurrencia,
    async (item): Promise<Medicion> => {
      let entrada = 0
      let salida = 0
      const t0 = Date.now()
      const r = await verificarPregunta(item.pregunta, {
        ...(ctx.ia ? { llamar: ctx.ia.llamar as never } : { modelo: modelo as never }),
        materia: item.materia,
        signal: ctx.cortar.signal,
        alUso: ({ usage }) => {
          entrada += usage?.inputTokens ?? 0
          salida += usage?.outputTokens ?? 0
        },
      })
      const ms = Date.now() - t0
      const costoUsd = estimateCostUsd(idCosto, entrada, salida)
      gastar(ctx, costoUsd)
      return { id: item.id, estado: r.estado, causa: r.causa ?? null, entrada, salida, ms, costoUsd, ...(r.estado === 'mal' && r.motivo ? { motivo: r.motivo } : {}) }
    },
    ctx.cortar.signal,
  )
}

// ─── La corrida ──────────────────────────────────────────────────────────────

export interface Rutas {
  claves: string
  otras: string
  nuevo: string
  informeMd: string
  informeJson: string
  /** CB2: el JSON de CB1, para la comparación lado a lado. */
  cb1Json?: string
}

export const rutasEn = (raiz: string, simulado: boolean, salida?: string): Rutas => {
  const calidad = join(raiz, 'docs', 'calidad')
  const sufijo = simulado ? '.simulado' : ''
  return {
    claves: join(calidad, 'claves-set-2026-12-07.json'),
    otras: join(calidad, 'otras-materias-set-2026-12-07.json'),
    nuevo: join(calidad, `verificador-cb1-set-nuevo${sufijo}.json`),
    informeMd: join(calidad, `${salida ?? 'verificador-cb1-2026-12-20'}${sufijo}.md`),
    informeJson: join(calidad, `${salida ?? 'verificador-cb1-2026-12-20'}${sufijo}.json`),
    cb1Json: join(calidad, 'verificador-cb1-2026-12-20.json'),
  }
}

const leerSet = (ruta: string) => JSON.parse(readFileSync(ruta, 'utf8')) as SetViejo

function escribir(ruta: string, texto: string) {
  mkdirSync(dirname(ruta), { recursive: true })
  writeFileSync(ruta, texto, 'utf8')
}

export async function ejecutar(ctx: Ctx, rutas: Rutas): Promise<Resultado> {
  const fecha = new Date().toISOString().slice(0, 10)
  let cortado: string | null = null
  const marcarCorte = (donde: string) => {
    if (ctx.cortar.signal.aborted && !cortado) cortado = `el tope de ${dolar(ctx.maxUsd)} se alcanzó ${donde}.`
  }

  // 1) El set nuevo: se reutiliza si ya está generado y etiquetado (no se paga dos veces).
  ctx.fase = 'generacion'
  let nuevoSet: SetViejo
  if (ctx.real && existsSync(rutas.nuevo) && Object.keys(leerSet(rutas.nuevo).etiquetas ?? {}).length > 0) {
    nuevoSet = leerSet(rutas.nuevo)
    console.log(`Set nuevo reutilizado de ${rutas.nuevo} (${nuevoSet.preguntas.length} preguntas).`)
  } else {
    const g = await generarNuevas(ctx)
    nuevoSet = { pedidos: g.pedidos, preguntas: g.preguntas, etiquetas: {} }
    marcarCorte('al generar el set nuevo')
    // 2) La etiqueta de Opus sobre las nuevas.
    ctx.fase = 'etiqueta_opus'
    const itemsSinEtiqueta = nuevoSet.preguntas.map((p) => ({ ...itemParaElJuez(p.id, p.pregunta as Preg), ...pedidoDe(nuevoSet.pedidos, p.pedido) }))
    const etiquetas = await juzgarConOpus(ctx, itemsSinEtiqueta, SISTEMA_DEL_JUEZ_OTRAS)
    for (const [id, e] of etiquetas) nuevoSet.etiquetas[id] = e
    marcarCorte('al etiquetar el set nuevo')
    escribir(rutas.nuevo, JSON.stringify({ fecha, simulado: !ctx.real, nota: 'Preguntas ficticias de Superior, generadas con Haiku SIN verificador (CB1). Etiqueta: Opus como juez.', modelos: { generador: 'haiku', juez: 'opus' }, pedidos: nuevoSet.pedidos, preguntas: nuevoSet.preguntas, etiquetas: nuevoSet.etiquetas, costo: { totalUsd: Number(ctx.gastado.toFixed(6)) } }, null, 2))
  }

  let items = armarMuestra(itemsDeSet(leerSet(rutas.claves), 'claves', 'c'), itemsDeSet(leerSet(rutas.otras), 'otras', 'o'), itemsDeSet(nuevoSet, 'nuevo', 'n'), ctx.semilla)
  if (ctx.soloIds) items = items.filter((i) => ctx.soloIds?.includes(i.id))
  const verdadInicial = new Map(items.map((i) => [i.id, ctx.verdadPrevia?.get(i.id) ?? verdadDe(i.etiqueta)]))
  const n: Record<string, number> = { total: items.length, 'de claves': items.filter((i) => i.origen === 'claves').length, 'de otras materias': items.filter((i) => i.origen === 'otras').length, nuevas: items.filter((i) => i.origen === 'nuevo').length }
  console.log(`Muestra: ${items.length} preguntas (${Object.entries(n).filter(([k]) => k !== 'total').map(([k, v]) => `${k} ${v}`).join(', ')}).`)

  // 3) El verificador, con cada modelo, sobre las mismas preguntas.
  const meds: Record<ClaveDeModelo, Medicion[]> = { sonnet: [], haiku: [] }
  const aMedir: ClaveDeModelo[] = ctx.soloSonnet ? ['sonnet'] : MODELOS_A_MEDIR
  for (const clave of aMedir) {
    if (ctx.cortar.signal.aborted) break
    ctx.fase = `verificador_${clave}`
    meds[clave] = await medirTodas(ctx, clave, items)
    marcarCorte(`midiendo con ${clave}`)
    console.log(`${clave}: ${meds[clave].length} llamadas · ${dolar(ctx.gastado)} acumulado`)
  }

  // 4) Relectura de Opus donde el verificador y la etiqueta no coinciden.
  ctx.fase = 'relectura_opus'
  const verdad = new Map(verdadInicial)
  const ids = ctx.verdadPrevia ? [] : desacuerdos(items, meds, verdad)
  let cambiaron = 0
  if (ids.length > 0 && !ctx.cortar.signal.aborted) {
    const deLaRelectura = items.filter((i) => ids.includes(i.id)).map((i) => ({
      ...conContextoDelPedido(i),
      etiqueta_anterior: { hay_error: hayError(i.etiqueta), nota: i.etiqueta.nota ?? '' },
      veredicto_del_verificador: MODELOS_A_MEDIR.map((k) => `${k}: ${meds[k].find((m) => m.id === i.id)?.estado ?? 's/d'}`).join(' · '),
    }))
    const nuevas = await juzgarConOpus(ctx, deLaRelectura, SISTEMA_DE_RELECTURA)
    for (const [id, e] of nuevas) {
      const antes = verdad.get(id)
      const despues = verdadDe(e)
      if (antes && (antes.claveMal !== despues.claveMal || antes.conError !== despues.conError)) cambiaron++
      verdad.set(id, despues)
    }
    marcarCorte('en la relectura')
  }

  const porModelo = (v: Map<string, Verdad>) => Object.fromEntries(MODELOS_A_MEDIR.filter((k) => meds[k].length > 0).map((k) => [k, calcularMetricas(items, meds[k], v)])) as Partial<Record<ClaveDeModelo, Metricas>>
  const fallidas = MODELOS_A_MEDIR.flatMap((k) =>
    meds[k].flatMap((m) => {
      const v = verdad.get(m.id)
      if (!v) return []
      const noAtrapo = v.conError && m.estado !== 'mal'
      const falso = !v.conError && m.estado === 'mal'
      return noAtrapo || falso ? [{ id: m.id, modelo: k, estado: m.estado, causa: m.causa, verdad: v }] : []
    }),
  )
  const resultado: Resultado = {
    simulado: !ctx.real,
    fecha,
    topeUsd: ctx.maxUsd,
    gastoUsd: Number(ctx.gastado.toFixed(6)),
    gastoPorFase: Object.fromEntries(Object.entries(ctx.porFase).map(([k, v]) => [k, Number(v.toFixed(6))])),
    cortado,
    n,
    relecturas: { revisadas: ids.length, cambiaronVerdad: cambiaron },
    metricas: porModelo(verdad),
    metricasConLaEtiquetaInicial: porModelo(verdadInicial),
    acuerdo: meds.sonnet.length && meds.haiku.length ? acuerdoEntre(meds.sonnet, meds.haiku) : null,
    llamadasHechas: Object.fromEntries(aMedir.map((k) => [k, meds[k].length])),
    fallidas,
  }
  const cb1 = ctx.soloSonnet && rutas.cb1Json && existsSync(rutas.cb1Json) ? (JSON.parse(readFileSync(rutas.cb1Json, 'utf8')) as Resultado & { mediciones: Record<ClaveDeModelo, Medicion[]> }) : null
  escribir(rutas.informeMd, cb1 ? informeComparado(resultado, cb1) : informeMarkdown(resultado))
  // El JSON no lleva texto de preguntas: sólo ids, veredictos y cuentas.
  escribir(
    rutas.informeJson,
    JSON.stringify(
      {
        ...resultado,
        items: items.map((i) => ({ id: i.id, origen: i.origen, materia: i.materia, tipo: i.tipo, verdadInicial: verdadInicial.get(i.id), verdadFinal: verdad.get(i.id) })),
        mediciones: meds,
        ...(cb1 ? { comparacionConCb1: comparar(resultado.metricas.sonnet, cb1.metricas.sonnet) } : {}),
      },
      null,
      2,
    ),
  )
  console.log(`\nEscrito en ${rutas.informeMd}\nGasto medido: ${dolar(ctx.gastado)} de ${dolar(ctx.maxUsd)}.`)
  return resultado
}

function pedidoDe(pedidos: Pedido[], id: string) {
  const p = pedidos.find((x) => x.id === id)
  return p ? { materia: p.materia, nivel: p.nivel, grado: p.grado, temas_pedidos: p.temas } : {}
}

// ─── CB3 · sólo la llamada de coherencia, antes y después de revisar el contenido ─────────

/** El nombre de una materia sin tildes ni mayúsculas, para comparar `--materias=`. */
export const normalizarMateria = (m: string): string => m.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()

export const filtrarPorMaterias = <T extends { materia: string }>(xs: T[], materias: string[]): T[] => {
  const q = new Set(materias.map(normalizarMateria).filter(Boolean))
  return q.size === 0 ? xs : xs.filter((x) => q.has(normalizarMateria(x.materia)))
}

export interface JsonDeBn2 {
  variantes: Record<string, { pedidos: { pedido: string; materia: string; preguntas: { id: string; pregunta: Record<string, unknown>; etiqueta?: EtiquetaAmpliada }[] }[] }>
}

/** Las preguntas con etiqueta de un informe de BN2 (`final-bn2-claves-*.json`), de las materias pedidas. */
export function itemsDeBn2(bn2: JsonDeBn2, materias: string[]): Item[] {
  const salida: Item[] = []
  for (const v of Object.values(bn2.variantes)) {
    for (const p of v.pedidos) {
      if (filtrarPorMaterias([{ materia: p.materia }], materias).length === 0) continue
      for (const q of p.preguntas) {
        if (!q.etiqueta) continue
        const pregunta = q.pregunta as Preg
        salida.push({ id: `b:${q.id}`, origen: 'otras', materia: p.materia, tipo: pregunta.type, numerica: pregunta.type === 'numeric', pregunta, etiqueta: q.etiqueta })
      }
    }
  }
  return salida
}

export type Condicion = 'antes' | 'despues'
export const CONDICIONES: Condicion[] = ['antes', 'despues']

export interface ResultadoCoherencia {
  simulado: boolean
  fecha: string
  topeUsd: number
  gastoUsd: number
  cortado: string | null
  materias: string[]
  n: number
  plazosMs: Record<Condicion, number>
  metricas: Partial<Record<Condicion, Metricas>>
  /** Por pregunta: la verdad usada y el veredicto de cada condición. */
  filas: { id: string; materia: string; tipo: string; verdad: Verdad; antes?: Medicion; despues?: Medicion }[]
  /** Cambios de veredicto entre antes y después. */
  cambios: { id: string; verdad: Verdad; antes: string; despues: string; motivo?: string }[]
}

export function informeCoherenciaMarkdown(r: ResultadoCoherencia): string {
  const a = r.metricas.antes
  const d = r.metricas.despues
  const col = (f: (m: Metricas) => string) => [a, d].map((m) => (m ? f(m) : 's/d')).join(' | ')
  const tabla = [
    '| | Antes (coherencia sin contenido, plazo 4 s) | Después (coherencia con contenido, plazo 6 s) |',
    '|---|---|---|',
    `| Preguntas medidas | ${col((m) => String(m.llamadas))} |`,
    `| Con algún error (verdad) | ${col((m) => String(m.conError.n))} |`,
    `| Errores atrapados | ${col((m) => `${m.conError.atrapadas} de ${m.conError.n} (${pc(m.conError.recallPct)})`)} |`,
    `| Falsos «mal» (sobre las sin defecto) | ${col((m) => `${m.buenas.falsosMal} de ${m.buenas.n} (${pc(m.buenas.pctFalsosMal)})`)} |`,
    `| Vencidas | ${col((m) => `${m.global.vencidas} de ${m.global.n}`)} |`,
    `| Latencia p50 / p90 | ${col((m) => `${segs(m.global.p50Ms)} / ${segs(m.global.p90Ms)}`)} |`,
    `| Costo por llamada | ${col((m) => dolar(m.global.costoPorPreguntaUsd))} |`,
    `| Tokens de salida (promedio) | ${col((m) => String(Math.round(m.global.salidaPromedio)))} |`,
  ].join('\n')
  const nombre = (m?: Medicion) => (m ? `${m.estado}${m.causa ? ` (${m.causa})` : ''}` : 's/d')
  const conocidas = r.filas.filter((f) => f.verdad.conError)
  return [
    '# CB3 · Revisar el contenido en Química, Naturales y Geografía',
    '',
    `${r.simulado ? '**EN SECO**: IA simulada, los números no sirven para decidir.' : 'Modelo real (Sonnet, el verificador de producción) contra staging, SOLO la llamada de coherencia.'} Fecha ${r.fecha}. Gasto medido: ${dolar(r.gastoUsd)} (tope ${dolar(r.topeUsd)}).${r.cortado ? ` **Se cortó: ${r.cortado}**` : ''}`,
    '',
    `Materias: ${r.materias.join(', ') || 'todas'}. n = ${r.n}. Verdad: la etiqueta existente (en CB1 la final, con la relectura de Opus; en BN2 la de su informe). Las dos condiciones corren sobre la misma pregunta a la vez.`,
    '',
    tabla,
    '',
    '## Errores conocidos',
    '',
    conocidas.length ? conocidas.map((f) => `- ${f.id} (${f.materia}): antes ${nombre(f.antes)} · después ${nombre(f.despues)}`).join('\n') : 'Ninguno en la muestra.',
    '',
    '## Cambios de veredicto (antes → después)',
    '',
    r.cambios.length ? r.cambios.map((c) => `- ${c.id}: ${c.antes} → ${c.despues}; verdad: ${c.verdad.conError ? 'con error' : 'sin defecto'}${c.motivo ? `. Motivo: ${c.motivo}` : ''}`).join('\n') : 'Ninguno.',
    '',
  ].join('\n')
}

export interface MotivoPorId {
  [id: string]: string
}

async function medirSoloCoherencia(ctx: Ctx, items: Item[], verdad: Map<string, Verdad>, materias: string[], rutas: { md: string; json: string }): Promise<ResultadoCoherencia> {
  const { llamadaConModelo, plazoDeCoherenciaMs, promptsDeVerificacion, SISTEMA_COHERENCIA, SISTEMA_COHERENCIA_CON_CONTENIDO, esquemaCoherencia } = await import('../../lib/verificar-pregunta')
  const { estimateCostUsd } = await import('../../lib/ai-usage')
  let llamar: (p: { tarea: 'coherencia'; sistema: string; prompt: string; signal: AbortSignal }) => Promise<{ objeto: unknown; usage?: { inputTokens?: number; outputTokens?: number } }>
  let idCosto = 'claude-sonnet-5-5'
  if (ctx.real) {
    fijarModelosDeProduccion(process.env, VARIANTES.sonnet)
    exigirModelosAnthropic(process.env)
    const { modeloPara, idModeloPara } = await import('../../lib/modelos-ia')
    llamar = llamadaConModelo(modeloPara('verificar_pregunta', {}, process.env).modelo) as never
    idCosto = idModeloPara('verificar_pregunta', process.env)
  } else {
    llamar = ctx.ia?.llamar as never
  }
  const plazosMs: Record<Condicion, number> = { antes: plazoDeCoherenciaMs(undefined, false), despues: plazoDeCoherenciaMs(undefined, true) }
  const motivos: Record<string, string> = {}

  const una = async (item: Item, cond: Condicion): Promise<Medicion> => {
    const conContenido = cond === 'despues'
    const prompts = promptsDeVerificacion(item.pregunta, conContenido)
    const corte = new AbortController()
    const alAbortar = () => corte.abort()
    ctx.cortar.signal.addEventListener('abort', alAbortar, { once: true })
    const t0 = Date.now()
    let reloj: ReturnType<typeof setTimeout> | undefined
    const vencido = new Promise<'vencido'>((res) => {
      reloj = setTimeout(() => {
        corte.abort()
        res('vencido')
      }, plazosMs[cond])
    })
    try {
      const r = await Promise.race([llamar({ tarea: 'coherencia', sistema: conContenido ? SISTEMA_COHERENCIA_CON_CONTENIDO : SISTEMA_COHERENCIA, prompt: prompts.coherencia, signal: corte.signal }), vencido])
      const ms = Date.now() - t0
      if (r === 'vencido') return { id: item.id, estado: 'sin_verificar', causa: 'vencido', entrada: 0, salida: 0, ms, costoUsd: 0 }
      const entrada = r.usage?.inputTokens ?? 0
      const salida = r.usage?.outputTokens ?? 0
      const costoUsd = estimateCostUsd(idCosto, entrada, salida)
      gastar(ctx, costoUsd)
      const leido = esquemaCoherencia.safeParse(r.objeto)
      if (!leido.success) return { id: item.id, estado: 'sin_verificar', causa: null, entrada, salida, ms, costoUsd }
      if (!leido.data.sostiene) motivos[`${item.id}|${cond}`] = leido.data.motivo
      return { id: item.id, estado: leido.data.sostiene ? 'ok' : 'mal', causa: leido.data.sostiene ? null : 'coherencia', entrada, salida, ms, costoUsd }
    } catch {
      return { id: item.id, estado: 'sin_verificar', causa: null, entrada: 0, salida: 0, ms: Date.now() - t0, costoUsd: 0 }
    } finally {
      if (reloj) clearTimeout(reloj)
      ctx.cortar.signal.removeEventListener('abort', alAbortar)
    }
  }

  ctx.fase = 'coherencia'
  const pares = await enPool(items, ctx.concurrencia, async (item) => ({ item, antes: await una(item, 'antes'), despues: await una(item, 'despues') }), ctx.cortar.signal)
  const hechas = new Set(pares.map((p) => p.item.id))
  const hechos = items.filter((i) => hechas.has(i.id))
  const porOrden = new Map(pares.map((p) => [p.item.id, p]))
  const metricas = Object.fromEntries(CONDICIONES.map((c) => [c, calcularMetricas(hechos, pares.map((p) => p[c]), verdad)])) as Partial<Record<Condicion, Metricas>>
  const filas = hechos.map((i) => ({ id: i.id, materia: i.materia, tipo: i.tipo, verdad: verdad.get(i.id) as Verdad, antes: porOrden.get(i.id)?.antes, despues: porOrden.get(i.id)?.despues }))
  const cambios = filas
    .filter((f) => f.antes && f.despues && f.antes.estado !== f.despues.estado)
    .map((f) => ({ id: f.id, verdad: f.verdad, antes: f.antes?.estado ?? 's/d', despues: f.despues?.estado ?? 's/d', motivo: motivos[`${f.id}|despues`] ?? motivos[`${f.id}|antes`] }))
  const resultado: ResultadoCoherencia = {
    simulado: !ctx.real,
    fecha: new Date().toISOString().slice(0, 10),
    topeUsd: ctx.maxUsd,
    gastoUsd: Number(ctx.gastado.toFixed(6)),
    cortado: ctx.cortar.signal.aborted ? `el tope de ${dolar(ctx.maxUsd)} se alcanzó con ${hechos.length} de ${items.length} preguntas.` : null,
    materias,
    n: hechos.length,
    plazosMs,
    metricas,
    filas,
    cambios,
  }
  escribir(rutas.md, informeCoherenciaMarkdown(resultado))
  escribir(rutas.json, JSON.stringify({ ...resultado, motivos }, null, 2))
  console.log(`\nEscrito en ${rutas.md}\nGasto medido: ${dolar(ctx.gastado)} de ${dolar(ctx.maxUsd)}.`)
  return resultado
}

/** Arma la muestra de CB3 con los tres archivos de entrada y la corre. Exportada para el test en seco. */
export async function ejecutarSoloCoherencia(ctx: Ctx, entrada: { nuevo: string; cb1Json: string; bn2: string }, materias: string[], rutas: { md: string; json: string }): Promise<ResultadoCoherencia> {
  const nuevo = leerSet(entrada.nuevo)
  const cb1 = JSON.parse(readFileSync(entrada.cb1Json, 'utf8')) as { items: { id: string; verdadFinal?: Verdad }[] }
  const bn2 = JSON.parse(readFileSync(entrada.bn2, 'utf8')) as JsonDeBn2
  const items = [...filtrarPorMaterias(itemsDeSet(nuevo, 'nuevo', 'n'), materias), ...itemsDeBn2(bn2, materias)]
  const verdad = new Map(items.map((i) => [i.id, verdadDe(i.etiqueta)]))
  for (const x of cb1.items) if (x.verdadFinal && verdad.has(x.id)) verdad.set(x.id, x.verdadFinal)
  console.log(`Muestra CB3: ${items.length} preguntas de ${materias.join(', ') || 'todas'}.`)
  return medirSoloCoherencia(ctx, items, verdad, materias, rutas)
}

// ─── Lo que corre sólo como script ───────────────────────────────────────────

const arg = (nombre: string) => process.argv.find((a) => a.startsWith(`--${nombre}=`))?.slice(nombre.length + 3)

async function main() {
  const real = process.argv.includes('--real')
  const maxUsd = Number(arg('max-usd')) || 1.2
  const soloSonnet = process.argv.includes('--solo-sonnet')
  const salida = arg('salida')
  const soloIds = arg('ids')?.split(',').filter(Boolean)
  const raiz = resolve(arg('salida-dir') ?? resolve(dirname(process.argv[1] ?? '.'), '..', '..'))
  if (real) {
    if (!process.argv.includes('--env=staging')) throw new Error('Lo real sólo corre contra staging: agregá --env=staging.')
    fijarModelosDeProduccion(process.env, VARIANTES.sonnet)
    process.env.MAESTRIA_ESFUERZO_EVALUAR_CALIDAD = 'medio'
    exigirModelosAnthropic(process.env)
    const { resolveDbTarget } = await import('../lib/db-target')
    const destino = await resolveDbTarget({ action: 'medición del verificador (sin escritura)', destructive: true })
    if (destino.environment !== 'staging') throw new Error(`La base es ${destino.environment}, no staging: no se mide.`)
    const { cargarClavesDeIA } = await import('./lib/entorno')
    cargarClavesDeIA()
    if (!process.env.ANTHROPIC_API_KEY && !process.env.AI_GATEWAY_API_KEY) {
      console.log('No hay ANTHROPIC_API_KEY ni AI_GATEWAY_API_KEY (ni en el entorno ni en .env.staging.local): la medición real se saltea.')
      return
    }
  }
  const { iaSimulada } = await import('./medir-claves')
  const ctx: Ctx = {
    real,
    maxUsd,
    concurrencia: Number(arg('concurrencia')) || 6,
    semilla: Number(arg('semilla')) || 20261220,
    gastado: 0,
    fase: 'generacion',
    porFase: {},
    cortar: new AbortController(),
    ia: real ? null : await iaSimulada(),
    salidaDir: raiz,
    ...(soloSonnet ? { soloSonnet } : {}),
    ...(soloIds ? { soloIds } : {}),
  }
  const rutas = rutasEn(raiz, !real, salida)
  if (soloSonnet) {
    // CB2: la verdad sale del JSON de CB1 (etiqueta más relectura); no se vuelve a pagar a Opus.
    if (!rutas.cb1Json || !existsSync(rutas.cb1Json)) throw new Error('--solo-sonnet necesita docs/calidad/verificador-cb1-2026-12-20.json')
    const cb1 = JSON.parse(readFileSync(rutas.cb1Json, 'utf8')) as { items: { id: string; verdadFinal: Verdad }[] }
    ctx.verdadPrevia = new Map(cb1.items.map((i) => [i.id, i.verdadFinal]))
  }
  console.log(real ? `REAL · tope ${dolar(maxUsd)} · salida en ${raiz}` : 'EN SECO (IA simulada)')
  if (process.argv.includes('--solo-coherencia')) {
    const materias = (arg('materias') ?? '').split(',').map((m) => m.trim()).filter(Boolean)
    const base = resolve(raiz, arg('salida') ?? join('docs', 'calidad', `verificador-cb3-2026-12-20${real ? '' : '.simulado'}`)).replace(/\.(md|json)$/, '')
    const calidad = join(raiz, 'docs', 'calidad')
    await ejecutarSoloCoherencia(ctx, { nuevo: join(calidad, 'verificador-cb1-set-nuevo.json'), cb1Json: join(calidad, 'verificador-cb1-2026-12-20.json'), bn2: join(calidad, 'final-bn2-claves-2026-12-10.json') }, materias, { md: `${base}.md`, json: `${base}.json` })
    return
  }
  await ejecutar(ctx, rutas)
}

export type { Ctx }
export { HAIKU, SONNET }

// Sólo corre como script: los tests importan lo de arriba sin disparar nada.
if (/medir-verificador\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${e instanceof Error ? e.message : e}`)
    process.exit(1)
  })
}
