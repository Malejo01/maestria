/**
 * CU1 · La lectura del piloto: agregados por programa compartido, en una ventana de días. Puro, sin base.
 *
 * El script `scripts/qa/lectura-del-piloto.ts` ejecuta la consulta en una transacción READ ONLY y le pasa las filas a
 * `informeDelPiloto`. Garantías:
 *  - la consulta no lee nombres, mails, ids de personas ni el texto libre de la encuesta: solo cuenta;
 *  - todo conteo de 1 a 4 sale como "<5"; un porcentaje solo se calcula con base de 5 o más;
 *  - supresión complementaria: si invitados o cuentas queda entre 1 y 4, las dos salen "<5"; un paso cuya diferencia
 *    con `entraron` queda entre 1 y 4 sale "<5" y sin porcentaje (no se deduce un conteo chico restando columnas);
 *  - el promedio de la encuesta sale solo con 3 o más respuestas (decisión del encargo, distinta de la supresión <5);
 *  - sin la migración 078 el TP sale "sin dato", nunca 0; sin la tabla de la encuesta (072) la encuesta sale "sin dato".
 * Los programas se identifican solo por id.
 */
import { esSoloLectura } from '@/lib/topes-por-plan'

export { esSoloLectura }

/** Parámetros: $1 = días de la ventana (entero), $2 = id del instituto o NULL. */
const PARTE_COMUN = `
WITH materias AS (
  SELECT tp.id AS materia,
         tp.programa_compartido_id AS programa,
         COALESCE(u.is_guest, false) AS invitado,
         (tp.fecha_examen IS NOT NULL
           AND tp.fecha_examen < (NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date) AS examen_pasado
  FROM teacher_programs tp
  JOIN programas_compartidos pc ON pc.id = tp.programa_compartido_id
  JOIN users u ON u.id = tp.user_id
  WHERE tp.personal = TRUE
    __VENTANA__
    AND ($2::int IS NULL OR pc.institucion_id = $2::int)
),
hechos AS (
  SELECT m.materia,
         COUNT(*) FILTER (WHERE r.tipo = 'diagnostico') AS diagnosticos,
         COUNT(*) FILTER (WHERE r.tipo = 'practica') AS practicas,
         COUNT(r.id) AS resultados
  FROM materias m
  LEFT JOIN autodidacta_resultados r ON r.program_id = m.materia__FILTRO_R__
  GROUP BY m.materia
),
por_materia AS (
  SELECT m.programa, m.invitado, m.examen_pasado,
         (h.resultados > 0) AS con_resultado,
         (h.diagnosticos > 0) AS con_diagnostico,
         (h.practicas > 0) AS con_practica,
         (h.practicas > 1) AS con_dos_practicas
         __COLUMNA_TP__
  FROM materias m
  JOIN hechos h ON h.materia = m.materia
),
__ENCUESTA__
SELECT p.programa AS programa_id,
       COUNT(*)::int AS materias,
       COUNT(*) FILTER (WHERE p.invitado)::int AS invitados,
       COUNT(*) FILTER (WHERE NOT p.invitado)::int AS cuentas,
       COUNT(*) FILTER (WHERE p.con_resultado)::int AS con_resultado,
       COUNT(*) FILTER (WHERE p.con_diagnostico)::int AS con_diagnostico,
       COUNT(*) FILTER (WHERE p.con_practica)::int AS con_practica,
       COUNT(*) FILTER (WHERE p.con_dos_practicas)::int AS con_dos_practicas,
       __SELECT_TP__
       COUNT(*) FILTER (WHERE p.examen_pasado)::int AS examen_pasado,
       COALESCE(MAX(e.seg_n), 0)::int AS seg_n,
       COALESCE(MAX(e.seg_suma), 0)::int AS seg_suma,
       COALESCE(MAX(e.post_n), 0)::int AS post_n,
       COALESCE(MAX(e.post_suma), 0)::int AS post_suma
FROM por_materia p
LEFT JOIN encuesta e ON e.programa = p.programa
GROUP BY p.programa
ORDER BY p.programa
`

const ENCUESTA_CON_TABLA = `encuesta AS (
  SELECT m.programa,
         COUNT(o.puntaje) FILTER (WHERE o.momento = 'segunda_practica')::int AS seg_n,
         COALESCE(SUM(o.puntaje) FILTER (WHERE o.momento = 'segunda_practica'), 0)::int AS seg_suma,
         COUNT(o.puntaje) FILTER (WHERE o.momento = 'post_examen')::int AS post_n,
         COALESCE(SUM(o.puntaje) FILTER (WHERE o.momento = 'post_examen'), 0)::int AS post_suma
  FROM materias m
  JOIN opiniones_materia o ON o.materia_id = m.materia
  GROUP BY m.programa
)`

/** Sin la tabla de la encuesta: la misma forma, sin filas. */
const ENCUESTA_SIN_TABLA = `encuesta AS (
  SELECT NULL::int AS programa, 0 AS seg_n, 0 AS seg_suma, 0 AS post_n, 0 AS post_suma WHERE FALSE
)`

const VENTANA_EN_DIAS = 'AND tp.created_at > NOW() - make_interval(days => $1::int)'

const DIA_AR = "'America/Argentina/Buenos_Aires'"

/** COM7 · Un resultado dentro de la ventana: su día argentino cae entre $1 (desde) y $3 (hasta), AAAA-MM-DD. `r` es autodidacta_resultados. */
export const RESULTADO_EN_FECHAS = `(r.creado_el AT TIME ZONE ${DIA_AR})::date BETWEEN $1::date AND $3::date`

/** COM7 · La materia ya existía al terminar la ventana (creada hasta el `hasta`). Sin cota inferior: la ventana mide actividad, no el alta. */
export const CREADA_HASTA = `(tp.created_at AT TIME ZONE ${DIA_AR})::date <= $3::date`

/** COM7 · La ventana en fechas mide ACTIVIDAD: materias creadas hasta el `hasta` con algún resultado dentro de la ventana. */
export const VENTANA_EN_FECHAS = `AND ${CREADA_HASTA}
    AND EXISTS (SELECT 1 FROM autodidacta_resultados r WHERE r.program_id = tp.id AND ${RESULTADO_EN_FECHAS})`

/**
 * Arma la consulta según qué tablas opcionales existen. `programas_compartidos` (071) es obligatoria.
 * Por defecto la ventana son los últimos `$1` días (el script de CU1); con `fechas`, de `$1` a `$3` (el informe de COM7).
 */
export function consultaDelPiloto(opciones: { tp: boolean; encuesta: boolean; fechas?: boolean }): string {
  const base = PARTE_COMUN.replace('__VENTANA__', () => (opciones.fechas ? VENTANA_EN_FECHAS : VENTANA_EN_DIAS)).replace('__FILTRO_R__', () => (opciones.fechas ? ` AND ${RESULTADO_EN_FECHAS}` : '')).replace('__ENCUESTA__', opciones.encuesta ? ENCUESTA_CON_TABLA : ENCUESTA_SIN_TABLA)
  return opciones.tp
    ? base
      .replace('__COLUMNA_TP__', ', (SELECT COUNT(*) FROM trabajos_entregados te WHERE te.program_id = m.materia) > 0 AS con_tp')
      .replace('__SELECT_TP__', 'COUNT(*) FILTER (WHERE p.con_tp)::int AS con_tp,')
    : base.replace('__COLUMNA_TP__', '').replace('__SELECT_TP__', '')
}

/** Con la migración 078 (trabajos_entregados) y la encuesta: suma «con TP entregado». */
export const CONSULTA_DEL_PILOTO = consultaDelPiloto({ tp: true, encuesta: true })

/** Sin la 078: la misma consulta sin la columna del TP. */
export const CONSULTA_DEL_PILOTO_SIN_078 = consultaDelPiloto({ tp: false, encuesta: true })

/** Sin la tabla de la encuesta (072), con la 078. */
export const CONSULTA_DEL_PILOTO_SIN_ENCUESTA = consultaDelPiloto({ tp: true, encuesta: false })

/** Sin la encuesta y sin la 078. */
export const CONSULTA_DEL_PILOTO_SIN_078_NI_ENCUESTA = consultaDelPiloto({ tp: false, encuesta: false })

/** La tabla del TP existe. Se corre en la misma transacción de solo lectura, antes de elegir la consulta. */
export const CONSULTA_HAY_078 = `SELECT to_regclass('public.trabajos_entregados') IS NOT NULL AS hay`

/** La tabla de la encuesta existe (opiniones_materia, migración 072). */
export const CONSULTA_HAY_OPINIONES = `SELECT to_regclass('public.opiniones_materia') IS NOT NULL AS hay`

export interface FilaDelPiloto {
  programa_id: number | string
  materias: number | string
  invitados: number | string
  cuentas: number | string
  con_resultado: number | string
  con_diagnostico: number | string
  con_practica: number | string
  con_dos_practicas: number | string
  con_tp?: number | string | null
  examen_pasado: number | string
  seg_n: number | string
  seg_suma: number | string
  post_n: number | string
  post_suma: number | string
}

export const MINIMO_PARA_MOSTRAR = 5
export const MINIMO_PARA_PROMEDIAR = 3
export const SUPRIMIDO = '<5'
export const SIN_DATO_TP = 'sin dato (falta la 078)'
export const SIN_DATO_ENCUESTA = 'sin dato (falta la 072)'

export type Conteo = number | typeof SUPRIMIDO

/** 0 se muestra; de 1 a 4 se oculta; de 5 en adelante se muestra. */
export function suprimir(n: number): Conteo {
  return n > 0 && n < MINIMO_PARA_MOSTRAR ? SUPRIMIDO : n
}

/** Porcentaje entero de `parte` sobre `base`, solo si ambos se pueden mostrar (base de 5 o más; parte 0 o 5 o más). */
export function porcentaje(parte: number, base: number): number | null {
  if (base < MINIMO_PARA_MOSTRAR) return null
  if (parte > 0 && parte < MINIMO_PARA_MOSTRAR) return null
  return Math.round((parte / base) * 100)
}

/** Media redondeada a 2 decimales; null con menos de 3 respuestas. */
export function promedio(suma: number, respuestas: number): number | null {
  if (respuestas < MINIMO_PARA_PROMEDIAR) return null
  return Math.round((suma / respuestas) * 100) / 100
}

/**
 * Un conteo que es parte de `entraron`: sale "<5" también cuando `entraron - parte` queda entre 1 y 4, porque restando
 * se deduciría ese conteo chico.
 */
export function suprimirParte(parte: number, entraron: number): Conteo {
  const resto = entraron - parte
  if (resto > 0 && resto < MINIMO_PARA_MOSTRAR) return SUPRIMIDO
  return suprimir(parte)
}

export interface PasoDelPiloto {
  paso: 'entraron' | 'practicaron' | 'dos_o_mas_practicas' | 'tp'
  cantidad: Conteo | typeof SIN_DATO_TP
  /** % del paso anterior; null si no se puede calcular sin revelar un conteo chico. */
  porcentajeDelAnterior: number | null
}

export interface EncuestaDelPiloto {
  respuestas: Conteo | typeof SIN_DATO_ENCUESTA
  promedio: number | null
}

export interface ProgramaDelPiloto {
  programaId: number
  entraron: Conteo
  invitados: Conteo
  cuentas: Conteo
  conResultado: Conteo
  conDiagnostico: Conteo
  examenPasado: Conteo
  pasos: PasoDelPiloto[]
  encuesta: { segundaPractica: EncuestaDelPiloto; postExamen: EncuestaDelPiloto }
}

export interface InformeDelPiloto {
  dias: number
  tpDisponible: boolean
  encuestaDisponible: boolean
  programas: ProgramaDelPiloto[]
}

const n = (v: unknown): number => {
  const x = Number(v)
  return Number.isFinite(x) ? x : 0
}

export function informeDelPiloto(
  filas: FilaDelPiloto[],
  opciones: { dias: number; tpDisponible?: boolean; encuestaDisponible?: boolean },
): InformeDelPiloto {
  const tpDisponible = opciones.tpDisponible ?? true
  const encuestaDisponible = opciones.encuestaDisponible ?? true
  const programas: ProgramaDelPiloto[] = []
  const encuesta = (cuantas: number, suma: number): EncuestaDelPiloto =>
    encuestaDisponible
      ? { respuestas: suprimir(cuantas), promedio: promedio(suma, cuantas) }
      : { respuestas: SIN_DATO_ENCUESTA, promedio: null }
  for (const f of filas) {
    const entraron = n(f.materias)
    if (entraron <= 0) continue // un programa sin materias en la ventana no aparece
    const practicaron = suprimirParte(n(f.con_practica), entraron)
    const dos = suprimirParte(n(f.con_dos_practicas), entraron)
    const tp = suprimirParte(n(f.con_tp), entraron)
    // Un porcentaje solo si el paso y su base se muestran con su valor real.
    const pct = (real: number, base: number, cantidad: Conteo, cantidadBase: Conteo) =>
      cantidad === SUPRIMIDO || cantidadBase === SUPRIMIDO ? null : porcentaje(real, base)
    const entraronMostrado = suprimir(entraron)
    const pasos: PasoDelPiloto[] = [
      { paso: 'entraron', cantidad: entraronMostrado, porcentajeDelAnterior: null },
      { paso: 'practicaron', cantidad: practicaron, porcentajeDelAnterior: pct(n(f.con_practica), entraron, practicaron, entraronMostrado) },
      { paso: 'dos_o_mas_practicas', cantidad: dos, porcentajeDelAnterior: pct(n(f.con_dos_practicas), n(f.con_practica), dos, practicaron) },
      tpDisponible
        ? { paso: 'tp', cantidad: tp, porcentajeDelAnterior: pct(n(f.con_tp), n(f.con_dos_practicas), tp, dos) }
        : { paso: 'tp', cantidad: SIN_DATO_TP, porcentajeDelAnterior: null },
    ]
    // Si una de las dos columnas queda entre 1 y 4, las dos salen "<5": si no, restando de `entraron` se deduciría.
    const chica = (v: number) => v > 0 && v < MINIMO_PARA_MOSTRAR
    const partes = chica(n(f.invitados)) || chica(n(f.cuentas))
    programas.push({
      programaId: n(f.programa_id),
      entraron: entraronMostrado,
      invitados: partes ? SUPRIMIDO : suprimir(n(f.invitados)),
      cuentas: partes ? SUPRIMIDO : suprimir(n(f.cuentas)),
      conResultado: suprimirParte(n(f.con_resultado), entraron),
      conDiagnostico: suprimirParte(n(f.con_diagnostico), entraron),
      examenPasado: suprimir(n(f.examen_pasado)),
      pasos,
      encuesta: {
        segundaPractica: encuesta(n(f.seg_n), n(f.seg_suma)),
        postExamen: encuesta(n(f.post_n), n(f.post_suma)),
      },
    })
  }
  return { dias: opciones.dias, tpDisponible, encuestaDisponible, programas }
}

/* ───────────── COM7 · Lo que el informe del instituto le suma a la lectura: prácticas por alumno, temas flojos y aprobados ───────────── */

export const SIN_DATO_APROBADOS = 'sin dato (falta la 082)'
/** Un tema sale como flojo solo si lo contestaron tantas personas distintas (C292). */
export const MINIMO_DE_PERSONAS_POR_TEMA = 5
export const TOPE_DE_TEMAS_FLOJOS = 3

/** La ventana en fechas, ya sin el resto de la consulta: las tres consultas de abajo la comparten con `consultaDelPiloto({ fechas })`. */
const MATERIAS_ANTES_DE_HECHOS = PARTE_COMUN.slice(0, PARTE_COMUN.indexOf(',\nhechos AS'))
const MATERIAS_EN_FECHAS = MATERIAS_ANTES_DE_HECHOS.replace('__VENTANA__', () => VENTANA_EN_FECHAS)
/** Para los aprobados: las materias creadas hasta el `hasta`, con o sin actividad en la ventana (el «¿Cómo te fue?» llega después de practicar). */
const MATERIAS_HASTA_EL_FINAL = MATERIAS_ANTES_DE_HECHOS.replace('__VENTANA__', () => `AND ${CREADA_HASTA}`)

/** Una fila por materia que practicó (sin id de la materia ni de la persona): cuántas prácticas hizo. $1 desde, $2 instituto o NULL, $3 hasta. */
export const CONSULTA_PRACTICAS_POR_ALUMNO = `${MATERIAS_EN_FECHAS}
SELECT m.programa AS programa_id, COUNT(r.id)::int AS practicas
FROM materias m
JOIN autodidacta_resultados r ON r.program_id = m.materia AND r.tipo = 'practica' AND ${RESULTADO_EN_FECHAS}
GROUP BY m.programa, m.materia`

/** Una fila por programa y tema: aciertos, respuestas y a cuántas personas distintas corresponden. Mismos parámetros. */
export const CONSULTA_TEMAS_DEL_PILOTO = `${MATERIAS_EN_FECHAS}
SELECT m.programa AS programa_id,
       MIN(t.elem->>'tema') AS tema,
       SUM((t.elem->>'correctas')::numeric)::int AS correctas,
       SUM((t.elem->>'total')::numeric)::int AS total,
       COUNT(DISTINCT m.materia)::int AS personas
FROM materias m
JOIN autodidacta_resultados r ON r.program_id = m.materia AND ${RESULTADO_EN_FECHAS}
CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(r.por_tema) = 'array' THEN r.por_tema ELSE '[]'::jsonb END) AS t(elem)
WHERE (t.elem->>'tema') IS NOT NULL
  AND jsonb_typeof(t.elem->'total') = 'number' AND jsonb_typeof(t.elem->'correctas') = 'number'
  AND (t.elem->>'total')::numeric > 0
GROUP BY m.programa, lower(btrim(t.elem->>'tema'))`

/**
 * Los resultados de examen (migración 082): el último de cada materia, o el de un turno ($4 = nombre del turno, o NULL).
 * Solo cuenta: no sale ni el id de la materia ni el de la persona.
 */
export const CONSULTA_APROBADOS_DEL_PILOTO = `${MATERIAS_HASTA_EL_FINAL},
ultimo AS (
  SELECT DISTINCT ON (x.materia_id) x.materia_id, x.resultado
  FROM resultados_de_examen x
  JOIN materias m ON m.materia = x.materia_id
  WHERE $4::text IS NULL
     OR x.turno = $4::text
     OR (CASE WHEN x.turno ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN x.turno::date END) BETWEEN $1::date AND $3::date
  ORDER BY x.materia_id, x.creado_el DESC
)
SELECT m.programa AS programa_id,
       COUNT(*) FILTER (WHERE u.resultado = 'aprobe')::int AS aprobe,
       COUNT(*) FILTER (WHERE u.resultado = 'no_aprobe')::int AS no_aprobe,
       COUNT(*) FILTER (WHERE u.resultado = 'no_rendi')::int AS no_rendi
FROM materias m
JOIN ultimo u ON u.materia_id = m.materia
GROUP BY m.programa`

/** La tabla de los resultados de examen existe (resultados_de_examen, migración 082). */
export const CONSULTA_HAY_082 = `SELECT to_regclass('public.resultados_de_examen') IS NOT NULL AS hay`

/** Mediana de un conjunto de números (par: el promedio de los dos del medio, redondeado a 1 decimal). */
function mediana(valores: readonly number[]): number {
  const o = [...valores].sort((a, b) => a - b)
  const medio = Math.floor(o.length / 2)
  const m = o.length % 2 === 1 ? o[medio] : (o[medio - 1] + o[medio]) / 2
  return Math.round(m * 10) / 10
}

/**
 * Prácticas por alumno: la mediana entre quienes practicaron, solo si fueron 5 o más. De 1 a 4 sale «<5»; con ninguno, null.
 */
export function practicasPorAlumno(practicasDeCadaUno: readonly number[]): number | typeof SUPRIMIDO | null {
  const hicieron = practicasDeCadaUno.filter((x) => x > 0)
  if (hicieron.length === 0) return null
  if (hicieron.length < MINIMO_PARA_MOSTRAR) return SUPRIMIDO
  return mediana(hicieron)
}

export interface FilaDeTema {
  tema: string
  correctas: number | string
  total: number | string
  personas: number | string
}

export interface TemaFlojo {
  tema: string
  /** Aciertos sobre respuestas, entero de 0 a 100. */
  aciertos: number
  respuestas: number
}

/** Los temas con menos aciertos entre los que contestaron 5 o más personas distintas. Empate: por nombre. Un tema con 4 personas no sale nunca. */
export function temasMasFlojos(filas: readonly FilaDeTema[], tope: number = TOPE_DE_TEMAS_FLOJOS): TemaFlojo[] {
  return filas
    .filter((f) => n(f.personas) >= MINIMO_DE_PERSONAS_POR_TEMA && n(f.total) > 0 && f.tema.trim() !== '')
    .map((f) => ({ tema: f.tema.trim(), ratio: n(f.correctas) / n(f.total), respuestas: n(f.total) }))
    .sort((a, b) => a.ratio - b.ratio || a.tema.localeCompare(b.tema, 'es'))
    .slice(0, tope)
    .map((t) => ({ tema: t.tema, aciertos: Math.round(t.ratio * 100), respuestas: t.respuestas }))
}

export interface AprobadosDelPiloto {
  aprobe: Conteo
  noAprobe: Conteo
  noRendi: Conteo
}

/**
 * Aprobados con la supresión de CU1: de 1 a 4 sale «<5»; y si alguno de los tres queda en 1 a 4, todo número distinto de 0 sale «<5»
 * (complementaria: de lo contrario, 3 y 7 dejarían deducir el 3 de un total conocido). Sin la 082, «sin dato», nunca 0.
 */
export function aprobadosDelPiloto(
  fila: { aprobe: number | string; no_aprobe: number | string; no_rendi: number | string } | null | undefined,
  hay082: boolean,
): AprobadosDelPiloto | typeof SIN_DATO_APROBADOS {
  if (!hay082) return SIN_DATO_APROBADOS
  const v = [n(fila?.aprobe), n(fila?.no_aprobe), n(fila?.no_rendi)]
  const hayChico = v.some((x) => x > 0 && x < MINIMO_PARA_MOSTRAR)
  const m = (x: number): Conteo => (hayChico && x > 0 ? SUPRIMIDO : suprimir(x))
  return { aprobe: m(v[0]), noAprobe: m(v[1]), noRendi: m(v[2]) }
}
