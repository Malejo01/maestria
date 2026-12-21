/**
 * CU1 · La lectura del piloto: agregados por programa compartido, en una ventana de días. Puro, sin base.
 *
 * El script `scripts/qa/lectura-del-piloto.ts` ejecuta la consulta en una transacción READ ONLY y le pasa las filas a
 * `informeDelPiloto`. Garantías:
 *  - la consulta no lee nombres, mails, ids de personas ni el texto libre de la encuesta: solo cuenta;
 *  - todo conteo de 1 a 4 sale como "<5"; un porcentaje solo se calcula con base de 5 o más;
 *  - el promedio de la encuesta sale solo con 3 o más respuestas;
 *  - sin la migración 078 el TP sale "sin dato", nunca 0.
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
    AND tp.created_at > NOW() - make_interval(days => $1::int)
    AND ($2::int IS NULL OR pc.institucion_id = $2::int)
),
hechos AS (
  SELECT m.materia,
         COUNT(*) FILTER (WHERE r.tipo = 'diagnostico') AS diagnosticos,
         COUNT(*) FILTER (WHERE r.tipo = 'practica') AS practicas,
         COUNT(r.id) AS resultados
  FROM materias m
  LEFT JOIN autodidacta_resultados r ON r.program_id = m.materia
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
encuesta AS (
  SELECT m.programa,
         COUNT(o.puntaje) FILTER (WHERE o.momento = 'segunda_practica')::int AS seg_n,
         COALESCE(SUM(o.puntaje) FILTER (WHERE o.momento = 'segunda_practica'), 0)::int AS seg_suma,
         COUNT(o.puntaje) FILTER (WHERE o.momento = 'post_examen')::int AS post_n,
         COALESCE(SUM(o.puntaje) FILTER (WHERE o.momento = 'post_examen'), 0)::int AS post_suma
  FROM materias m
  JOIN opiniones_materia o ON o.materia_id = m.materia
  GROUP BY m.programa
)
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

/** Con la migración 078 (trabajos_entregados): suma «con TP entregado». */
export const CONSULTA_DEL_PILOTO = PARTE_COMUN
  .replace('__COLUMNA_TP__', ', (SELECT COUNT(*) FROM trabajos_entregados te WHERE te.program_id = m.materia) > 0 AS con_tp')
  .replace('__SELECT_TP__', 'COUNT(*) FILTER (WHERE p.con_tp)::int AS con_tp,')

/** Sin la 078: la misma consulta sin la columna del TP. */
export const CONSULTA_DEL_PILOTO_SIN_078 = PARTE_COMUN
  .replace('__COLUMNA_TP__', '')
  .replace('__SELECT_TP__', '')

/** La tabla del TP existe. Se corre en la misma transacción de solo lectura, antes de elegir la consulta. */
export const CONSULTA_HAY_078 = `SELECT to_regclass('public.trabajos_entregados') IS NOT NULL AS hay`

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

export interface PasoDelPiloto {
  paso: 'entraron' | 'practicaron' | 'dos_o_mas_practicas' | 'tp'
  cantidad: Conteo | typeof SIN_DATO_TP
  /** % del paso anterior; null si no se puede calcular sin revelar un conteo chico. */
  porcentajeDelAnterior: number | null
}

export interface EncuestaDelPiloto {
  respuestas: Conteo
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
  programas: ProgramaDelPiloto[]
}

const n = (v: unknown): number => {
  const x = Number(v)
  return Number.isFinite(x) ? x : 0
}

export function informeDelPiloto(
  filas: FilaDelPiloto[],
  opciones: { dias: number; tpDisponible?: boolean },
): InformeDelPiloto {
  const tpDisponible = opciones.tpDisponible ?? true
  const programas: ProgramaDelPiloto[] = []
  for (const f of filas) {
    const entraron = n(f.materias)
    if (entraron <= 0) continue // un programa sin materias en la ventana no aparece
    const practicaron = n(f.con_practica)
    const dos = n(f.con_dos_practicas)
    const tp = n(f.con_tp)
    const pasos: PasoDelPiloto[] = [
      { paso: 'entraron', cantidad: suprimir(entraron), porcentajeDelAnterior: null },
      { paso: 'practicaron', cantidad: suprimir(practicaron), porcentajeDelAnterior: porcentaje(practicaron, entraron) },
      { paso: 'dos_o_mas_practicas', cantidad: suprimir(dos), porcentajeDelAnterior: porcentaje(dos, practicaron) },
      tpDisponible
        ? { paso: 'tp', cantidad: suprimir(tp), porcentajeDelAnterior: porcentaje(tp, dos) }
        : { paso: 'tp', cantidad: SIN_DATO_TP, porcentajeDelAnterior: null },
    ]
    programas.push({
      programaId: n(f.programa_id),
      entraron: suprimir(entraron),
      invitados: suprimir(n(f.invitados)),
      cuentas: suprimir(n(f.cuentas)),
      conResultado: suprimir(n(f.con_resultado)),
      conDiagnostico: suprimir(n(f.con_diagnostico)),
      examenPasado: suprimir(n(f.examen_pasado)),
      pasos,
      encuesta: {
        segundaPractica: { respuestas: suprimir(n(f.seg_n)), promedio: promedio(n(f.seg_suma), n(f.seg_n)) },
        postExamen: { respuestas: suprimir(n(f.post_n)), promedio: promedio(n(f.post_suma), n(f.post_n)) },
      },
    })
  }
  return { dias: opciones.dias, tpDisponible, programas }
}
