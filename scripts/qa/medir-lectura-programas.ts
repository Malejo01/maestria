/**
 * Tanda BK · BK1 — Medición de la lectura de programas.
 *
 * Corre la lectura que usa la app para el programa de un alumno
 * (`/api/curriculum/parse-program`: texto del archivo + `leerProgramaConModelo`,
 * lib/leer-programa-ia.ts) contra cada archivo de una carpeta y compara con la
 * verdad de referencia: unidades y temas encontrados, nombre de la materia y
 * tiempo. Clasifica el tipo de error de cada programa. Metas: ≥ 95 % de unidades
 * y ≥ 90 % de temas.
 *
 * Dos fuentes, mismo cálculo:
 *   - Ficticios (se commitean): `qa-fixtures/programas-terciario/`; la referencia sale de `programas.mjs`.
 *   - Reales (NUNCA al repo): una carpeta con `NN-<lo que sea>.pdf|docx|jpg` y, al lado,
 *     `_referencia/NN.json` = { formato, materia, unidades: [{ nombre, temas: [] }] }. En
 *     la salida cada archivo es «programa NN» + formato: los nombres no se imprimen
 *     (llevan el de la institución) y tampoco el texto.
 *
 *   npx tsx scripts/qa/medir-lectura-programas.ts                         (ficticios, SIN IA: el lector es el respaldo heurístico de la app)
 *   npx tsx scripts/qa/medir-lectura-programas.ts --real --dir=<carpeta> --salida=<md> [--max-usd=1] [--solo=01,02] [--modelo=anthropic/claude-haiku-5-5]
 *
 * `--real` lee con el modelo (por defecto Haiku 5.5, sin respaldo; Gemini USD 0). Las claves salen del
 * entorno o de `.env.staging.local` del directorio donde corras. Un archivo sin texto (escaneo, foto) la
 * app lo rechaza hoy con un 422: se anota así y, aparte, se mide qué leería el modelo si el archivo
 * le fuera entero (`leerProgramaDeArchivoConModelo`).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join, resolve } from 'node:path'

// ─── Comparación (pura) ──────────────────────────────────────────────────────

export interface UnidadReferencia {
  nombre: string
  temas: string[]
}
export interface Referencia {
  formato: string
  materia: string | null
  unidades: UnidadReferencia[]
  /** Sin unidades numeradas: vale cualquier agrupación razonable (se mide por temas). */
  agrupacion?: 'libre'
  /** No es un programa de una materia (un acta, por ejemplo). */
  noEsPrograma?: boolean
}
export interface UnidadLeida {
  name: string
  topics: { name: string }[]
}

const PALABRAS_VACIAS = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'o', 'u', 'en', 'a', 'con', 'por', 'para', 'su', 'sus', 'al', 'un', 'una', 'que', 'se', 'como', 'segun', 'sobre', 'entre'])

/** Minúsculas, sin tildes ni puntuación, sin «Unidad 3», «1.2.» ni numeración romana al principio. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/^\s*(unidad(\s+tematica)?|modulo|eje|bloque)\s*(n[°ºo.]?\s*)?([0-9]+|[ivx]+)\b[\s:.\-–—)]*/i, '')
    .replace(/^\s*[\d]+(\.[\d]+)*[.)\-–\s]+/, '')
    .replace(/[^a-z0-9ñ\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Las palabras que cuentan, recortadas a 5 letras para tolerar plurales y derivados. */
export function palabrasClave(texto: string): string[] {
  return normalizar(texto)
    .split(' ')
    .filter((p) => p.length > 1 && !PALABRAS_VACIAS.has(p))
    .map((p) => p.replace(/s$/, '').slice(0, 5))
}

/** Qué parte de las palabras del más corto aparece en el otro (0 a 1). */
export function parecido(a: string, b: string): number {
  const pa = new Set(palabrasClave(a))
  const pb = new Set(palabrasClave(b))
  if (pa.size === 0 || pb.size === 0) return 0
  let comunes = 0
  for (const p of pa) if (pb.has(p)) comunes++
  return comunes / Math.min(pa.size, pb.size)
}

const UMBRAL_TEMA = 0.7
const UMBRAL_UNIDAD = 0.5
const UMBRAL_MATERIA = 0.6

/** Un tema de referencia está si algún tema leído (de cualquier unidad) lo contiene o lo reproduce. */
export function temaEncontrado(tema: string, leidos: readonly string[]): boolean {
  const n = palabrasClave(tema).length
  if (n === 0) return true
  return leidos.some((l) => {
    const p = parecido(tema, l)
    // Un tema de una sola palabra clave exige coincidir entera.
    return n === 1 ? p >= 1 : p >= UMBRAL_TEMA
  })
}

export interface ResultadoDeComparacion {
  unidadesReferencia: number
  unidadesLeidas: number
  unidadesEncontradas: number
  temasReferencia: number
  temasLeidos: number
  temasEncontrados: number
  /** Temas leídos que no corresponden a ningún tema de la referencia (texto de más: fundamentación, bibliografía, evaluación). */
  temasDeMas: number
  /** De los temas leídos, qué parte corresponde a la referencia (0 a 100). */
  pctPrecision: number
  pctUnidades: number
  pctTemas: number
  materiaOk: boolean | null
}

const pct = (parte: number, total: number) => (total === 0 ? 100 : Math.round((parte / total) * 1000) / 10)

export function compararConReferencia(ref: Referencia, leidas: readonly UnidadLeida[], materiaLeida: string | null): ResultadoDeComparacion {
  const todosLosTemas = leidas.flatMap((u) => u.topics.map((t) => t.name))
  let unidadesEncontradas = 0
  let temasEncontrados = 0
  for (const u of ref.unidades) {
    const hallados = u.temas.filter((t) => temaEncontrado(t, todosLosTemas))
    temasEncontrados += hallados.length
    // La unidad está si alguna leída lleva su nombre, o si trae al menos la mitad de sus temas.
    const porNombre = leidas.some((l) => parecido(u.nombre, l.name) >= UMBRAL_UNIDAD && palabrasClave(u.nombre).length > 0)
    const porTemas = u.temas.length > 0 && leidas.some((l) => u.temas.filter((t) => temaEncontrado(t, l.topics.map((x) => x.name))).length / u.temas.length >= 0.5)
    if (porNombre || porTemas) unidadesEncontradas++
  }
  const temasReferencia = ref.unidades.reduce((s, u) => s + u.temas.length, 0)
  const temasDeReferencia = ref.unidades.flatMap((u) => u.temas)
  const temasDeMas = todosLosTemas.filter((l) => !temasDeReferencia.some((t) => temaEncontrado(t, [l]) || temaEncontrado(l, [t]))).length
  return {
    unidadesReferencia: ref.unidades.length,
    unidadesLeidas: leidas.length,
    unidadesEncontradas,
    temasReferencia,
    temasLeidos: todosLosTemas.length,
    temasEncontrados,
    temasDeMas,
    pctPrecision: pct(todosLosTemas.length - temasDeMas, todosLosTemas.length),
    pctUnidades: pct(unidadesEncontradas, ref.unidades.length),
    pctTemas: pct(temasEncontrados, temasReferencia),
    materiaOk: ref.materia == null ? null : materiaLeida != null && parecido(ref.materia, materiaLeida) >= UMBRAL_MATERIA,
  }
}

// ─── Tipos de error ──────────────────────────────────────────────────────────

export const TIPOS_DE_ERROR = [
  'ok',
  'escaneado',
  'no_es_programa',
  'respaldo_sin_ia',
  'bibliografia_mezclada',
  'tabla',
  'unidades_partidas',
  'unidades_juntas',
  'temas_agrupados',
  'temas_perdidos',
  'texto_de_mas',
] as const
export type TipoDeError = (typeof TIPOS_DE_ERROR)[number]

export const META_UNIDADES = 95
export const META_TEMAS = 90
/** Que lo leído sea, en su mayoría, de la referencia: de lo contrario el alumno ve fundamentación y evaluación como «temas». */
export const META_PRECISION = 80

/** Una cita de bibliografía que se coló como tema: «Autor (2002)», «Ed.», «Editorial», «Cap.», una URL. */
export function pareceBibliografia(tema: string): boolean {
  return /\((19|20)\d{2}\)|\bEd(it)?\.|\bEditorial\b|\bCap(s|ítulo)?\.|\bpp?\.\s*\d|https?:\/\/|\bISBN\b/i.test(tema)
}

/** Cuántas líneas del texto son filas de tabla (`celda | celda`): así llegan las tablas de Word. */
export function filasDeTabla(texto: string): number {
  return texto.split(/\r?\n/).filter((l) => (l.match(/\|/g) ?? []).length >= 2).length
}

export function clasificarError(entrada: {
  sinTexto: boolean
  noEsPrograma?: boolean
  metodo: 'ai' | 'heuristic' | null
  comparacion: ResultadoDeComparacion | null
  temasLeidos: string[]
  filasDeTabla: number
  agrupacionLibre?: boolean
}): TipoDeError {
  if (entrada.sinTexto) return 'escaneado'
  if (entrada.noEsPrograma) return 'no_es_programa'
  const c = entrada.comparacion
  if (!c) return 'respaldo_sin_ia'
  if (entrada.metodo === 'heuristic') return 'respaldo_sin_ia'
  const unidadesOk = entrada.agrupacionLibre || c.pctUnidades >= META_UNIDADES
  const hayBibliografia = entrada.temasLeidos.filter(pareceBibliografia).length
  // Cumplir las metas con citas colgadas como temas no es leer bien: la bibliografía mezclada se marca igual.
  if (unidadesOk && c.pctTemas >= META_TEMAS && hayBibliografia === 0 && c.pctPrecision >= META_PRECISION) return 'ok'
  if (hayBibliografia > 0) return 'bibliografia_mezclada'
  if (unidadesOk && c.pctTemas >= META_TEMAS) return 'texto_de_mas'
  if (!entrada.agrupacionLibre) {
    if (c.unidadesLeidas > c.unidadesReferencia * 1.3 && c.unidadesLeidas - c.unidadesReferencia >= 2) return 'unidades_partidas'
    if (c.unidadesLeidas < c.unidadesReferencia * 0.8) return 'unidades_juntas'
  }
  if (entrada.filasDeTabla >= 5) return 'tabla'
  if (c.temasLeidos < c.temasReferencia * 0.7) return 'temas_agrupados'
  return 'temas_perdidos'
}

// ─── Casos ───────────────────────────────────────────────────────────────────

export interface Caso {
  /** «programa 03» (reales) o el nombre del ficticio. Nunca el nombre de archivo de un real. */
  etiqueta: string
  formato: string
  archivo: string
  referencia: Referencia
}

const MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.doc': 'application/msword',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
}

/** Los programas ficticios: la verdad sale de `programas.mjs` (unidades y temas; la bibliografía no cuenta como tema). */
export async function casosFicticios(carpeta: string): Promise<Caso[]> {
  const modulo = (await import(pathToUrl(resolve(carpeta, 'programas.mjs')))) as {
    PROGRAMAS: { archivo: string; formatos: string[]; materia: string; unidades: { titulo: string; temas: string[] }[] }[]
  }
  return modulo.PROGRAMAS.flatMap((p) =>
    p.formatos.map((f) => ({
      etiqueta: `${p.archivo} (${f})`,
      formato: f,
      archivo: join(carpeta, `${p.archivo}.${f}`),
      referencia: { formato: f, materia: p.materia, unidades: p.unidades.map((u, i) => ({ nombre: `Unidad ${i + 1}: ${u.titulo}`, temas: u.temas })) },
    })),
  )
}

/** Los reales: `NN-*.ext` más `_referencia/NN.json`. Sin referencia, el archivo se omite (y se avisa). */
export function casosReales(carpeta: string, solo?: string[]): { casos: Caso[]; sinReferencia: string[] } {
  const casos: Caso[] = []
  const sinReferencia: string[] = []
  for (const nombre of readdirSync(carpeta).sort()) {
    const m = nombre.match(/^(\d{2})-/)
    if (!m || !MIME[extname(nombre).toLowerCase()]) continue
    if (solo && !solo.includes(m[1])) continue
    const refPath = join(carpeta, '_referencia', `${m[1]}.json`)
    if (!existsSync(refPath)) {
      sinReferencia.push(`programa ${m[1]}`)
      continue
    }
    const referencia = JSON.parse(readFileSync(refPath, 'utf8')) as Referencia
    casos.push({ etiqueta: `programa ${m[1]}`, formato: referencia.formato, archivo: join(carpeta, nombre), referencia })
  }
  return { casos, sinReferencia }
}

function pathToUrl(p: string): string {
  return 'file:///' + p.replace(/\\/g, '/').replace(/^\/+/, '')
}

// ─── Medición ────────────────────────────────────────────────────────────────

export interface LecturaDelModelo {
  ok: boolean
  units: UnidadLeida[]
  materia: string | null
  metodo: 'ai' | 'heuristic'
  usd: number
}

export interface Lector {
  /** La lectura que usa la app, a partir del texto del archivo. */
  deTexto(texto: string, nombreDelArchivo: string): Promise<LecturaDelModelo>
  /** Lo que leería el modelo con el archivo entero (solo para lo que no tiene texto). */
  deArchivo?(buffer: Buffer, mimeType: string): Promise<LecturaDelModelo | null>
}

export interface Medida {
  etiqueta: string
  formato: string
  caracteres: number
  segundos: number
  comparacion: ResultadoDeComparacion | null
  error: TipoDeError
  metodo: 'ai' | 'heuristic' | null
  usd: number
  /** Si el archivo no tiene texto: lo que leería el modelo con el archivo entero. */
  conArchivoEntero?: { comparacion: ResultadoDeComparacion; segundos: number; usd: number } | null
  detalleFaltantes?: number
}

/** El lector sin IA: el respaldo heurístico de la app. Mide el piso (y arma el simulado sin gastar). */
export function lectorHeuristico(): Lector {
  return {
    async deTexto(texto) {
      const { parseHeuristic } = await import('../../lib/leer-programa-ia')
      const p = parseHeuristic(texto)
      return { ok: true, units: p.units, materia: null, metodo: 'heuristic', usd: 0 }
    },
  }
}

export const MINIMO_DE_TEXTO_ACEPTADO = 80

export async function medirCaso(caso: Caso, lector: Lector, extraer: (buffer: Buffer, mime: string) => Promise<string>): Promise<Medida> {
  const mime = MIME[extname(caso.archivo).toLowerCase()]
  const buffer = readFileSync(caso.archivo)
  const t0 = Date.now()
  let texto = ''
  try {
    texto = (await extraer(buffer, mime)).trim()
  } catch {
    texto = ''
  }
  const sinTexto = texto.length < MINIMO_DE_TEXTO_ACEPTADO
  const ref = caso.referencia

  if (sinTexto) {
    let conArchivoEntero: Medida['conArchivoEntero'] = null
    let usd = 0
    if (lector.deArchivo) {
      const t1 = Date.now()
      const l = await lector.deArchivo(buffer, mime)
      if (l?.ok) {
        usd = l.usd
        conArchivoEntero = { comparacion: compararConReferencia(ref, l.units, l.materia), segundos: (Date.now() - t1) / 1000, usd: l.usd }
      }
    }
    return {
      etiqueta: caso.etiqueta,
      formato: caso.formato,
      caracteres: texto.length,
      segundos: (Date.now() - t0) / 1000,
      comparacion: null,
      error: 'escaneado',
      metodo: null,
      usd,
      conArchivoEntero,
    }
  }

  const lectura = await lector.deTexto(texto, basename(caso.archivo))
  const comparacion = compararConReferencia(ref, lectura.units, lectura.materia)
  const error = clasificarError({
    sinTexto: false,
    noEsPrograma: ref.noEsPrograma,
    metodo: lectura.metodo,
    comparacion,
    temasLeidos: lectura.units.flatMap((u) => u.topics.map((t) => t.name)),
    filasDeTabla: filasDeTabla(texto),
    agrupacionLibre: ref.agrupacion === 'libre',
  })
  return {
    etiqueta: caso.etiqueta,
    formato: caso.formato,
    caracteres: texto.length,
    segundos: (Date.now() - t0) / 1000,
    comparacion,
    error,
    metodo: lectura.metodo,
    usd: lectura.usd,
  }
}

// ─── Informe ─────────────────────────────────────────────────────────────────

const f1 = (n: number) => n.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const usd = (n: number) => `USD ${n.toFixed(4)}`

export function percentil(valores: number[], p: number): number {
  if (valores.length === 0) return 0
  const orden = [...valores].sort((a, b) => a - b)
  return orden[Math.min(orden.length - 1, Math.ceil((p / 100) * orden.length) - 1)]
}

export function resumen(medidas: readonly Medida[]) {
  const conLectura = medidas.filter((m) => m.comparacion && m.error !== 'no_es_programa')
  const unidades = conLectura.reduce((s, m) => s + m.comparacion!.unidadesEncontradas, 0)
  const unidadesRef = conLectura.reduce((s, m) => s + m.comparacion!.unidadesReferencia, 0)
  const temas = conLectura.reduce((s, m) => s + m.comparacion!.temasEncontrados, 0)
  const temasRef = conLectura.reduce((s, m) => s + m.comparacion!.temasReferencia, 0)
  const leidosTotal = conLectura.reduce((s, m) => s + m.comparacion!.temasLeidos, 0)
  const deMas = conLectura.reduce((s, m) => s + m.comparacion!.temasDeMas, 0)
  const materias = conLectura.filter((m) => m.comparacion!.materiaOk != null)
  return {
    programas: medidas.length,
    leidos: conLectura.length,
    pctUnidades: pct(unidades, unidadesRef),
    pctTemas: pct(temas, temasRef),
    precision: pct(leidosTotal - deMas, leidosTotal),
    materiasOk: materias.filter((m) => m.comparacion!.materiaOk).length,
    materiasTotal: materias.length,
    p50: percentil(medidas.map((m) => m.segundos), 50),
    p90: percentil(medidas.map((m) => m.segundos), 90),
    usd: medidas.reduce((s, m) => s + m.usd, 0),
    porError: Object.fromEntries(TIPOS_DE_ERROR.map((t) => [t, medidas.filter((m) => m.error === t).length])) as Record<TipoDeError, number>,
  }
}

export function armarInforme(medidas: readonly Medida[], cabecera: { modelo: string; fuente: string }): string {
  const r = resumen(medidas)
  const filas = medidas.map((m) => {
    const c = m.comparacion
    const materia = c?.materiaOk == null ? '—' : c.materiaOk ? 'sí' : 'no'
    return c
      ? `| ${m.etiqueta} | ${m.formato} | ${f1(c.pctUnidades)} % (${c.unidadesEncontradas}/${c.unidadesReferencia}, leídas ${c.unidadesLeidas}) | ${f1(c.pctTemas)} % (${c.temasEncontrados}/${c.temasReferencia}, leídos ${c.temasLeidos}) | ${f1(c.pctPrecision)} % (${c.temasDeMas} de más) | ${materia} | ${f1(m.segundos)} s | ${m.error} |`
      : `| ${m.etiqueta} | ${m.formato} | — | — | — | — | ${f1(m.segundos)} s | ${m.error} |`
  })
  const escaneados = medidas.filter((m) => m.conArchivoEntero)
  const lineasEscaneados = escaneados.map((m) => {
    const c = m.conArchivoEntero!.comparacion
    return `| ${m.etiqueta} | ${m.formato} | ${f1(c.pctUnidades)} % (${c.unidadesEncontradas}/${c.unidadesReferencia}) | ${f1(c.pctTemas)} % (${c.temasEncontrados}/${c.temasReferencia}) | ${c.materiaOk == null ? '—' : c.materiaOk ? 'sí' : 'no'} | ${f1(m.conArchivoEntero!.segundos)} s |`
  })
  return [
    `# Lectura de programas (BK1)`,
    ``,
    `Fuente: ${cabecera.fuente}. Lectura: \`${cabecera.modelo}\`. Solo números y tipos de error: ningún nombre de archivo ni texto de los documentos reales.`,
    ``,
    `| Medida | Resultado | Meta |`,
    `|---|---|---|`,
    `| Programas medidos | ${r.programas} (${r.leidos} con lectura comparable) | — |`,
    `| Unidades encontradas | ${f1(r.pctUnidades)} % | ≥ ${META_UNIDADES} % |`,
    `| Temas encontrados | ${f1(r.pctTemas)} % | ≥ ${META_TEMAS} % |`,
    `| Precisión (lo leído que es de verdad un tema) | ${f1(r.precision)} % | ≥ ${META_PRECISION} % |`,
    `| Nombre de la materia | ${r.materiasOk} de ${r.materiasTotal} | — |`,
    `| Tiempo por programa | p50 ${f1(r.p50)} s · p90 ${f1(r.p90)} s | — |`,
    `| Gasto | ${usd(r.usd)} | ≤ USD 1 |`,
    ``,
    `## Por programa`,
    ``,
    `| Programa | Formato | Unidades | Temas | Precisión | Materia | Tiempo | Error |`,
    `|---|---|---|---|---|---|---|---|`,
    ...filas,
    ``,
    `## Tipos de error`,
    ``,
    `| Tipo | Programas |`,
    `|---|---|`,
    ...TIPOS_DE_ERROR.filter((t) => r.porError[t] > 0).map((t) => `| ${t} | ${r.porError[t]} |`),
    ...(escaneados.length
      ? [
          ``,
          `## Sin texto: qué leería el modelo con el archivo entero`,
          ``,
          `La app hoy rechaza estos archivos (422). Esto mide lo que se leería si el archivo entero fuera al modelo.`,
          ``,
          `| Programa | Formato | Unidades | Temas | Materia | Tiempo |`,
          `|---|---|---|---|---|---|`,
          ...lineasEscaneados,
        ]
      : []),
  ].join('\n')
}

// ─── Corrida ─────────────────────────────────────────────────────────────────

const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3)

async function main() {
  const real = process.argv.includes('--real')
  const modelo = arg('modelo') ?? 'anthropic/claude-haiku-5-5'
  const maxUsd = Number(arg('max-usd') ?? 1)
  const dir = resolve(arg('dir') ?? (real ? '.' : 'qa-fixtures/programas-terciario'))
  const solo = arg('solo')?.split(',')

  let casos: Caso[]
  if (existsSync(join(dir, '_referencia'))) {
    const r = casosReales(dir, solo)
    if (r.sinReferencia.length) console.log(`Sin referencia (se omiten): ${r.sinReferencia.join(', ')}`)
    casos = r.casos
  } else {
    casos = await casosFicticios(dir)
  }
  if (casos.length === 0) throw new Error('No hay programas para medir en esa carpeta.')

  const { extraerTextoDePrograma } = await import('../../lib/lectura-programa-server')
  // Igual que la ruta: el texto que cuenta es el que queda sin las marcas de página.
  const { quitarMarcasDePagina } = await import('../../lib/lectura-programa')
  const extraer = async (b: Buffer, m: string) => quitarMarcasDePagina((await extraerTextoDePrograma(b, m)).texto)

  let lector: Lector = lectorHeuristico()
  let nombreDelLector = 'respaldo heurístico de la app (sin IA)'
  if (real) {
    // El modelo se fija en el proceso ANTES de importar modelos-ia; el defecto del código no se toca.
    process.env.MAESTRIA_MODELO_LEER_PROGRAMA = modelo
    process.env.MAESTRIA_MODELO_RESPALDO = 'ninguno'
    if (!modelo.startsWith('anthropic/')) throw new Error(`${modelo} no es un modelo de Anthropic: la medición real no corre.`)
    const { cargarClavesDeIA } = await import('./lib/entorno')
    cargarClavesDeIA()
    if (!process.env.ANTHROPIC_API_KEY && !process.env.AI_GATEWAY_API_KEY) {
      throw new Error('Falta ANTHROPIC_API_KEY o AI_GATEWAY_API_KEY (entorno o .env.staging.local del directorio actual).')
    }
    const { modeloPara } = await import('../../lib/modelos-ia')
    const { estimateCostUsd } = await import('../../lib/ai-usage')
    const { leerProgramaConModelo, leerProgramaDeArchivoConModelo } = await import('../../lib/leer-programa-ia')
    const elegido = modeloPara('leer_programa', {}, process.env)
    const costo = (u: { inputTokens?: number; outputTokens?: number } | undefined) => estimateCostUsd(elegido.id, u?.inputTokens ?? 0, u?.outputTokens ?? 0)
    const { Budget } = await import('./lib/budget')
    const tope = new Budget(maxUsd)
    const comoLectura = (r: Awaited<ReturnType<typeof leerProgramaConModelo>>, etiqueta: string): LecturaDelModelo => {
      if (!r.ok) {
        tope.add(0, etiqueta)
        return { ok: false, units: [], materia: null, metodo: 'heuristic', usd: 0 }
      }
      const gasto = costo(r.usage as never)
      tope.add(gasto, etiqueta)
      return { ok: true, units: r.parsed.units, materia: r.parsed.materia ?? null, metodo: 'ai', usd: gasto }
    }
    lector = {
      async deTexto(texto) {
        const r = await leerProgramaConModelo({ texto, modelo: elegido.modelo })
        if (r.ok) return comoLectura(r, 'lectura')
        // Igual que la ruta: si el modelo falla, la app cae al respaldo heurístico.
        const { parseHeuristic } = await import('../../lib/leer-programa-ia')
        return { ok: true, units: parseHeuristic(texto).units, materia: null, metodo: 'heuristic', usd: 0 }
      },
      async deArchivo(buffer, mimeType) {
        const r = await leerProgramaDeArchivoConModelo({ buffer, mimeType, modelo: elegido.modelo })
        return comoLectura(r, 'archivo entero')
      },
    }
    nombreDelLector = elegido.id
    console.log(`REAL: ${casos.length} programas con ${elegido.id}, techo USD ${maxUsd}.`)
  } else {
    console.log('SIN IA: lector = respaldo heurístico de la app. Para medir de verdad: --real --dir=<carpeta> --max-usd=1')
  }

  const medidas: Medida[] = []
  for (const caso of casos) {
    const m = await medirCaso(caso, lector, extraer)
    medidas.push(m)
    console.log(`${m.etiqueta}: ${m.comparacion ? `unidades ${f1(m.comparacion.pctUnidades)} % · temas ${f1(m.comparacion.pctTemas)} %` : 'sin texto'} · ${f1(m.segundos)} s · ${m.error}`)
  }

  const informe = armarInforme(medidas, { modelo: nombreDelLector, fuente: real ? 'programas reales (carpeta local, fuera del repositorio)' : 'programas ficticios de qa-fixtures/programas-terciario' })
  const salida = arg('salida')
  if (salida) {
    mkdirSync(dirname(resolve(salida)), { recursive: true })
    writeFileSync(resolve(salida), informe, 'utf8')
    console.log(`\nEscrito en ${resolve(salida)}`)
  } else {
    console.log(`\n${informe}`)
  }
}

// Sólo corre como script: los tests importan lo de arriba sin disparar nada.
if (/medir-lectura-programas\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${e instanceof Error ? e.message : e}`)
    process.exit(1)
  })
}
