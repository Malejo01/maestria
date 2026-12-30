import { sql } from '@/lib/db'
import { diaIsoAR } from '@/lib/fecha-ar'
import {
  CONSULTA_HAY_078, CONSULTA_HAY_082, CONSULTA_HAY_OPINIONES,
  aprobadosDelPiloto, informeDelPiloto, practicasPorAlumno, suprimir, temasMasFlojos,
  type AprobadosDelPiloto, type Conteo, type EncuestaDelPiloto, type FilaDeTema, type FilaDelPiloto, type PasoDelPiloto, type SIN_DATO_APROBADOS,
  type TemaFlojo,
} from '@/lib/lectura-del-piloto'
import { consultasDelInforme, type VentanaDelInforme } from '@/lib/informe-del-instituto'
import { avisarFalloDeValvula, esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

export { DIAS_SIN_CALENDARIO, consultasDelInforme, turnoDeLaUrl, ventanaDelInforme, type ConsultaDelInforme, type VentanaDelInforme } from '@/lib/informe-del-instituto'

/**
 * COM7 · La lectura para el informe del piloto de un instituto. SOLO CUENTA: reusa la consulta de CU1 (`lib/lectura-del-piloto.ts`,
 * con la ventana en fechas) y su supresión («<5» de 1 a 4, también la complementaria). Ninguna consulta trae nombres, mails ni ids de
 * personas, ni el texto libre de la encuesta. Este módulo no escribe: lo exige un test de fuente.
 *
 * Válvulas: sin la 082 los aprobados salen «sin dato (falta la 082)», sin la 078 el TP, sin la 072 la encuesta; sin la 081 la ventana
 * es de 90 días. Sin la 071 la lectura devuelve 'sin_migracion'.
 */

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

const CONSULTA_HAY_076 = `SELECT to_regclass('public.cursos_institucion') IS NOT NULL AS hay`
export const SIN_DATO_CURSOS = 'sin dato (falta la 076)'

/** L62-5 · Solo conteos, con la misma supresión de 1 a 4 que promete la nota de arriba. */
export interface ActividadDelInstituto {
  docentes: Conteo
  /** Mandadas dentro del período. */
  tareas: Conteo
  /** Abiertos hoy y cerrados dentro del período. */
  cursos: { abiertos: Conteo; cerrados: Conteo } | typeof SIN_DATO_CURSOS
}

export interface InformeDelInstituto {
  institucionId: number
  ventana: VentanaDelInforme
  hay082: boolean
  programas: MateriaDelInforme[]
  actividad?: ActividadDelInstituto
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
    const [tpDisponible, encuestaDisponible, hay082, hay076] = await Promise.all([
      hay(CONSULTA_HAY_078, 'tieneLa078ParaElInforme'),
      hay(CONSULTA_HAY_OPINIONES, 'tieneLa072ParaElInforme'),
      tieneLaTablaDeResultados(),
      hay(CONSULTA_HAY_076, 'tieneLa076ParaElInforme'),
    ])
    // Todas las lecturas van juntas en UNA transacción READ ONLY (como el script de CU1): la base misma rechaza cualquier escritura.
    const consultas = consultasDelInforme({ tp: tpDisponible, encuesta: encuestaDisponible, hay082, hay076, institucionId, ventana })
    const resultados = (await sql.transaction((txn) => consultas.map((c) => txn.query(c.texto, c.parametros)), { readOnly: true })) as unknown as Record<string, unknown>[][]
    const de = (nombre: string) => (resultados[consultas.findIndex((c) => c.nombre === nombre)] ?? []) as never[]
    const filas = de('piloto') as FilaDelPiloto[]
    const practicas = de('practicas') as { programa_id: number; practicas: number }[]
    const temas = de('temas') as (FilaDeTema & { programa_id: number })[]
    const aprobados = de('aprobados') as { programa_id: number; aprobe: number; no_aprobe: number; no_rendi: number }[]
    const nombres = de('nombres') as { id: number; nombre: string }[]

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
    const a = (de('actividad')[0] ?? {}) as { docentes?: number; tareas?: number; cursos_abiertos?: number; cursos_cerrados?: number }
    const contado = (n: number | undefined) => suprimir(Number(n ?? 0))
    const actividad: ActividadDelInstituto = {
      docentes: contado(a.docentes),
      tareas: contado(a.tareas),
      cursos: hay076 ? { abiertos: contado(a.cursos_abiertos), cerrados: contado(a.cursos_cerrados) } : SIN_DATO_CURSOS,
    }
    return { institucionId, ventana, hay082, programas, actividad }
  } catch (error) {
    if (esFaltaDeMigracion(error)) return 'sin_migracion'
    throw error
  }
}
