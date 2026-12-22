import { sql } from '@/lib/db'
import { diaIsoAR } from '@/lib/fecha-ar'
import type { TurnoDelCalendario } from '@/lib/instituciones-calendario'
import {
  CONSULTA_APROBADOS_DEL_PILOTO, CONSULTA_HAY_078, CONSULTA_HAY_082, CONSULTA_HAY_OPINIONES, CONSULTA_PRACTICAS_POR_ALUMNO, CONSULTA_TEMAS_DEL_PILOTO,
  aprobadosDelPiloto, consultaDelPiloto, informeDelPiloto, practicasPorAlumno, temasMasFlojos,
  type AprobadosDelPiloto, type Conteo, type EncuestaDelPiloto, type FilaDeTema, type FilaDelPiloto, type PasoDelPiloto, type SIN_DATO_APROBADOS,
  type TemaFlojo,
} from '@/lib/lectura-del-piloto'
import { avisarFalloDeValvula, esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/**
 * COM7 · La lectura para el informe del piloto de un instituto. SOLO CUENTA: reusa la consulta de CU1 (`lib/lectura-del-piloto.ts`,
 * con la ventana en fechas) y su supresión («<5» de 1 a 4, también la complementaria). Ninguna consulta trae nombres, mails ni ids de
 * personas, ni el texto libre de la encuesta. Este módulo no escribe: lo exige un test de fuente.
 *
 * Válvulas: sin la 082 los aprobados salen «sin dato (falta la 082)», sin la 078 el TP, sin la 072 la encuesta; sin la 081 la ventana
 * es de 90 días. Sin la 071 la lectura devuelve 'sin_migracion'.
 */

export const DIAS_SIN_CALENDARIO = 90

export interface VentanaDelInforme {
  /** AAAA-MM-DD, día argentino. */
  desde: string
  hasta: string
  /** El nombre del turno elegido; null si la ventana es el piloto entero. */
  turno: string | null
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
  if (elegido) return { desde: elegido.desde, hasta: elegido.hasta, turno: elegido.nombre, origen: 'turno' }
  const primero = [...calendario].sort((a, b) => a.desde.localeCompare(b.desde))[0]
  if (primero && primero.desde <= hoy) return { desde: primero.desde, hasta: hoy, turno: null, origen: 'piloto' }
  return { desde: restarDias(hoy, DIAS_SIN_CALENDARIO), hasta: hoy, turno: null, origen: 'ultimos_dias' }
}

/** Lo que llega por `?turno=`: un entero de 0 a 11, o null. */
export function turnoDeLaUrl(valor: string | string[] | undefined): number | null {
  if (typeof valor !== 'string' || !/^\d{1,2}$/.test(valor)) return null
  return Number(valor)
}

export function hoyDelInforme(ahora: Date = new Date()): string {
  return diaIsoAR(ahora)
}

export interface MateriaDelInforme {
  programaId: number
  nombre: string
  entraron: Conteo
  practicaron: Conteo
  dosOMas: Conteo
  /** La mediana entre quienes practicaron (5 o más), «<5», o null si nadie practicó. */
  practicasPorAlumno: number | '<5' | null
  temasFlojos: TemaFlojo[]
  opinion: { segundaPractica: EncuestaDelPiloto; postExamen: EncuestaDelPiloto }
  tp: PasoDelPiloto['cantidad']
  aprobados: AprobadosDelPiloto | typeof SIN_DATO_APROBADOS
}

export interface InformeDelInstituto {
  institucionId: number
  ventana: VentanaDelInforme
  hay082: boolean
  programas: MateriaDelInforme[]
}


async function hay(consulta: string, nombre: string): Promise<boolean> {
  try {
    const filas = (await sql.query(consulta)) as { hay: boolean }[]
    return Boolean(filas[0]?.hay)
  } catch (error) {
    avisarFalloDeValvula(nombre, error)
    return false
  }
}

/** La válvula de la 082: la tabla `resultados_de_examen` existe. Una base caída vale «no» solo para este pedido. */
export function tieneLaTablaDeResultados(): Promise<boolean> {
  return hay(CONSULTA_HAY_082, 'tieneLa082ParaElInforme')
}

/** El informe de un instituto en una ventana. 'sin_migracion' si falta la 071 (programas compartidos). */
export async function leerInformeDelInstituto(institucionId: number, ventana: VentanaDelInforme): Promise<InformeDelInstituto | 'sin_migracion'> {
  if (!Number.isSafeInteger(institucionId) || institucionId <= 0) return { institucionId, ventana, hay082: false, programas: [] }
  try {
    const [tpDisponible, encuestaDisponible, hay082] = await Promise.all([
      hay(CONSULTA_HAY_078, 'tieneLa078ParaElInforme'),
      hay(CONSULTA_HAY_OPINIONES, 'tieneLa072ParaElInforme'),
      tieneLaTablaDeResultados(),
    ])
    const parametros = [ventana.desde, institucionId, ventana.hasta]
    const [filas, practicas, temas, aprobados, nombres] = (await Promise.all([
      sql.query(consultaDelPiloto({ tp: tpDisponible, encuesta: encuestaDisponible, fechas: true }), parametros),
      sql.query(CONSULTA_PRACTICAS_POR_ALUMNO, parametros),
      sql.query(CONSULTA_TEMAS_DEL_PILOTO, parametros),
      hay082 ? sql.query(CONSULTA_APROBADOS_DEL_PILOTO, [...parametros, ventana.turno]) : Promise.resolve([]),
      sql`SELECT id, nombre FROM programas_compartidos WHERE institucion_id = ${institucionId}`,
    ])) as [FilaDelPiloto[], { programa_id: number; practicas: number }[], (FilaDeTema & { programa_id: number })[], { programa_id: number; aprobe: number; no_aprobe: number; no_rendi: number }[], { id: number; nombre: string }[]]

    const informe = informeDelPiloto(filas, { dias: 0, tpDisponible, encuestaDisponible })
    const nombreDe = new Map(nombres.map((p) => [Number(p.id), String(p.nombre ?? '')]))
    const programas = informe.programas.map((p): MateriaDelInforme => {
      const id = p.programaId
      return {
        programaId: id,
        nombre: nombreDe.get(id) ?? '',
        entraron: p.entraron,
        practicaron: p.pasos[1].cantidad as Conteo,
        dosOMas: p.pasos[2].cantidad as Conteo,
        practicasPorAlumno: practicasPorAlumno(practicas.filter((x) => Number(x.programa_id) === id).map((x) => Number(x.practicas))),
        temasFlojos: temasMasFlojos(temas.filter((x) => Number(x.programa_id) === id)),
        opinion: p.encuesta,
        tp: p.pasos[3].cantidad,
        aprobados: aprobadosDelPiloto(aprobados.find((x) => Number(x.programa_id) === id), hay082),
      }
    })
    return { institucionId, ventana, hay082, programas }
  } catch (error) {
    if (esFaltaDeMigracion(error)) return 'sin_migracion'
    throw error
  }
}
