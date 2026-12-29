import { diasHastaElExamen, examenYaPaso } from '@/lib/autodidacta'
import { precioConDescuento } from '@/lib/codigos-descuento'
import { diaIsoAR } from '@/lib/fecha-ar'
import { turnoVigenteOProximo, type TipoDeTurno, type TurnoDelCalendario } from '@/lib/instituciones-calendario'
import { montoDe } from '@/lib/planes'

/**
 * COM4c · Los tres pases del instituto (puro): el alcance, el precio y qué se ofrece. Sin base ni reloj (`hoy` llega de afuera).
 *
 * Los tres son `plan = 'pase_alumno'` con un `alcance` aparte (C279): una materia por mesa, todas las materias de esa mesa y
 * todas las materias de todo el cuatrimestre. Los precios salen SOLO de las variables de entorno; sin la variable, ese pase no se ofrece.
 */

export type AlcanceDelPase = 'mesa_materia' | 'mesa_todas' | 'cuatrimestral'

export const ALCANCES_DEL_PASE: readonly AlcanceDelPase[] = ['mesa_materia', 'mesa_todas', 'cuatrimestral']

/** La variable de entorno con el precio de lista de cada pase. */
export const VARIABLE_DEL_PRECIO: Record<AlcanceDelPase, string> = {
  mesa_materia: 'MAESTRIA_PRECIO_PASE_MESA_MATERIA',
  mesa_todas: 'MAESTRIA_PRECIO_PASE_MESA_TODAS',
  cuatrimestral: 'MAESTRIA_PRECIO_PASE_CUATRIMESTRAL',
}

type Entorno = Record<string, string | undefined>

/** Lo que llega del cuerpo o de la URL, o null si no es uno de los tres. */
export function alcanceDelPase(valor: unknown): AlcanceDelPase | null {
  return ALCANCES_DEL_PASE.includes(valor as AlcanceDelPase) ? (valor as AlcanceDelPase) : null
}

/** Los dos que valen para todas las materias de la persona en el instituto (los de la tabla `pases_del_instituto`, 081). */
export function esAlcanceDeTodas(alcance: AlcanceDelPase): boolean {
  return alcance !== 'mesa_materia'
}

/** De qué turno del calendario toma la fecha límite: la mesa para los dos de mesa, el cuatrimestre para el cuatrimestral. */
export function tipoDeTurnoDelAlcance(alcance: AlcanceDelPase): TipoDeTurno {
  return alcance === 'cuatrimestral' ? 'cuatrimestre' : 'mesa'
}

/** El precio de lista de ese pase, o null si falta la variable (y entonces no se ofrece). */
export function precioDelPase(alcance: AlcanceDelPase, env: Entorno = process.env): number | null {
  return montoDe(env, VARIABLE_DEL_PRECIO[alcance])
}

export interface OfertaDelPase {
  alcance: AlcanceDelPase
  montoLista: number
  /** Con el beneficio del instituto, si hay. */
  monto: number
  /** El porcentaje del beneficio aplicado, o null. */
  descuentoInstituto: number | null
  /** El nombre del turno del calendario, como está hoy. */
  turno: string
  /** El día límite, AAAA-MM-DD. */
  hasta: string
}

/**
 * Qué pases se ofrecen en una materia del instituto: nada durante el piloto (COM4a) ni con un pase vigente; después, cada alcance
 * con precio Y con turno en el calendario. L48-1 (I1): y, como el pase de la materia (H1, H2), ninguno desde el día siguiente al
 * examen de la materia (hora de Argentina). Es solo la oferta: pagar por la dirección del pago sigue andando. `descuentoInstituto` es el de COM3 (`descuentoDelInstituto`), que llama quien conoce el entorno.
 */
export function ofertasDelInstituto(params: {
  env: Entorno
  calendario: readonly TurnoDelCalendario[]
  hoy: Date
  piloto: boolean
  paseVigente: boolean
  descuentoInstituto?: number | null
  /** La fecha de examen de la materia, AAAA-MM-DD, o null sin fecha. */
  fechaExamen?: string | null
}): OfertaDelPase[] {
  if (params.piloto || params.paseVigente) return []
  if (params.fechaExamen && examenYaPaso(diasHastaElExamen(params.hoy, params.fechaExamen))) return []
  const dia = diaIsoAR(params.hoy)
  const descuento = params.descuentoInstituto && params.descuentoInstituto > 0 ? params.descuentoInstituto : null
  const ofertas: OfertaDelPase[] = []
  for (const alcance of ALCANCES_DEL_PASE) {
    const lista = precioDelPase(alcance, params.env)
    if (lista === null) continue
    const turno = turnoVigenteOProximo(params.calendario, tipoDeTurnoDelAlcance(alcance), dia)
    if (!turno) continue
    ofertas.push({
      alcance,
      montoLista: lista,
      monto: descuento ? precioConDescuento(lista, descuento) : lista,
      descuentoInstituto: descuento,
      turno: turno.nombre,
      hasta: turno.hasta,
    })
  }
  return ofertas
}
