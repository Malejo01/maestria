import { diaArgentino, diasHastaElExamen, type DiaDelPlan, type MananaDelPlan } from '@/lib/autodidacta'
import { AUTODIDACTA as T } from '@/lib/textos'

/** CD3 · Cuántos temas se nombran en la línea de hoy antes del «y N más». */
export const TEMAS_EN_LA_LINEA_DE_HOY = 2

const MS_POR_DIA = 24 * 60 * 60 * 1000

/** Lo que el resumen de la materia sabe para armar la tarjeta (todo opcional: sin esos datos la tarjeta queda como antes). */
export interface DatosDeLaTarjeta {
  temasTotal: number
  bien: number
  hayResultados: boolean
  /** Temas con al menos una respuesta. */
  practicados?: number
  /** L58 (C694) · De los practicados, cuántos están en Bien (sin esto, `bien`). */
  bienPracticados?: number
  /** L58 (C694) · Solo hizo el diagnóstico. */
  soloDiagnostico?: boolean
  /** El día de hoy del plan (`plan[0]`), el mismo cálculo que «Para hoy» de la materia. */
  hoy?: Pick<DiaDelPlan, 'temas' | 'simulacro' | 'corto'> | null
  /** Cuándo fue el último resultado (ISO). */
  ultimaPractica?: string | null
  /** CI2 · Hizo una práctica o un simulacro hoy (día argentino). Sin este dato, la tarjeta queda como antes. */
  practicoHoy?: boolean
  /** CI2 · Qué toca mañana (`plan[1]`); null sin plan. */
  manana?: MananaDelPlan | null
  /** CJ7b · La materia no tiene pase vigente. Sin este dato, la tarjeta queda como antes. */
  sinPase?: boolean
  /** C457 · No quedan prácticas gratis en la materia. Sin este dato, la tarjeta queda como antes. */
  sinCupo?: boolean
  /** C457 · Ese cupo es el mensual del básico del instituto. */
  cupoDelMes?: boolean
  /** C462 · Para decir que el examen es hoy (ese día no hay plan). */
  fechaExamen?: string | null
}

export interface TarjetaDeMateria {
  /** «Hoy: Límites · Derivadas»; null sin plan (sin fecha, examen pasado o sin resultados). */
  lineaDeHoy: string | null
  /** «Practicar hoy» cuando hoy toca practicar y queda cupo (C457); en un día de simulacro, solo sin pase (C437). */
  puedePracticarHoy: boolean
  /** C457 · Hoy tocaba practicar y no queda cupo (la línea de hoy lo dice). */
  sinCupo?: boolean
  /** C535 · Con pase, hoy toca el simulacro de la semana del final: «Hacer el simulacro». */
  puedeHacerSimulacro?: boolean
  /** «Última práctica: hace 3 días» o «Todavía no practicaste». */
  ultima: string
  /** «Practicaste 12 de 103 temas» (+ «· 3 en Bien» con al menos el 25 % en Bien); null sin nada practicado. */
  progreso: string | null
}

/** Días enteros (en Argentina) entre `desde` y `ahora`; nunca negativo. */
export function diasDesde(desde: string, ahora: Date): number {
  const fecha = new Date(desde)
  if (Number.isNaN(fecha.getTime())) return 0
  const a = Date.parse(`${diaArgentino(fecha)}T00:00:00Z`)
  const b = Date.parse(`${diaArgentino(ahora)}T00:00:00Z`)
  return Math.max(0, Math.round((b - a) / MS_POR_DIA))
}

/** CI2 · «Mañana: B · C», «Mañana: simulacro» o «Mañana es el examen». `max` recorta los temas con «y N más» (la tarjeta). */
export function textoDeManana(manana: MananaDelPlan | null | undefined, max?: number, sinPase = false): string | null {
  if (!manana) return null
  // CJ7b · Sin pase el simulacro no se ofrece: no se promete para mañana.
  if (manana.tipo === 'simulacro') return sinPase ? T.paraHoyMananaRepasar : T.paraHoyMananaSimulacro
  if (manana.tipo === 'examen') return T.paraHoyMananaExamen
  const resto = max ? manana.temas.length - max : 0
  const temas = max && resto > 0 ? `${manana.temas.slice(0, max).join(' · ')} ${T.lista.masTemas(resto)}` : manana.temas.join(' · ')
  return T.paraHoyManana(temas)
}

/** La línea de hoy: los primeros temas del día y «y N más». Simulacro: «Hoy: simulacro». */
export function lineaDeHoy(hoy: DatosDeLaTarjeta['hoy'], sinPase = false): string | null {
  if (!hoy) return null
  // CK7a · Sin pase no se promete un simulacro hoy.
  if (hoy.simulacro) return sinPase ? T.lista.hoyRepasar : T.lista.hoySimulacro
  const temas = hoy.temas.filter(Boolean)
  if (temas.length === 0) return null
  const visibles = temas.slice(0, TEMAS_EN_LA_LINEA_DE_HOY).join(' · ')
  const resto = temas.length - TEMAS_EN_LA_LINEA_DE_HOY
  return T.lista.hoy(resto > 0 ? `${visibles} ${T.lista.masTemas(resto)}` : visibles)
}

/** CD8 · «Practicaste X de Y temas», más «· N en Bien» solo si los temas en Bien son al menos el 25 % de los practicados. */
function progresoDeLaTarjeta(datos: DatosDeLaTarjeta): string | null {
  if (datos.soloDiagnostico) return null
  const bien = datos.bienPracticados ?? datos.bien
  const practicados = Math.max(datos.practicados ?? 0, bien)
  if (practicados === 0) return null
  const base = T.lista.practicaste(practicados, datos.temasTotal)
  return bien > 0 && bien * 4 >= practicados ? `${base} · ${T.lista.enBien(bien)}` : base
}

/** Lo que dice la tarjeta de una materia en la lista de «Me preparo solo». */
export function tarjetaDeMateria(datos: DatosDeLaTarjeta, ahora: Date = new Date()): TarjetaDeMateria {
  // Sin resultados no hay plan de hoy a la vista: el camino es el diagnóstico, dentro de la materia (BY2: con prácticas alcanza).
  const conPlan = datos.hayResultados && datos.hoy
  // CI2: con una práctica o un simulacro de hoy, la tarjeta dice «Hoy: listo · Mañana: X» y no ofrece «Practicar hoy».
  const listo = Boolean(conPlan && datos.practicoHoy)
  // C457: sin cupo no se promete la práctica de mañana (que mañana es el examen sí se dice).
  const motivo = datos.cupoDelMes ? T.lista.sinCupoDelMes : T.lista.sinCupo
  const manana = datos.sinCupo && datos.manana?.tipo !== 'examen' ? null : textoDeManana(datos.manana, TEMAS_EN_LA_LINEA_DE_HOY, datos.sinPase)
  const lineaListo = [T.lista.hoyListo, manana, datos.sinCupo ? motivo : null].filter(Boolean).join(' · ')
  // L25-c (C437): sin pase, el día de simulacro lleva a repasar lo que hay que reforzar (C432).
  const tocaPracticar = Boolean(conPlan && !listo && (!datos.hoy!.simulacro || datos.sinPase) && datos.hoy!.temas.length > 0)
  const sinCupo = tocaPracticar && Boolean(datos.sinCupo)
  const esElExamen = Boolean(datos.fechaExamen) && diasHastaElExamen(ahora, datos.fechaExamen!) === 0
  // C535: `corto` es el plan de la semana del final.
  const tocaElSimulacro = Boolean(conPlan && !listo && datos.hoy!.simulacro && datos.hoy!.corto && datos.sinPase === false)
  return {
    lineaDeHoy: esElExamen ? T.lista.muchaSuerte : sinCupo ? motivo : listo ? lineaListo : conPlan ? lineaDeHoy(datos.hoy, datos.sinPase) : null,
    puedePracticarHoy: tocaPracticar && !sinCupo,
    ...(sinCupo ? { sinCupo: true } : {}),
    ...(tocaElSimulacro ? { puedeHacerSimulacro: true } : {}),
    ultima: datos.soloDiagnostico ? T.lista.hizoElDiagnostico : datos.hayResultados && datos.ultimaPractica ? T.lista.ultimaPractica(T.lista.hace(diasDesde(datos.ultimaPractica, ahora))) : T.lista.todaviaNoPracticaste,
    progreso: datos.hayResultados ? progresoDeLaTarjeta(datos) : null,
  }
}
