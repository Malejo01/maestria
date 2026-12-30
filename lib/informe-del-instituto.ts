import type { TurnoDelCalendario } from '@/lib/instituciones-calendario'
import { CONSULTA_APROBADOS_DEL_PILOTO, CONSULTA_PRACTICAS_POR_ALUMNO, CONSULTA_TEMAS_DEL_PILOTO, consultaDelPiloto } from '@/lib/lectura-del-piloto'

/** COM7 · Lo puro del informe del piloto: la ventana y las consultas con sus parámetros. Sin base, sin reloj. */

export const DIAS_SIN_CALENDARIO = 90

export interface VentanaDelInforme {
  /** AAAA-MM-DD, día argentino. */
  desde: string
  hasta: string
  /** El nombre del turno elegido; null si la ventana es el piloto entero. */
  turno: string | null
  /** La posición del turno elegido en el calendario (dos turnos con el mismo nombre no se mezclan); null si no hay uno elegido. */
  indice: number | null
  origen: 'piloto' | 'turno' | 'ultimos_dias'
}

function restarDias(ymd: string, dias: number): string {
  const [a, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d - dias)).toISOString().slice(0, 10)
}

/**
 * La ventana del informe: un turno del calendario (por su posición en la lista ordenada) o el piloto, desde el `desde` del primer
 * turno hasta hoy. Sin calendario, o si el piloto todavía no empezó, los últimos 90 días.
 */
export function ventanaDelInforme(calendario: readonly TurnoDelCalendario[], turno: number | null, hoy: string): VentanaDelInforme {
  const elegido = turno !== null && Number.isInteger(turno) ? calendario[turno] : undefined
  if (elegido) return { desde: elegido.desde, hasta: elegido.hasta, turno: elegido.nombre, indice: turno, origen: 'turno' }
  const primero = [...calendario].sort((a, b) => a.desde.localeCompare(b.desde))[0]
  if (primero && primero.desde <= hoy) return { desde: primero.desde, hasta: hoy, turno: null, indice: null, origen: 'piloto' }
  return { desde: restarDias(hoy, DIAS_SIN_CALENDARIO), hasta: hoy, turno: null, indice: null, origen: 'ultimos_dias' }
}

/** Lo que llega por `?turno=`: un entero de 0 a 11, o null. */
export function turnoDeLaUrl(valor: string | string[] | undefined): number | null {
  if (typeof valor !== 'string' || !/^\d{1,2}$/.test(valor)) return null
  return Number(valor)
}

/**
 * L62-5 · Docentes, cursos y tareas del instituto, solo contados. Las docentes, como en `listo-para-el-piloto` (E11: la
 * coordinación con un curso abierto también); las tareas, solo las de los grupos que llegan en `$4`: los de cursos del instituto
 * (`gruposDeSusCursos`). Los grupos particulares de la docente no van a un informe que leen directivos. `$1` desde, `$2`
 * instituto, `$3` hasta (día argentino). Sin la 076 no nombra la tabla de cursos.
 */
function consultaDeActividad(hay076: boolean): string {
  const enLaVentana = (columna: string) => `(${columna} AT TIME ZONE 'America/Argentina/Buenos_Aires')::date BETWEEN $1::date AND $3::date`
  const daClases = hay076
    ? `(m.rol = 'docente' OR (m.rol = 'coordinacion' AND EXISTS (SELECT 1 FROM cursos_institucion c WHERE c.institucion_id = m.institucion_id AND c.docente_id = m.user_id AND c.cerrado_el IS NULL)))`
    : `m.rol = 'docente'`
  const cursos = hay076
    ? `,
  (SELECT COUNT(*) FROM cursos_institucion c WHERE c.institucion_id = $2 AND c.cerrado_el IS NULL)::int AS cursos_abiertos,
  (SELECT COUNT(*) FROM cursos_institucion c WHERE c.institucion_id = $2 AND ${enLaVentana('c.cerrado_el')})::int AS cursos_cerrados`
    : ''
  return `SELECT
  (SELECT COUNT(*) FROM miembros_institucion m WHERE m.institucion_id = $2 AND ${daClases})::int AS docentes,
  (SELECT COUNT(*) FROM classroom_assignments a WHERE a.classroom_id = ANY($4::int[]) AND ${enLaVentana('a.created_at')})::int AS tareas${cursos}`
}

export interface ConsultaDelInforme {
  nombre: 'piloto' | 'practicas' | 'temas' | 'aprobados' | 'nombres' | 'actividad'
  texto: string
  parametros: unknown[]
}

/** Las consultas del informe con sus parámetros, a la vista para un test: el `$n` más alto de cada una es su cantidad de parámetros. */
export function consultasDelInforme(o: { tp: boolean; encuesta: boolean; hay082: boolean; hay076?: boolean; grupos?: number[]; institucionId: number; ventana: VentanaDelInforme }): ConsultaDelInforme[] {
  const fechas = [o.ventana.desde, o.institucionId, o.ventana.hasta]
  const lista: ConsultaDelInforme[] = [
    { nombre: 'piloto', texto: consultaDelPiloto({ tp: o.tp, encuesta: o.encuesta, fechas: true }), parametros: fechas },
    { nombre: 'practicas', texto: CONSULTA_PRACTICAS_POR_ALUMNO, parametros: fechas },
    { nombre: 'temas', texto: CONSULTA_TEMAS_DEL_PILOTO, parametros: fechas },
  ]
  if (o.hay082) lista.push({ nombre: 'aprobados', texto: CONSULTA_APROBADOS_DEL_PILOTO, parametros: [...fechas, o.ventana.turno] })
  lista.push({ nombre: 'actividad', texto: consultaDeActividad(o.hay076 === true), parametros: [...fechas, o.grupos ?? []] })
  lista.push({ nombre: 'nombres', texto: 'SELECT id, nombre FROM programas_compartidos WHERE institucion_id = $1', parametros: [o.institucionId] })
  return lista
}

