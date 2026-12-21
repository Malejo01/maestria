/**
 * Tanda AS · AS0 — Medición del verificador de claves.
 *
 * Dos fases, con los modelos fijados dentro del proceso (generación = Haiku 5.5 con esfuerzo `bajo`, como
 * producción, sin respaldo; juez = Opus por `evaluar_calidad`):
 *
 *   --fase=set        Genera ~100 preguntas reales SIN verificador (80 de matemática difícil de secundario en
 *                     8 pedidos de 10 + 20 de Historia y Biología en 2 pedidos) y las etiqueta con el juez:
 *                     clave_correcta, mas_de_una_correcta, explicacion_contradice, respuesta_del_juez, nota.
 *                     Guarda docs/calidad/claves-set-2026-12-07.json (la línea de base).
 *   --fase=variantes  Para cada variante (`--variantes=haiku,sonnet,haiku-medio`) corre la generación COMPLETA
 *                     con el verificador (con `enVivo`) sobre los mismos pedidos del set (`--pedidos=N`),
 *                     juzga cada pregunta que llega y mide: % de claves mal que llegan, rehechas, descartadas,
 *                     sin verificar, primera pregunta y total (p50/p90) y costo por cuestionario de 10.
 *                     Escribe el markdown de `--salida=` (docs/calidad/claves-2026-12-07.md).
 *
 *   npx tsx scripts/qa/medir-claves.ts --fase=set                                   (en seco, IA simulada)
 *   npx tsx scripts/qa/medir-claves.ts --fase=set --real --env=staging --max-usd=3
 *   npx tsx scripts/qa/medir-claves.ts --fase=variantes --real --env=staging --max-usd=4 --pedidos=10
 *
 * Opciones: --variantes= · --pedidos=N · --salida= · --set=<json> · --esfuerzo-juez=bajo|medio · --timeout-ms=<plazo de la llamada a ciegas; por defecto PLAZO_DE_VERIFICACION_MS>
 *
 * Tanda AX · `--set-de=otras`: los 10 pedidos de PEDIDOS_OTRAS (Lengua, Historia, Biología, Física e Inglés, uno de
 * secundario y uno del ingreso por materia), con la etiqueta ampliada del juez (contenido_falso, fuera_del_temario,
 * nivel_inadecuado) y la salida de `variantes` por materia y por tipo de error. Guarda por defecto en
 * docs/calidad/otras-materias-set-2026-12-07.json y escribe docs/calidad/otras-materias-2026-12-07.md.
 *   npx tsx scripts/qa/medir-claves.ts --fase=set --set-de=otras --real --env=staging --max-usd=3
 *   npx tsx scripts/qa/medir-claves.ts --fase=variantes --set-de=otras --variantes=sonnet --real --env=staging --max-usd=4
 *
 * Tanda BE · BE3: `--set-de=otras2` usa PEDIDOS_OTRAS_2 (temas nuevos, misma estructura), guarda por defecto en
 * docs/calidad/otras-materias-set-2026-12-08.json y escribe docs/calidad/otras-materias-2026-12-08.md.
 * `--sin-base` en la fase variantes no exige el set sin verificador (se salta la fase `set`, que costó US$0,76 en AX3c).
 *   npx tsx scripts/qa/medir-claves.ts --fase=variantes --set-de=otras2 --variantes=sonnet --sin-base --real --env=staging --max-usd=1.8
 *
 * Guardia: corta ANTES de la primera llamada si la generación, el verificador, el respaldo o el juez no son de
 * Anthropic (el loop tiene Gemini en USD 0). `--max-usd` corta al pasarse (cuenta con `estimateCostUsd`, que no
 * ve el pensamiento: dejá margen). Sin `--real` no llama a nadie ni toca la base.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

// ─── Lo que se importa en los tests (sin efectos) ────────────────────────────

export const HAIKU = 'anthropic/claude-haiku-5-5'
export const SONNET = 'anthropic/claude-sonnet-5-5'
export const OPUS = 'anthropic/claude-opus-5'

export interface Variante {
  etiqueta: string
  /** `MAESTRIA_MODELO_VERIFICAR_PREGUNTA`. */
  verificador: string
  /** `MAESTRIA_ESFUERZO_GENERAR_CUESTIONARIO`. */
  esfuerzoGenerar: 'ninguno' | 'bajo' | 'medio'
}

export const VARIANTES: Record<string, Variante> = {
  haiku: { etiqueta: 'Haiku', verificador: HAIKU, esfuerzoGenerar: 'bajo' },
  sonnet: { etiqueta: 'Sonnet', verificador: SONNET, esfuerzoGenerar: 'bajo' },
  'haiku-medio': { etiqueta: 'Haiku + esfuerzo medio al generar', verificador: HAIKU, esfuerzoGenerar: 'medio' },
}

type Env = Record<string, string | undefined>

/** Lo que corre en producción, más la variante: se fija en el proceso, pase lo que pase en el entorno. */
export function fijarModelosDeProduccion(env: Env = process.env, variante: Variante = VARIANTES.haiku): void {
  env.MAESTRIA_MODELO_GENERAR_CUESTIONARIO = HAIKU
  env.MAESTRIA_ESFUERZO_GENERAR_CUESTIONARIO = variante.esfuerzoGenerar
  env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA = variante.verificador
  env.MAESTRIA_ESFUERZO_VERIFICAR_PREGUNTA = 'ninguno'
  env.MAESTRIA_MODELO_EVALUAR_CALIDAD = OPUS
  env.MAESTRIA_MODELO_RESPALDO = 'ninguno'
}

/**
 * La guardia: la medición real sólo vale con modelos de Anthropic. Lanza, con el nombre del que no lo es,
 * antes de la primera llamada. El juez sin variable es Opus (siempre Claude); un respaldo sin variable es Haiku.
 */
export function exigirModelosAnthropic(env: Env = process.env, { verificador = true }: { verificador?: boolean } = {}): void {
  const revisar = (nombre: string, valor: string | undefined, permitirVacio: boolean, permitirNinguno = false) => {
    const v = valor?.trim()
    if (!v) {
      if (permitirVacio) return
      throw new Error(`${nombre} no está fijada: sin ella el modelo sería el de Google. La medición real no corre.`)
    }
    if (permitirNinguno && ['ninguno', 'ninguna', 'off', 'no'].includes(v.toLowerCase())) return
    if (!v.startsWith('anthropic/')) throw new Error(`${nombre}=«${v}» no es un modelo de Anthropic: la medición real no corre.`)
  }
  revisar('MAESTRIA_MODELO_GENERAR_CUESTIONARIO (generación)', env.MAESTRIA_MODELO_GENERAR_CUESTIONARIO, false)
  if (verificador) revisar('MAESTRIA_MODELO_VERIFICAR_PREGUNTA (verificador)', env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA, false)
  revisar('MAESTRIA_MODELO_EVALUAR_CALIDAD (juez)', env.MAESTRIA_MODELO_EVALUAR_CALIDAD, true)
  revisar('MAESTRIA_MODELO_RESPALDO (respaldo)', env.MAESTRIA_MODELO_RESPALDO, true, true)
}

export function percentil(valores: number[], p: number): number {
  if (valores.length === 0) return 0
  const orden = [...valores].sort((a, b) => a - b)
  return orden[Math.min(orden.length - 1, Math.max(0, Math.ceil((p / 100) * orden.length) - 1))]
}

export interface Pedido {
  id: string
  materia: string
  nivel: string
  grado: string
  temas: string[]
  tipos: ('multiple_choice' | 'true_false' | 'numeric')[]
  /** BH2: el pedido reproduce la práctica de un alumno (verificador con `soloVerificadas`, como `/api/generate-quiz` para quien no es DOCENTE). */
  alumno?: boolean
}

const MAT = { materia: 'Matemática', nivel: 'Secundario', grado: '3', tipos: ['multiple_choice', 'numeric', 'true_false'] as Pedido['tipos'] }

/** 8 pedidos de 10 de matemática difícil + 2 de 10 de control (Historia y Biología). */
export const PEDIDOS: Pedido[] = [
  { id: 'mat-1', ...MAT, temas: ['Operaciones combinadas con números enteros y negativos'] },
  { id: 'mat-2', ...MAT, temas: ['Operaciones combinadas con fracciones'] },
  { id: 'mat-3', ...MAT, temas: ['Notación científica: pasajes y operaciones'] },
  { id: 'mat-4', ...MAT, temas: ['Inecuaciones lineales y su conjunto solución'] },
  { id: 'mat-5', ...MAT, temas: ['Potencias de exponente entero y propiedades'] },
  { id: 'mat-6', ...MAT, temas: ['Raíces cuadradas y cúbicas, y su simplificación'] },
  { id: 'mat-7', ...MAT, temas: ['Números enteros y negativos', 'Potencias y raíces'] },
  { id: 'mat-8', ...MAT, temas: ['Fracciones', 'Inecuaciones lineales', 'Notación científica'] },
  { id: 'his-1', materia: 'Historia', nivel: 'Secundario', grado: '4', temas: ['La Revolución de Mayo', 'Las invasiones inglesas'], tipos: ['multiple_choice', 'true_false'] },
  { id: 'bio-1', materia: 'Biología', nivel: 'Secundario', grado: '3', temas: ['La célula y sus organelas', 'La fotosíntesis'], tipos: ['multiple_choice', 'true_false'] },
]

const TF_MC: Pedido['tipos'] = ['multiple_choice', 'true_false']
const TEXTO_ACONCAGUA =
  'Comprensión lectora del siguiente texto (todas las preguntas deben poder responderse sólo con lo que dice el texto, sin datos de afuera): ' +
  '«El Aconcagua, en la provincia de Mendoza, mide 6.961 metros y es la montaña más alta de América. Cada verano miles de personas intentan escalarlo, ' +
  'pero menos de la mitad llega a la cima, sobre todo por el mal clima y la falta de oxígeno. Los guías recomiendan aclimatarse varios días antes del ascenso ' +
  'y no subir nunca solo.»'

/** AX1: 10 pedidos de 10 en otras materias, 2 por materia: uno de secundario y uno del ingreso (Superior, primer año). */
export const PEDIDOS_OTRAS: Pedido[] = [
  { id: 'len-s', materia: 'Lengua', nivel: 'Secundario', grado: '2', temas: [TEXTO_ACONCAGUA], tipos: TF_MC },
  { id: 'len-i', materia: 'Lengua', nivel: 'Superior', grado: '1', temas: ['Clases de palabras y funciones sintácticas: sujeto, predicado y complementos', 'Reglas de tildación: agudas, graves, esdrújulas y diptongos'], tipos: TF_MC },
  { id: 'his-s', materia: 'Historia', nivel: 'Secundario', grado: '4', temas: ['La Revolución Francesa: causas y etapas', 'La Primera Guerra Mundial: causas, alianzas y Tratado de Versalles'], tipos: TF_MC },
  { id: 'his-i', materia: 'Historia', nivel: 'Superior', grado: '1', temas: ['La organización nacional argentina (1853-1880): Constitución, presidencias históricas y Conquista del Desierto', 'El modelo agroexportador argentino y la inmigración masiva'], tipos: TF_MC },
  { id: 'bio-s', materia: 'Biología', nivel: 'Secundario', grado: '3', temas: ['Sistema circulatorio humano: corazón, vasos y sangre', 'Leyes de Mendel y cuadros de Punnett'], tipos: TF_MC },
  { id: 'bio-i', materia: 'Biología', nivel: 'Superior', grado: '1', temas: ['Biomoléculas: carbohidratos, lípidos, proteínas y ácidos nucleicos', 'Mitosis y meiosis'], tipos: TF_MC },
  { id: 'fis-s', materia: 'Física', nivel: 'Secundario', grado: '4', temas: ['Movimiento rectilíneo uniforme y uniformemente variado', 'Leyes de Newton y fuerza de rozamiento'], tipos: ['multiple_choice', 'numeric', 'true_false'] },
  { id: 'fis-i', materia: 'Física', nivel: 'Superior', grado: '1', temas: ['Vectores: suma, componentes y módulo', 'Trabajo, energía cinética y potencial, y conservación de la energía mecánica'], tipos: ['multiple_choice', 'numeric', 'true_false'] },
  { id: 'ing-s', materia: 'Inglés', nivel: 'Secundario', grado: '3', temas: ['Present perfect vs. past simple', 'First conditional y zero conditional'], tipos: TF_MC },
  { id: 'ing-i', materia: 'Inglés', nivel: 'Superior', grado: '1', temas: ['Passive voice en present simple y past simple', 'Relative clauses: who, which, that, whose'], tipos: TF_MC },
]

const TEXTO_FARO =
  'Comprensión lectora del siguiente texto (todas las preguntas deben poder responderse sólo con lo que dice el texto, sin datos de afuera): ' +
  '«La biblioteca del pueblo de San Telmo del Sur abre de martes a sábado, de 9 a 17. Fue fundada en 1952 por un grupo de vecinos que juntó 400 libros. ' +
  'Hoy tiene más de 6.000 y presta cada ejemplar por 15 días, renovables una vez. Quien no devuelve un libro a tiempo no puede retirar otro hasta entregarlo. ' +
  'Los sábados, además, una voluntaria lee cuentos en voz alta para chicos de 5 a 8 años.»'

/**
 * BE3: la segunda muestra de AX3c, con temas y pedidos DISTINTOS a los de PEDIDOS_OTRAS (mismo esquema: 5 materias × 2
 * pedidos de 10, uno de secundario y uno de Superior primer año). Textos y datos ficticios.
 */
export const PEDIDOS_OTRAS_2: Pedido[] = [
  { id: 'len-s', materia: 'Lengua', nivel: 'Secundario', grado: '1', temas: [TEXTO_FARO], tipos: TF_MC },
  { id: 'len-i', materia: 'Lengua', nivel: 'Superior', grado: '1', temas: ['Tipos de oraciones según la actitud del hablante y modos verbales', 'Uso de la coma, el punto y coma y los dos puntos'], tipos: TF_MC },
  { id: 'his-s', materia: 'Historia', nivel: 'Secundario', grado: '2', temas: ['La Revolución Industrial: cambios técnicos y sociales', 'La Guerra Fría: bloques y conflictos'], tipos: TF_MC },
  { id: 'his-i', materia: 'Historia', nivel: 'Superior', grado: '1', temas: ['Las invasiones inglesas y la Revolución de Mayo', 'El primer peronismo (1946-1955): políticas sociales y económicas'], tipos: TF_MC },
  { id: 'bio-s', materia: 'Biología', nivel: 'Secundario', grado: '2', temas: ['Ecosistemas: cadenas y redes tróficas, y flujo de energía', 'El sistema digestivo humano'], tipos: TF_MC },
  { id: 'bio-i', materia: 'Biología', nivel: 'Superior', grado: '1', temas: ['Estructura y funciones de la célula eucariota', 'Replicación, transcripción y traducción del ADN'], tipos: TF_MC },
  { id: 'fis-s', materia: 'Física', nivel: 'Secundario', grado: '5', temas: ['Calor y temperatura: calorimetría y cambios de estado', 'Electricidad: ley de Ohm y circuitos en serie y en paralelo'], tipos: ['multiple_choice', 'numeric', 'true_false'] },
  { id: 'fis-i', materia: 'Física', nivel: 'Superior', grado: '1', temas: ['Cinemática: tiro oblicuo y movimiento circular', 'Dinámica de la partícula: impulso y cantidad de movimiento'], tipos: ['multiple_choice', 'numeric', 'true_false'] },
  { id: 'ing-s', materia: 'Inglés', nivel: 'Secundario', grado: '2', temas: ['Past continuous vs. past simple', 'Comparatives and superlatives'], tipos: TF_MC },
  { id: 'ing-i', materia: 'Inglés', nivel: 'Superior', grado: '1', temas: ['Second and third conditional', 'Reported speech: statements and questions'], tipos: TF_MC },
]

/**
 * BH2: 5 pedidos de 10 con temas nuevos (ninguno está en los sets anteriores). El último reproduce la práctica del alumno:
 * `verificador.soloVerificadas`, igual que BE1 en app/api/generate-quiz/route.ts.
 */
export const PEDIDOS_BH2: Pedido[] = [
  { id: 'mat-s', materia: 'Matemática', nivel: 'Secundario', grado: '2', temas: ['Sistemas de ecuaciones lineales con dos incógnitas', 'Funciones lineales: pendiente y ordenada al origen'], tipos: ['multiple_choice', 'numeric', 'true_false'] },
  { id: 'len-s', materia: 'Lengua', nivel: 'Secundario', grado: '3', temas: ['El narrador y el punto de vista en el cuento', 'Figuras retóricas: metáfora, comparación e hipérbole'], tipos: TF_MC },
  { id: 'his-s', materia: 'Historia', nivel: 'Secundario', grado: '5', temas: ['La Revolución Rusa de 1917', 'La última dictadura militar argentina y el regreso de la democracia'], tipos: TF_MC },
  { id: 'bio-i', materia: 'Biología', nivel: 'Superior', grado: '1', temas: ['Sistema nervioso y endocrino: neuronas, sinapsis y hormonas', 'Evolución y selección natural'], tipos: TF_MC },
  { id: 'alu-g', materia: 'Geografía', nivel: 'Secundario', grado: '2', temas: ['Los climas de la Argentina y sus regiones', 'Población: natalidad, mortalidad y migraciones'], tipos: TF_MC, alumno: true },
]

/**
 * BN2: 5 pedidos de 10 con temas nuevos (ninguno está en PEDIDOS, PEDIDOS_OTRAS, PEDIDOS_OTRAS_2 ni PEDIDOS_BH2). El último
 * reproduce la práctica del alumno (`soloVerificadas`). Mismo reparto de materias que BH2 para poder comparar.
 */
export const PEDIDOS_BN2: Pedido[] = [
  { id: 'mat-s', materia: 'Matemática', nivel: 'Secundario', grado: '4', temas: ['Función cuadrática: vértice, raíces y concavidad', 'Teorema de Pitágoras y razones trigonométricas en el triángulo rectángulo'], tipos: ['multiple_choice', 'numeric', 'true_false'] },
  { id: 'len-s', materia: 'Lengua', nivel: 'Secundario', grado: '4', temas: ['El texto argumentativo: tesis, argumentos y contraargumentos', 'Los conectores y la cohesión textual'], tipos: TF_MC },
  { id: 'his-s', materia: 'Historia', nivel: 'Secundario', grado: '3', temas: ['La conquista y colonización de América', 'La crisis de 1930 y la Década Infame'], tipos: TF_MC },
  { id: 'qui-i', materia: 'Química', nivel: 'Superior', grado: '1', temas: ['Tabla periódica y propiedades periódicas', 'Enlaces químicos: iónico, covalente y metálico'], tipos: TF_MC },
  { id: 'alu-c', materia: 'Ciencias Naturales', nivel: 'Primario', grado: '6', temas: ['El sistema solar y los movimientos de la Tierra', 'Los estados de la materia y sus cambios'], tipos: TF_MC, alumno: true },
]

// ─── Tuteo (BF5) ─────────────────────────────────────────────────────────────

/**
 * Tuteo (BF5, afinado en CB0). Cuenta dos cosas, y nada más:
 * 1. el imperativo de tú al PRINCIPIO de la oración o del enunciado (observa, elige, indica, calcula, lee, completa,
 *    responde, selecciona…), sin tilde final (el voseo lleva tilde: «observá»);
 * 2. los pronombres/verbos de segunda persona «tú», «tienes», «puedes» y similares.
 * No cuenta «Lucía observa…» (tercera persona) ni «una vuelta completa» (adjetivo): una forma verbal en medio de la
 * oración no es una consigna.
 */
const IMPERATIVOS_TU = 'observa|elige|indica|calcula|lee|completa|responde|selecciona|escribe|determina|resuelve|identifica|relaciona|analiza|piensa|recuerda'
const SEGUNDA_PERSONA = 'tú|tienes|puedes|quieres|sabes|debes|necesitas|crees|piensas|recuerdas|prefieres'
export const REGEX_TUTEO = new RegExp(
  `(?:(?:^|[.!?:;]\\s+)[\\s¿¡"«“(\\-—]*(?:${IMPERATIVOS_TU})(?![\\p{L}]))|(?<![\\p{L}])(?:${SEGUNDA_PERSONA})(?![\\p{L}])`,
  'iu',
)

/** ¿La consigna está en tuteo? Heurística determinista, sólo para castellano (en Inglés la consigna y el contenido se mezclan). */
export const consignaEnTuteo = (enunciado: string): boolean => REGEX_TUTEO.test(enunciado)

// ─── El juez ─────────────────────────────────────────────────────────────────

export interface Etiqueta {
  id: string
  respuesta_del_juez: string
  clave_correcta: boolean
  mas_de_una_correcta: boolean
  explicacion_contradice: boolean
  nota: string
}

/** La etiqueta del set de otras materias: suma tres defectos de contenido. En el set de AS0 esos campos no existen. */
export interface EtiquetaAmpliada extends Etiqueta {
  contenido_falso?: boolean
  fuera_del_temario?: boolean
  nivel_inadecuado?: boolean
}

type Preg = Record<string, unknown> & { type: string; question: string; explanation?: string; options?: string[]; correctAnswer?: unknown; tolerance?: unknown }

const LETRAS = 'ABCDEFGHIJ'

export const SISTEMA_DEL_JUEZ =
  'Sos un revisor experto que controla las CLAVES de un cuestionario escolar. Para cada pregunta: PRIMERO resolvela vos, de cero y con todas las cuentas, ' +
  'sin mirar la clave ni la explicación (escribí tu resultado en "respuesta_del_juez"); DESPUÉS compará con la clave. ' +
  'clave_correcta = true sólo si la respuesta marcada es correcta. mas_de_una_correcta = true si otra opción también sería correcta o si el enunciado admite otra lectura razonable con otra respuesta. ' +
  'explicacion_contradice = true si la explicación llega a otro resultado que la clave o tiene un error que la contradice. En "nota", una línea (vacía si todo está bien).'

/** El juez del set de otras materias: el de AS0 más tres defectos de contenido (el de AS0 no cambia). */
export const SISTEMA_DEL_JUEZ_OTRAS =
  SISTEMA_DEL_JUEZ +
  ' Además: contenido_falso = true si el enunciado, alguna opción o la explicación afirman un dato, fecha, definición, regla gramatical o hecho que es falso o inexacto (aunque la clave sea la opción más razonable). ' +
  'fuera_del_temario = true si la pregunta no corresponde a la materia, a los temas pedidos o (en comprensión lectora) no se puede responder con el texto dado. ' +
  'nivel_inadecuado = true si el vocabulario o la dificultad no corresponden al nivel y grado indicados (demasiado fácil, demasiado difícil o con un registro que no es de escuela). ' +
  'En las preguntas de Inglés la consigna y la explicación van en castellano y el contenido en inglés: no lo marques como defecto. Todos los booleanos son independientes. En "nota", una línea que nombre el defecto.'

export function itemParaElJuez(id: string, q: Preg): Record<string, unknown> {
  const base = { id, tipo: q.type, enunciado: q.question, explicacion: q.explanation ?? '' }
  if (q.type === 'multiple_choice') {
    const ops = Array.isArray(q.options) ? q.options : []
    const i = typeof q.correctAnswer === 'number' ? q.correctAnswer : -1
    return { ...base, opciones: ops.map((o, k) => `${LETRAS[k]}) ${o}`), clave: i >= 0 ? `${LETRAS[i]}) ${ops[i]}` : '?' }
  }
  if (q.type === 'true_false') return { ...base, clave: q.correctAnswer === true ? 'Verdadero' : 'Falso' }
  return { ...base, clave: String(q.correctAnswer), ...(Number(q.tolerance) > 0 ? { tolerancia: q.tolerance } : {}) }
}

/** «Mal»: la clave no es correcta. */
export const claveMal = (e: Etiqueta) => !e.clave_correcta
/** Cualquier defecto que una profe no querría: clave mal, otra opción también correcta o explicación que contradice. */
export const conDefecto = (e: Etiqueta) => !e.clave_correcta || e.mas_de_una_correcta || e.explicacion_contradice

/** Los defectos de contenido del set de otras materias (los tres campos ausentes cuentan como false). */
export const TIPOS_DE_ERROR: { campo: keyof EtiquetaAmpliada; titulo: string }[] = [
  { campo: 'clave_correcta', titulo: 'Clave mal' },
  { campo: 'mas_de_una_correcta', titulo: 'Más de una correcta' },
  { campo: 'explicacion_contradice', titulo: 'Explicación contradice' },
  { campo: 'contenido_falso', titulo: 'Contenido falso' },
  { campo: 'fuera_del_temario', titulo: 'Fuera del temario' },
  { campo: 'nivel_inadecuado', titulo: 'Nivel inadecuado' },
]

/** Cuenta cada tipo de error en una etiqueta: `clave_correcta` es al revés (false = error). */
export const tiposDeErrorDe = (e: EtiquetaAmpliada): string[] =>
  TIPOS_DE_ERROR.filter((t) => (t.campo === 'clave_correcta' ? e.clave_correcta === false : e[t.campo] === true)).map((t) => t.titulo)

/** Un error = cualquiera de los seis defectos en true. */
export const hayError = (e: EtiquetaAmpliada) => tiposDeErrorDe(e).length > 0

/**
 * Tabla markdown por materia y por tipo de error: preguntas juzgadas, las que tienen algún error (n y %) y la cuenta de
 * cada tipo (una pregunta puede sumar en varios). Las materias salen en el orden en que aparecen.
 */
export function tablaPorMateria(filas: { materia: string; etiqueta: EtiquetaAmpliada }[]): string {
  const materias = [...new Set(filas.map((f) => f.materia))]
  const cuenta = (fs: typeof filas) => ({
    n: fs.length,
    error: fs.filter((f) => hayError(f.etiqueta)).length,
    porTipo: TIPOS_DE_ERROR.map((t) => fs.filter((f) => tiposDeErrorDe(f.etiqueta).includes(t.titulo)).length),
  })
  const fila = (nombre: string, fs: typeof filas) => {
    const c = cuenta(fs)
    return `| ${nombre} | ${c.n} | ${c.error} (${pct(c.error, c.n)}) | ${c.porTipo.map((x) => `${x} (${pct(x, c.n)})`).join(' | ')} |`
  }
  return [
    `| Materia | Juzgadas | Con algún error | ${TIPOS_DE_ERROR.map((t) => t.titulo).join(' | ')} |`,
    `|---|---|---|${TIPOS_DE_ERROR.map(() => '---').join('|')}|`,
    ...materias.map((m) => fila(m, filas.filter((f) => f.materia === m))),
    fila('Total', filas),
  ].join('\n')
}

// ─── Costos y cuentas ────────────────────────────────────────────────────────

const usd = (v: number) => `US$${v.toFixed(4).replace('.', ',')}`
const seg = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`
const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1).replace('.', ',')} %` : 's/d')

interface Tokens {
  entrada: number
  salida: number
}

// ─── IA simulada (para el dry-run: sin red, sin claves, sin base) ────────────

/** Preguntas de suma con una clave mal una de cada siete: sirve para ver que el script junta todo. */
export async function iaSimulada() {
  const { MockLanguageModelV3 } = await import('ai/test')
  let serie = 0
  const letras = (n: number) => [...String(n)].map((d) => 'abcdefghij'[Number(d)]).join('')
  const modelo = new MockLanguageModelV3({
    modelId: 'simulado',
    doGenerate: async (opciones) => {
      const texto = JSON.stringify(opciones.prompt)
      const n = Number(texto.match(/Genera (\d+) preguntas/)?.[1] ?? 3)
      const tipos = (texto.match(/EXACTAMENTE uno de estos valores: ([a-z_, ]+)\)/)?.[1] ?? 'multiple_choice').split(', ')
      await new Promise((r) => setTimeout(r, 40 + 25 * n))
      const questions = Array.from({ length: n }, (_, i) => {
        serie++
        const a = serie + 10
        const b = serie * 3 + 7
        const suma = a + b
        const mala = serie % 7 === 3
        const type = tipos[i % tipos.length]
        const base = { id: `q${i + 1}`, topic: 't1', topicName: 'Tema', explanation: `Se suma ${a} y ${b}: da ${suma}.` }
        if (type === 'true_false') return { ...base, type, question: `La suma ${a} + ${b} es ${suma} (caso ${letras(serie)}).`, correctAnswer: !mala }
        if (type === 'numeric') return { ...base, type, question: `Calculá ${a} + ${b} (caso ${letras(serie)}).`, correctAnswer: mala ? suma + 1 : suma }
        return { ...base, type: 'multiple_choice', question: `Calculá ${a} + ${b} (caso ${letras(serie)}).`, options: [`${suma}`, `${suma + 1}`, `${suma - 1}`, `${suma + 2}`], correctAnswer: mala ? 1 : 0 }
      })
      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ questions }) }],
        finishReason: { unified: 'stop' as const, raw: 'stop' },
        usage: { inputTokens: { total: 3000, noCache: 3000, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 90 * n, text: 90 * n, reasoning: 0 } },
        warnings: [],
      }
    },
  })
  /** El mismo cálculo que hace cualquiera de los tres papeles (verificador y juez simulados). */
  const resolver = (q: Preg): string => {
    const m = q.question.match(/(\d+) \+ (\d+)/)
    const suma = m ? Number(m[1]) + Number(m[2]) : NaN
    if (q.type === 'true_false') return String(Number(q.question.match(/es (\d+)/)?.[1]) === suma ? 'verdadero' : 'falso')
    if (q.type === 'numeric') return String(suma)
    const i = (q.options ?? []).findIndex((o) => Number(o) === suma)
    return i >= 0 ? LETRAS[i] : 'ninguna'
  }
  const llamar = async ({ tarea, prompt }: { tarea: string; prompt: string }) => {
    await new Promise((r) => setTimeout(r, 30))
    const usage = { inputTokens: 500, outputTokens: 60 }
    const m = prompt.match(/(\d+) \+ (\d+)/)
    const suma = m ? Number(m[1]) + Number(m[2]) : NaN
    const opciones = [...prompt.matchAll(/^([A-J])\) (-?\d+)$/gm)].map((x) => ({ letra: x[1], valor: Number(x[2]) }))
    if (tarea === 'resolver') {
      const tf = prompt.includes('«verdadero» o «falso»')
      const num = prompt.includes('sólo con el número')
      const respuesta = tf ? (Number(prompt.match(/es (\d+)/)?.[1]) === suma ? 'verdadero' : 'falso') : num ? String(suma) : (opciones.find((o) => o.valor === suma)?.letra ?? 'ninguna')
      return { objeto: { respuesta, justificacion: 'simulado' }, usage }
    }
    return { objeto: { sostiene: true, motivo: 'simulado' }, usage }
  }
  const juzgar = async (items: Record<string, unknown>[]): Promise<{ etiquetas: EtiquetaAmpliada[]; costoUsd: number }> => {
    const etiquetas = items.map((it) => {
      const q = { type: String(it.tipo), question: String(it.enunciado), options: ((it.opciones as string[] | undefined) ?? []).map((o) => o.replace(/^[A-J]\) /, '')) } as Preg
      const mio = resolver(q)
      const clave = String(it.clave)
      const ok = it.tipo === 'multiple_choice' ? clave.startsWith(`${mio})`) : it.tipo === 'true_false' ? clave.toLowerCase() === mio : Number(clave) === Number(mio)
      return { id: String(it.id), respuesta_del_juez: mio, clave_correcta: ok, mas_de_una_correcta: false, explicacion_contradice: false, contenido_falso: false, fuera_del_temario: false, nivel_inadecuado: false, nota: ok ? '' : 'simulado' }
    })
    return { etiquetas, costoUsd: 0.0001 * items.length }
  }
  return { modelo, llamar, juzgar }
}

// ─── Lo que corre sólo como script ───────────────────────────────────────────

const arg = (nombre: string) => process.argv.find((a) => a.startsWith(`--${nombre}=`))?.slice(nombre.length + 3)

interface Contexto {
  real: boolean
  maxUsd: number
  esfuerzoJuez: 'bajo' | 'medio'
  timeoutMs: number
  /** `--set-de=otras` u `otras2`: pedidos, juez y salida del set de otras materias. */
  otras: boolean
  /** `--set-de=otras2` (BE3): los pedidos nuevos de PEDIDOS_OTRAS_2. */
  otras2: boolean
  /** `--set-de=bh2`: PEDIDOS_BH2 (con juez ampliado y salida de `otras`). */
  bh2: boolean
  /** `--set-de=bn2`: PEDIDOS_BN2 (misma salida que bh2). */
  bn2?: boolean
  /** `--sin-base`: no exige el set sin verificador (se omite la línea de base; ahorra su costo). */
  sinBase: boolean
  gastado: number
  cortar: AbortController
  ia: Awaited<ReturnType<typeof iaSimulada>> | null
}

async function main() {
  const real = process.argv.includes('--real')
  const fase = arg('fase')
  if (fase !== 'set' && fase !== 'variantes') throw new Error('Falta --fase=set o --fase=variantes.')
  const maxUsd = Number(arg('max-usd')) || (fase === 'set' ? 3 : 4)
  const esfuerzoJuez = arg('esfuerzo-juez') === 'bajo' ? 'bajo' : 'medio'
  const claves = (arg('variantes') ?? 'haiku,sonnet,haiku-medio').split(',').map((v) => v.trim()).filter(Boolean)
  for (const v of claves) if (!VARIANTES[v]) throw new Error(`Variante desconocida «${v}». Válidas: ${Object.keys(VARIANTES).join(', ')}.`)
  const setDe = arg('set-de') ?? 'matematica'
  if (setDe !== 'otras' && setDe !== 'otras2' && setDe !== 'bh2' && setDe !== 'bn2' && setDe !== 'matematica') throw new Error(`--set-de=${setDe} no existe. Válidos: otras, otras2, bh2, bn2, matematica.`)
  const otras2 = setDe === 'otras2'
  const bn2 = setDe === 'bn2'
  const bh2 = setDe === 'bh2' || bn2
  const otras = setDe === 'otras' || otras2 || bh2
  const sinBase = process.argv.includes('--sin-base')
  const archivoSet = resolve(arg('set') ?? (bn2 ? 'docs/calidad/final-bn2-set-2026-12-10.json' : bh2 ? 'docs/calidad/final-bh2-set-2026-12-09.json' : otras2 ? 'docs/calidad/otras-materias-set-2026-12-08.json' : otras ? 'docs/calidad/otras-materias-set-2026-12-07.json' : 'docs/calidad/claves-set-2026-12-07.json'))

  if (real) {
    if (!process.argv.includes('--env=staging')) throw new Error('Lo real sólo corre contra staging: agregá --env=staging.')
    // Primero se fijan los modelos y se mira la guardia: nada se llama ni se toca antes.
    fijarModelosDeProduccion(process.env, VARIANTES[claves[0]] ?? VARIANTES.haiku)
    process.env.MAESTRIA_ESFUERZO_EVALUAR_CALIDAD = esfuerzoJuez === 'bajo' ? 'bajo' : 'medio'
    exigirModelosAnthropic(process.env, { verificador: fase === 'variantes' })
    const { resolveDbTarget } = await import('../lib/db-target')
    const destino = await resolveDbTarget({ action: 'medición de claves (sólo lectura del programa)', destructive: true })
    if (destino.environment !== 'staging') throw new Error(`La base es ${destino.environment}, no staging: no se mide.`)
    const { cargarClavesDeIA } = await import('./lib/entorno')
    cargarClavesDeIA()
    if (!process.env.ANTHROPIC_API_KEY && !process.env.AI_GATEWAY_API_KEY) {
      console.log('No hay ANTHROPIC_API_KEY ni AI_GATEWAY_API_KEY (ni en el entorno ni en .env.staging.local): la medición real se saltea.')
      return
    }
  }

  const ctx: Contexto = { real, maxUsd, esfuerzoJuez, timeoutMs: Number(arg('timeout-ms')) || (await import('../../lib/verificar-pregunta')).PLAZO_DE_VERIFICACION_MS, otras, otras2, bh2, bn2, sinBase, gastado: 0, cortar: new AbortController(), ia: real ? null : await iaSimulada() }
  console.log(real ? `REAL · fase ${fase} · tope ${usd(maxUsd)}` : `EN SECO (IA simulada) · fase ${fase}`)
  if (fase === 'set') await faseSet(ctx, archivoSet)
  else await faseVariantes(ctx, claves, archivoSet, resolve(arg('salida') ?? (bn2 ? 'docs/calidad/final-bn2-claves-2026-12-10.md' : bh2 ? 'docs/calidad/final-bh2-2026-12-09.md' : otras2 ? 'docs/calidad/otras-materias-2026-12-08.md' : otras ? 'docs/calidad/otras-materias-2026-12-07.md' : 'docs/calidad/claves-2026-12-07.md')), Number(arg('pedidos')) || pedidosDe(ctx).length)
}

/** Los pedidos del set elegido. */
const pedidosDe = (ctx: Pick<Contexto, 'otras' | 'otras2' | 'bh2' | 'bn2'>) => (ctx.bn2 ? PEDIDOS_BN2 : ctx.bh2 ? PEDIDOS_BH2 : ctx.otras2 ? PEDIDOS_OTRAS_2 : ctx.otras ? PEDIDOS_OTRAS : PEDIDOS)

/** Suma al gasto; al pasarse del tope, corta la corrida (las llamadas en vuelo se cancelan). */
function gastar(ctx: Contexto, costo: number) {
  ctx.gastado += costo
  if (ctx.gastado >= ctx.maxUsd && !ctx.cortar.signal.aborted) {
    console.log(`Tope de gasto alcanzado (${usd(ctx.gastado)} de ${usd(ctx.maxUsd)}): se corta.`)
    ctx.cortar.abort()
  }
}

async function paramsDelPedido(p: Pedido, n = 10) {
  const topics = p.temas.map((name, i) => ({ id: `t${i + 1}`, name }))
  return {
    subject: p.materia,
    subjectUnits: [{ name: 'Unidad 1', topics }],
    topics,
    mode: 'practico' as const,
    previousQuestions: [],
    questionCount: n,
    nivel: p.nivel,
    grado: p.grado,
    carrera: '',
    difficulty: 'avanzado',
    explicitQuestionTypes: p.tipos as never[],
  }
}

/** Juzga con Opus (o el simulado): una llamada por pedido, ids opacos. */
async function juzgar(ctx: Contexto, preguntas: { id: string; q: Preg; pedido?: Pedido }[]): Promise<Map<string, EtiquetaAmpliada>> {
  // En el set de otras materias el juez ve de qué materia, nivel y temas es cada pregunta (sin eso no puede marcar fuera del temario ni nivel).
  const items = preguntas.map(({ id, q, pedido }) => ({
    ...itemParaElJuez(id, q),
    ...(ctx.otras && pedido ? { materia: pedido.materia, nivel: pedido.nivel, grado: pedido.grado, temas_pedidos: pedido.temas } : {}),
  }))
  if (!ctx.ia) {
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
          ...(ctx.otras ? { contenido_falso: z.boolean(), fuera_del_temario: z.boolean(), nivel_inadecuado: z.boolean() } : {}),
          nota: z.string(),
        }),
      ),
    })
    const r = await generateObject({
      model: modeloPara('evaluar_calidad', {}, process.env).modelo,
      schema: esquema,
      maxOutputTokens: 16000,
      maxRetries: 1,
      system: ctx.otras ? SISTEMA_DEL_JUEZ_OTRAS : SISTEMA_DEL_JUEZ,
      prompt: `PREGUNTAS (JSON):\n${JSON.stringify(items, null, 1)}`,
      providerOptions: { anthropic: opcionesDeEsfuerzo(ctx.esfuerzoJuez === 'bajo' ? 'bajo' : 'medio') } as never,
    } as never)
    const salida = r as unknown as { object: { items: EtiquetaAmpliada[] }; usage: Parameters<typeof usageDelSdk>[0] }
    gastar(ctx, estimateCostUsd(evaluadorDeCalidad(process.env).id, usageDelSdk(salida.usage)))
    return new Map(salida.object.items.map((e) => [e.id, e]))
  }
  const { etiquetas, costoUsd } = await ctx.ia.juzgar(items)
  gastar(ctx, costoUsd)
  return new Map(etiquetas.map((e) => [e.id, e]))
}

async function idsDeModelos() {
  const { idModeloPara, evaluadorDeCalidad } = await import('../../lib/modelos-ia')
  return { generador: idModeloPara('generar_cuestionario'), verificador: idModeloPara('verificar_pregunta'), juez: evaluadorDeCalidad(process.env).id }
}

// ─── Fase 1: el set ──────────────────────────────────────────────────────────

async function faseSet(ctx: Contexto, archivo: string) {
  const { generateQuiz } = await import('../../lib/quiz-generation')
  const { estimateCostUsd } = await import('../../lib/ai-usage')
  const ids = ctx.real ? await idsDeModelos() : { generador: 'simulado', verificador: 'simulado', juez: 'simulado' }
  const preguntas: { id: string; pedido: string; pregunta: Preg }[] = []
  const etiquetas: Record<string, EtiquetaAmpliada> = {}
  let costoGeneracion = 0
  let costoJuez = 0

  for (const pedido of pedidosDe(ctx)) {
    if (ctx.cortar.signal.aborted) break
    const uso: Tokens = { entrada: 0, salida: 0 }
    try {
      const r = await generateQuiz(await paramsDelPedido(pedido), (u) => { uso.entrada += u?.inputTokens ?? 0; uso.salida += u?.outputTokens ?? 0 }, undefined, {
        ...(ctx.ia ? { modelo: ctx.ia.modelo as never } : {}),
        signal: ctx.cortar.signal,
      })
      const costo = estimateCostUsd(ids.generador, uso.entrada, uso.salida)
      costoGeneracion += costo
      gastar(ctx, costo)
      if (!r.ok) {
        console.log(`${pedido.id}: sin preguntas (${r.message})`)
        continue
      }
      const nuevas = (r.questions as unknown as Preg[]).map((q, i) => ({ id: `${pedido.id}-${i + 1}`, pedido: pedido.id, pregunta: q }))
      const antes = ctx.gastado
      const juez = await juzgar(ctx, nuevas.map((n) => ({ id: n.id, q: n.pregunta, pedido })))
      costoJuez += ctx.gastado - antes
      for (const n of nuevas) {
        preguntas.push(n)
        const e = juez.get(n.id)
        if (e) etiquetas[n.id] = e
      }
      console.log(`${pedido.id}: ${nuevas.length} preguntas · ${usd(ctx.gastado)} acumulado`)
    } catch (e) {
      console.log(`${pedido.id}: ERROR ${(e instanceof Error ? e.message : String(e)).slice(0, 160)}`)
    }
  }

  const juzgadas = preguntas.filter((p) => etiquetas[p.id])
  const mal = juzgadas.filter((p) => claveMal(etiquetas[p.id])).length
  const defecto = juzgadas.filter((p) => conDefecto(etiquetas[p.id])).length
  const errores = juzgadas.filter((p) => hayError(etiquetas[p.id])).length
  const filas = juzgadas.map((p) => ({ materia: pedidosDe(ctx).find((x) => x.id === p.pedido)?.materia ?? p.pedido, etiqueta: etiquetas[p.id] }))
  const resumen = {
    preguntas: preguntas.length, juzgadas: juzgadas.length, clavesMal: mal, conDefecto: defecto, pctClavesMal: pct(mal, juzgadas.length), pctConDefecto: pct(defecto, juzgadas.length),
    ...(ctx.otras ? { conAlgunError: errores, pctConAlgunError: pct(errores, juzgadas.length), porMateria: tablaPorMateria(filas) } : {}),
  }
  const salida = {
    fecha: new Date().toISOString().slice(0, 10),
    simulado: !ctx.real,
    modelos: { ...ids, esfuerzoGenerar: 'bajo', esfuerzoJuez: ctx.esfuerzoJuez },
    conjunto: ctx.otras ? 'otras' : 'matematica',
    pedidos: pedidosDe(ctx),
    preguntas,
    etiquetas,
    costo: { generacionUsd: Number(costoGeneracion.toFixed(6)), juezUsd: Number(costoJuez.toFixed(6)), totalUsd: Number(ctx.gastado.toFixed(6)) },
    resumen,
  }
  // En seco no se pisa el set real: va a un archivo aparte.
  const destino = ctx.real ? archivo : archivo.replace(/\.json$/, '.simulado.json')
  mkdirSync(dirname(destino), { recursive: true })
  writeFileSync(destino, JSON.stringify(salida, null, 2), 'utf8')
  console.log(`\nLínea de base: ${resumen.clavesMal} claves mal de ${resumen.juzgadas} (${resumen.pctClavesMal}); con algún defecto ${resumen.conDefecto} (${resumen.pctConDefecto}). Costo ${usd(ctx.gastado)}.\nEscrito en ${destino}`)
  if (ctx.otras) console.log(`\n${resumen.porMateria}`)
}

// ─── Fase 2: las variantes ───────────────────────────────────────────────────

interface MedidaDePedido {
  pedido: string
  materia: string
  llegaron: number
  pedidas: number
  primeraMs: number
  totalMs: number
  costoUsd: number
  rehechas: number
  descartadas: number
  sinVerificar: number
  etiquetas: EtiquetaAmpliada[]
  sinJuzgar: number
  malas: { enunciado: string; nota: string; sinVerificar: boolean }[]
  /** Todas las preguntas que llegaron, con su etiqueta (para el JSON del informe). */
  detalle: { id: string; pregunta: Preg; sinVerificar: boolean; etiqueta: EtiquetaAmpliada | null }[]
}

async function faseVariantes(ctx: Contexto, claves: string[], archivoSet: string, salida: string, cuantos: number) {
  const { generateQuiz } = await import('../../lib/quiz-generation')
  const { estimateCostUsd } = await import('../../lib/ai-usage')
  const { plazoDeCoherenciaMs } = await import('../../lib/verificar-pregunta')
  /** En otras materias, «defecto» es cualquiera de los seis; en AS0, los tres de siempre. */
  const defectoDe = ctx.otras ? hayError : conDefecto
  const base = existsSync(archivoSet) ? (JSON.parse(readFileSync(archivoSet, 'utf8')) as { pedidos: Pedido[]; preguntas: { id: string; pedido: string }[]; etiquetas: Record<string, EtiquetaAmpliada> }) : null
  if (!base && ctx.real && !ctx.sinBase) throw new Error(`No existe el set (${archivoSet}): corré antes --fase=set o agregá --sin-base.`)
  const pedidos = (base?.pedidos ?? pedidosDe(ctx)).slice(0, cuantos)
  const lineaBase = base
    ? (() => {
        const ids = base.preguntas.filter((p) => pedidos.some((x) => x.id === p.pedido)).map((p) => p.id).filter((id) => base.etiquetas[id])
        return { n: ids.length, mal: ids.filter((id) => claveMal(base.etiquetas[id])).length, defecto: ids.filter((id) => defectoDe(base.etiquetas[id])).length }
      })()
    : null

  const porVariante = new Map<string, MedidaDePedido[]>()
  for (const clave of claves) {
    if (ctx.cortar.signal.aborted) break
    const variante = VARIANTES[clave]
    if (ctx.real) {
      fijarModelosDeProduccion(process.env, variante)
      process.env.MAESTRIA_ESFUERZO_EVALUAR_CALIDAD = ctx.esfuerzoJuez
      exigirModelosAnthropic(process.env)
    }
    const ids = ctx.real ? await idsDeModelos() : { generador: 'simulado', verificador: 'simulado', juez: 'simulado' }
    const medidas: MedidaDePedido[] = []
    for (const pedido of pedidos) {
      if (ctx.cortar.signal.aborted) break
      const t0 = Date.now()
      let primeraMs = 0
      let costo = 0
      let rehechas = 0
      let descartadas = 0
      let sinVerificar = 0
      const llegadas: { pregunta: Preg; sinVerificar: boolean }[] = []
      const costoDe = (modelo: string, e: number, s: number) => {
        const c = estimateCostUsd(modelo, e, s)
        costo += c
        gastar(ctx, c)
      }
      try {
        const r = await generateQuiz(
          await paramsDelPedido(pedido),
          (u) => costoDe(ids.generador, u?.inputTokens ?? 0, u?.outputTokens ?? 0),
          { descarte: (_, motivo) => { if (motivo === 'clave_dudosa') descartadas++ } },
          {
            ...(ctx.ia ? { modelo: ctx.ia.modelo as never } : {}),
            signal: ctx.cortar.signal,
            enVivo: {
              alPregunta: ({ pregunta, sinVerificar: sv }) => {
                if (llegadas.length === 0) primeraMs = Date.now() - t0
                if (sv) sinVerificar++
                llegadas.push({ pregunta: pregunta as unknown as Preg, sinVerificar: !!sv })
              },
            },
            verificador: {
              ...(pedido.alumno ? { soloVerificadas: true } : {}),
              ...(ctx.ia ? { llamar: ctx.ia.llamar as never } : {}),
              timeoutMs: ctx.timeoutMs,
              alUso: ({ usage }) => costoDe(ids.verificador, usage?.inputTokens ?? 0, usage?.outputTokens ?? 0),
              alVeredicto: ({ estado, rehecha }) => { if (!rehecha && estado === 'mal') rehechas++ },
            },
          },
        )
        if (!r.ok) console.log(`${clave} · ${pedido.id}: sin preguntas`)
      } catch (e) {
        console.log(`${clave} · ${pedido.id}: ERROR ${(e instanceof Error ? e.message : String(e)).slice(0, 160)}`)
      }
      const totalMs = Date.now() - t0
      const costoMotor = costo
      const nuevas = llegadas.map((l, i) => ({ id: `${clave}-${pedido.id}-${i + 1}`, q: l.pregunta, sv: l.sinVerificar }))
      let juez = new Map<string, EtiquetaAmpliada>()
      if (nuevas.length > 0) {
        try {
          juez = await juzgar(ctx, nuevas.map((n) => ({ id: n.id, q: n.q, pedido })))
        } catch (e) {
          console.log(`${clave} · ${pedido.id}: el juez falló (${(e instanceof Error ? e.message : String(e)).slice(0, 100)})`)
        }
      }
      const etiquetas = nuevas.flatMap((n) => (juez.get(n.id) ? [juez.get(n.id) as EtiquetaAmpliada] : []))
      medidas.push({
        pedido: pedido.id,
        materia: pedido.materia,
        llegaron: llegadas.length,
        pedidas: 10,
        primeraMs: primeraMs || totalMs,
        totalMs,
        costoUsd: costoMotor,
        rehechas,
        descartadas,
        sinVerificar,
        etiquetas,
        sinJuzgar: nuevas.length - etiquetas.length,
        detalle: nuevas.map((n) => ({ id: n.id, pregunta: n.q, sinVerificar: n.sv, etiqueta: juez.get(n.id) ?? null })),
        malas: nuevas.filter((n) => juez.get(n.id) && (ctx.otras ? hayError : claveMal)(juez.get(n.id) as EtiquetaAmpliada)).map((n) => ({ enunciado: n.q.question.slice(0, 140), nota: [...(juez.get(n.id) ? tiposDeErrorDe(juez.get(n.id) as EtiquetaAmpliada) : []), juez.get(n.id)?.nota].filter(Boolean).join(' · '), sinVerificar: n.sv })),
      })
      console.log(`${clave} · ${pedido.id}: ${llegadas.length}/10 · primera ${seg(primeraMs || totalMs)} · total ${seg(totalMs)} · rehechas ${rehechas} · descartadas ${descartadas} · sin verificar ${sinVerificar} · ${usd(ctx.gastado)} acumulado`)
    }
    porVariante.set(clave, medidas)
  }

  const tabla = [
    '| Variante | Pedidos | Llegaron | Claves mal | Con algún defecto | Rehechas | Descartadas | Sin verificar | Primera (p50 / p90) | Total (p50 / p90) | Costo por cuestionario de 10 |',
    '|---|---|---|---|---|---|---|---|---|---|---|',
    ...(lineaBase ? [`| Sin verificador (línea de base del set) | ${pedidos.length} | ${lineaBase.n} | ${lineaBase.mal} (${pct(lineaBase.mal, lineaBase.n)}) | ${lineaBase.defecto} (${pct(lineaBase.defecto, lineaBase.n)}) | s/d | s/d | s/d | s/d | s/d | s/d |`] : []),
    ...[...porVariante].map(([clave, ms]) => {
      const juzgadas = ms.reduce((s, m) => s + m.etiquetas.length, 0)
      const mal = ms.reduce((s, m) => s + m.etiquetas.filter(claveMal).length, 0)
      const defecto = ms.reduce((s, m) => s + m.etiquetas.filter(defectoDe).length, 0)
      const costoMedio = ms.length ? ms.reduce((s, m) => s + m.costoUsd, 0) / ms.length : 0
      return `| ${VARIANTES[clave].etiqueta} | ${ms.length} | ${ms.reduce((s, m) => s + m.llegaron, 0)} | ${mal} (${pct(mal, juzgadas)}) | ${defecto} (${pct(defecto, juzgadas)}) | ${ms.reduce((s, m) => s + m.rehechas, 0)} | ${ms.reduce((s, m) => s + m.descartadas, 0)} | ${ms.reduce((s, m) => s + m.sinVerificar, 0)} | ${seg(percentil(ms.map((m) => m.primeraMs), 50))} / ${seg(percentil(ms.map((m) => m.primeraMs), 90))} | ${seg(percentil(ms.map((m) => m.totalMs), 50))} / ${seg(percentil(ms.map((m) => m.totalMs), 90))} | ${usd(costoMedio)} |`
    }),
  ].join('\n')
  const porMateria = ctx.otras
    ? [...porVariante].map(([clave, ms]) => `### ${VARIANTES[clave].etiqueta}\n\n${tablaPorMateria(ms.flatMap((m) => m.etiquetas.map((etiqueta) => ({ materia: m.materia, etiqueta }))))}`).join('\n\n')
    : ''
  const malas = [...porVariante].flatMap(([clave, ms]) => ms.flatMap((m) => m.malas.map((x) => `- ${VARIANTES[clave].etiqueta} · ${m.pedido}${x.sinVerificar ? ' · sin verificar' : ''}: «${x.enunciado}» — ${x.nota || 'sin nota'}`)))
  // BH2: % de consignas en tuteo (BF5), sólo sobre las preguntas en castellano (se excluye Inglés).
  const tuteo = ctx.bh2
    ? [...porVariante].map(([clave, ms]) => {
        const qs = ms.filter((m) => m.materia !== 'Inglés').flatMap((m) => m.detalle.map((d) => ({ pedido: m.pedido, q: d.pregunta })))
        const tuteadas = qs.filter((x) => consignaEnTuteo(String(x.q.question)))
        return [`- ${VARIANTES[clave].etiqueta}: ${tuteadas.length} de ${qs.length} consignas en tuteo (${pct(tuteadas.length, qs.length)}). Meta: 0 %.`, ...tuteadas.map((x) => `  - ${x.pedido}: «${String(x.q.question).slice(0, 140)}»`)].join('\n')
      }).join('\n')
    : ''
  const sinJuzgar = [...porVariante.values()].flat().reduce((s, m) => s + m.sinJuzgar, 0)
  const texto = [
    ctx.bn2 ? '# Medición final de claves sobre un set nuevo (tanda BN2)' : ctx.bh2 ? '# Medición final de claves y de contexto sobre un set nuevo (tanda BH2)' : ctx.otras ? '# Calidad en otras materias con el verificador prendido (tanda AX)' : '# Medición del verificador de claves (AS0)',
    '',
    `${ctx.real ? 'Modelos reales (generación Haiku 5.5 con esfuerzo bajo, sin respaldo; juez Opus), contra staging.' : '**EN SECO**: IA simulada, sólo prueba el script; no sirve para decidir.'} Gasto estimado: ${usd(ctx.gastado)} (tope ${usd(ctx.maxUsd)}). Juez con esfuerzo ${ctx.esfuerzoJuez}. Plazo del verificador: ${seg(ctx.timeoutMs)} la llamada a ciegas y ${seg(plazoDeCoherenciaMs(ctx.timeoutMs, false))} la coherencia (${seg(plazoDeCoherenciaMs(ctx.timeoutMs, true))} en Lengua, Historia, Biología y Física, donde también revisa el contenido).`,
    '',
    '«Claves mal» = el juez dice que la clave marcada no es correcta, entre las preguntas que le llegarían a la profe. «Con algún defecto» suma las que tienen otra opción también correcta o una explicación que contradice. «Rehechas» = preguntas cuya primera verificación dio mal y se pidió otra; «descartadas» = quedaron como `clave_dudosa`. El costo cuenta generación + verificador (no el juez) y no ve el pensamiento: es un piso.',
    '',
    tabla,
    '',
    ...(ctx.otras ? ['## Por materia y por tipo de error', '', '«Con algún error» = cualquiera de los seis tipos en true (una pregunta puede sumar en varios). Meta: menos de 2 %.', '', porMateria, ''] : []),
    ...(ctx.bh2 ? ['## Consignas en tuteo (BF5)', '', 'Heurística determinista: imperativo tuteado frecuente (observa, elige, indica, calcula, lee, completa, responde, selecciona) sin tilde final, sobre el enunciado de cada pregunta que llegó. No hay preguntas en inglés en este set.', '', tuteo, '', '## Pedido de práctica del alumno', '', 'El pedido de práctica del alumno (`alumno: true`) se corre con `verificador.soloVerificadas` (como BE1 para quien no es DOCENTE): sin preguntas «sin verificar» (la columna debe dar 0 en ese pedido).', ''] : []),
    sinJuzgar > 0 ? `${sinJuzgar} preguntas no se pudieron juzgar (no cuentan en los porcentajes).\n` : '',
    ctx.otras ? '## Preguntas con error que llegaron igual' : '## Claves mal que llegaron igual',
    '',
    malas.length ? malas.join('\n') : 'Ninguna.',
    '',
    ...(ctx.otras ? [] : ['## Conclusión', '', '(Sin escribir: la completa quien lee la medición.)', '']),
  ].join('\n')
  const destino = ctx.real ? salida : salida.replace(/\.md$/, '.simulado.md')
  mkdirSync(dirname(destino), { recursive: true })
  writeFileSync(destino, texto, 'utf8')
  // El detalle por pregunta, para armar el informe (junto al .md, mismo nombre con .json).
  const destinoJson = destino.replace(/\.md$/, '.json')
  const detalle = {
    fecha: new Date().toISOString().slice(0, 10),
    simulado: !ctx.real,
    conjunto: ctx.otras ? 'otras' : 'matematica',
    costoUsd: Number(ctx.gastado.toFixed(6)),
    variantes: [...porVariante].map(([clave, ms]) => ({
      variante: clave,
      pedidos: ms.map((m) => ({
        pedido: m.pedido, materia: m.materia, llegaron: m.llegaron, rehechas: m.rehechas, descartadas: m.descartadas, sinVerificar: m.sinVerificar, primeraMs: m.primeraMs, totalMs: m.totalMs, costoUsd: m.costoUsd,
        preguntas: m.detalle,
      })),
    })),
  }
  writeFileSync(destinoJson, JSON.stringify(detalle, null, 2), 'utf8')
  console.log(`Etiquetas por pregunta en ${destinoJson}`)
  console.log(`\n${tabla}${ctx.otras ?`\n\n${porMateria}` : ''}\n\nEscrito en ${destino}`)
}

// Sólo corre como script: los tests importan lo de arriba sin disparar nada.
if (/medir-claves\.ts$/.test((process.argv[1] ?? '').replace(/\\/g, '/')) && !process.env.VITEST) {
  main().catch((e) => {
    console.error(`[ERROR] ${e instanceof Error ? e.message : e}`)
    process.exit(1)
  })
}
