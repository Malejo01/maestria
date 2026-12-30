import { createHmac, timingSafeEqual } from 'node:crypto'
import { DIAS_MENSUAL, DIAS_PASE, linkDePago, normalizarNivel, precioMensual, precioPase, sumarDias, type NivelPlan } from './planes'
import { esIdDeLaBase } from './id-valido'
import { linkDeWhatsApp, precioAula } from './precios'
import { precioConDescuento, type QueSePaga, type ResultadoDelCodigo } from './codigos-descuento'
import { fechaCompletaDeDiaAR } from './fecha-ar'
import { hayPaseALaVenta, paseHastaPara } from './autodidacta'
import { alcanceDelPase, precioDelPase, type AlcanceDelPase } from './pases-del-instituto'
import { PASES_DEL_INSTITUTO } from './textos'

/**
 * Ronda T · C2 — El cobro desde la app (puro).
 *
 * El monto lo calcula SIEMPRE el servidor con esto: la lista sale de las
 * variables de entorno (lib/planes.ts, lib/precios.ts) y el descuento del
 * código (C1). Nada del cuerpo de la request entra al monto.
 */
type Entorno = Record<string, string | undefined>

export type PlanAPagar = 'particular' | 'aula' | 'pase_alumno'
export type FormaAPagar = 'mensual' | 'pase'

export interface PedidoDePago {
  plan: PlanAPagar
  forma: FormaAPagar
  /** Particular: el nivel (1 a 5). Aula: los cursos. Pase de alumno: 1. */
  cantidad: number
  /** E2 · Pase de alumno: la materia personal a la que se le acredita. */
  materia?: number
  /** COM4c · Cuál de los tres pases del instituto. Sin él, el pase de siempre. */
  alcance?: AlcanceDelPase
}

export interface Cobro {
  pedido: PedidoDePago
  montoLista: number
  monto: number
  /** Cuántos días acredita. */
  dias: number
  /** Lo que se lee en Mercado Pago y en el resumen: "Plan Particular · 1 bloque · mes". */
  descripcion: string
  /** COM3 · El porcentaje del beneficio del instituto, solo si fue el descuento que ganó; si no, null. */
  descuentoInstituto: number | null
  /** COM4c · El pase del instituto: cuál, de qué turno y hasta qué día (AAAA-MM-DD). `hasta` falta si no hay turno (una materia por mesa sin calendario). */
  alcance?: AlcanceDelPase
  turno?: string
  hasta?: string
  /** El último día del pase del alumno (AAAA-MM-DD): el que se lee antes de pagar y el que se acredita. */
  paseHasta?: string
}

/**
 * ux77 · La única regla de «se puede pagar»: con checkout, con el link fijo (solo el plan particular) o escribiendo por
 * WhatsApp. Sin ninguno no se ofrece «Sacar el pase» ni «Pagar un curso».
 */
export function sePuedePagar(pedido: Pick<PedidoDePago, 'plan' | 'forma' | 'cantidad'>, env: Entorno = process.env): boolean {
  if (env.MERCADOPAGO_ACCESS_TOKEN?.trim()) return true
  if (pedido.plan === 'particular' && linkDePago(pedido.forma, pedido.cantidad as NivelPlan, env)) return true
  return linkDeWhatsApp('', env) !== null
}

/**
 * ¿Se vende un pase de «Me preparo solo»? Con alguna forma de pagarlo y con precio, o con `ofertas` del instituto de la materia
 * (`leerMateriaPersonal`, que ya mira sus precios y su calendario).
 */
export function seVendeElPase(ofertas: readonly unknown[] = [], env: Entorno = process.env): boolean {
  const pedido: PedidoDePago = { plan: 'pase_alumno', forma: 'pase', cantidad: 1 }
  return sePuedePagar(pedido, env) && hayPaseALaVenta(precioDeLista(pedido, env), ofertas)
}

const nombreDelPedido = (p: PedidoDePago) => {
  if (p.plan === 'aula') return `Plan Aula · ${p.cantidad === 1 ? '1 curso' : `${p.cantidad} cursos`}`
  if (p.plan === 'pase_alumno') return 'Pase por materia'
  return `Plan Particular · ${p.cantidad === 5 ? 'tope' : p.cantidad === 1 ? '1 bloque' : `${p.cantidad} bloques`}`
}

/** Valida y normaliza lo que se pide pagar (del cuerpo). null si no tiene sentido. */
export function leerPedido(cuerpo: unknown): PedidoDePago | null {
  const c = (cuerpo ?? {}) as { plan?: unknown; forma?: unknown; cantidad?: unknown; materia?: unknown; alcance?: unknown }
  // COM4c: un alcance que no es uno de los tres (o que viene donde no va) invalida el pedido; ausente es el pase de siempre.
  const hayAlcance = c.alcance !== undefined && c.alcance !== null
  const alcance = alcanceDelPase(c.alcance)
  if (hayAlcance && (!alcance || c.plan !== 'pase_alumno')) return null
  const plan = c.plan === 'particular' || c.plan === 'aula' || c.plan === 'pase_alumno' ? c.plan : null
  const forma = c.forma === 'mensual' || c.forma === 'pase' ? c.forma : null
  const cantidad = Number(c.cantidad ?? 1)
  if (!plan || !forma || !Number.isInteger(cantidad) || cantidad < 1) return null
  if (plan === 'particular' && (normalizarNivel(cantidad) === null || cantidad === 0)) return null
  if (plan === 'aula' && (cantidad > 50 || forma !== 'mensual')) return null
  if (plan === 'pase_alumno') {
    // E2: el pase es de una materia personal; sin ella no hay a qué acreditarlo.
    const materia = Number(c.materia)
    // LS360: un id fuera de int4 (`?materia=99999999999`) no puede ser de ninguna materia.
    if (cantidad !== 1 || forma !== 'pase' || !esIdDeLaBase(materia)) return null
    return { plan, forma, cantidad, materia, ...(alcance ? { alcance } : {}) }
  }
  return { plan, forma, cantidad }
}

/** L52 (C628b) · El link para armar de nuevo el mismo pedido, o null si con esos datos ya no se puede. */
export function linkDeReintento(cuerpo: unknown): string | null {
  const pedido = leerPedido(cuerpo)
  if (!pedido) return null
  const consulta = Object.entries(pedido).map(([clave, valor]) => [clave, String(valor)])
  return `/precios/pagar?${new URLSearchParams(consulta)}`
}

/** El precio de lista de un pedido, o null si falta la variable de entorno. */
export function precioDeLista(p: PedidoDePago, env: Entorno = process.env): number | null {
  if (p.plan === 'particular') {
    const nivel = p.cantidad as NivelPlan
    return p.forma === 'mensual' ? precioMensual(nivel, env) : precioPase(nivel, env)
  }
  if (p.plan === 'aula') return precioAula(p.cantidad, env)
  // COM4c: cada pase del instituto tiene su variable; sin ella no hay precio (y no se ofrece).
  if (p.alcance) return precioDelPase(p.alcance, env)
  const crudo = env.MAESTRIA_PRECIO_PASE_ALUMNO?.trim()
  const monto = crudo ? Number(crudo) : NaN
  return Number.isFinite(monto) && monto > 0 ? monto : null
}

/** Qué se paga, para validar el código contra eso. */
export function queSePaga(p: PedidoDePago): QueSePaga {
  return { plan: p.plan, forma: p.forma }
}

/**
 * COM3 · El descuento automático del instituto: un entero de 1 a 99 en `MAESTRIA_DESCUENTO_INSTITUTO_PCT`. Vacía, 0, 100 o más,
 * con decimales o con letras: sin descuento (el 100 % abriría el canje sin un código que lo limite).
 */
export function descuentoDelInstituto(env: Entorno = process.env): number | null {
  const crudo = env.MAESTRIA_DESCUENTO_INSTITUTO_PCT?.trim()
  if (!crudo || !/^\d{1,2}$/.test(crudo)) return null
  const pct = Number(crudo)
  return pct >= 1 && pct <= 99 ? pct : null
}

/** COM3 · El descuento del instituto y el del código no se suman: queda el mayor. Con el mismo porcentaje, el instituto (el código no se gasta). */
export function mejorDescuento(d: { instituto: number | null; codigo: number | null }): { fuente: 'instituto' | 'codigo' | null; porcentaje: number } {
  const instituto = d.instituto !== null && d.instituto > 0 ? d.instituto : null
  const codigo = d.codigo !== null && d.codigo > 0 ? d.codigo : null
  if (instituto !== null && (codigo === null || instituto >= codigo)) return { fuente: 'instituto', porcentaje: instituto }
  if (codigo !== null) return { fuente: 'codigo', porcentaje: codigo }
  return { fuente: null, porcentaje: 0 }
}

/**
 * El cobro: lista, descuento y días. null si no hay precio cargado. Con un
 * código rechazado, quien llama decide (el resumen lo muestra y no lo aplica).
 * COM3: `descuentoInstituto` lo decide el servidor a partir de la materia (nunca del cuerpo) y solo cuenta en el pase de una materia.
 */
export function armarCobro(
  p: PedidoDePago,
  codigo: ResultadoDelCodigo | null,
  env: Entorno = process.env,
  opciones: { descuentoInstituto?: number | null; turno?: { nombre: string; hasta: string } | null; fechaExamen?: string | null; hoy?: Date } = {},
): Cobro | null {
  const lista = precioDeLista(p, env)
  if (lista === null) return null
  const mejor = mejorDescuento({
    instituto: p.plan === 'pase_alumno' ? (opciones.descuentoInstituto ?? null) : null,
    codigo: codigo?.ok ? codigo.porcentaje : null,
  })
  const monto = mejor.fuente ? precioConDescuento(lista, mejor.porcentaje) : lista
  // El pase de alumno dura hasta el examen + 7 (E2, lib/autodidacta.ts): no son días fijos.
  const dias = p.plan === 'pase_alumno' ? 0 : p.forma === 'mensual' ? DIAS_MENSUAL : DIAS_PASE
  // E13: lo que se lee es la fecha calculada: la del turno o, sin turno, examen + 7 (sin fecha de examen, hoy + 7).
  const turno = p.alcance ? (opciones.turno ?? null) : null
  // La misma fecha que se lee se guarda en el pago y es la que se acredita.
  const paseHasta = p.plan === 'pase_alumno' ? (turno?.hasta ?? paseHastaPara(opciones.fechaExamen ?? null, opciones.hoy ?? new Date())) : null
  const duracion = paseHasta ? `hasta el ${fechaCompletaDeDiaAR(paseHasta)}` : p.forma === 'mensual' ? 'mes' : 'pase de 90 días'
  return {
    pedido: p,
    montoLista: lista,
    monto,
    dias,
    descripcion: p.alcance
      ? PASES_DEL_INSTITUTO.descripcionDelCobro(PASES_DEL_INSTITUTO.nombres[p.alcance], fechaCompletaDeDiaAR(paseHasta!))
      : `${nombreDelPedido(p)} · ${duracion}`,
    descuentoInstituto: mejor.fuente === 'instituto' ? mejor.porcentaje : null,
    ...(p.alcance ? { alcance: p.alcance } : {}),
    ...(turno ? { turno: turno.nombre, hasta: turno.hasta } : {}),
    ...(paseHasta ? { paseHasta } : {}),
  }
}

/**
 * El nuevo vencimiento: suma los días desde el vencimiento actual si todavía
 * está vigente (no se pierde lo que quedaba); si no, desde ahora.
 */
export function nuevoVencimiento(venceActual: Date | string | null | undefined, dias: number, ahora: Date): Date {
  const actual = venceActual ? new Date(venceActual) : null
  const desde = actual && !Number.isNaN(actual.getTime()) && actual.getTime() > ahora.getTime() ? actual : ahora
  return sumarDias(desde, dias)
}

/**
 * La firma del webhook de Mercado Pago (`x-signature: ts=…,v1=…`): HMAC
 * SHA-256, con la clave secreta, del manifiesto
 * `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`. Comparación en tiempo
 * constante. Sin secreto, sin firma o con una firma que no coincide: false.
 */
export function firmaValida(params: {
  firma: string | null
  requestId: string | null
  dataId: string | null
  secreto: string | undefined
}): boolean {
  if (!params.secreto || !params.firma || !params.dataId) return false
  const partes = Object.fromEntries(
    params.firma.split(',').map((p) => {
      const [k, ...v] = p.split('=')
      return [k.trim(), v.join('=').trim()]
    }),
  ) as { ts?: string; v1?: string }
  if (!partes.ts || !partes.v1) return false
  // Mercado Pago manda el id en minúsculas si es alfanumérico.
  const id = /^[a-z0-9]+$/i.test(params.dataId) ? params.dataId.toLowerCase() : params.dataId
  const manifiesto = `id:${id};${params.requestId ? `request-id:${params.requestId};` : ''}ts:${partes.ts};`
  const esperado = createHmac('sha256', params.secreto).update(manifiesto).digest('hex')
  const a = Buffer.from(esperado, 'hex')
  const b = Buffer.from(partes.v1, 'hex')
  return a.length === b.length && timingSafeEqual(a, b)
}

/** L40-b (H3) · Cuántos días hay para pagar una preferencia de Mercado Pago. El único lugar donde está el 7. */
export const DIAS_PARA_PAGAR = 7

/**
 * L40-b · Si un pago pendiente se MUESTRA como vencido (no se escribe nada). Con `revisar` no vence: Mercado Pago ya lo cobró y
 * falta acreditarlo o devolverlo.
 */
export function pagoVencido(pago: { estado: string; creadoEl?: string | Date | null; revisar?: unknown }, ahora: Date): boolean {
  if (pago.estado !== 'pendiente' || pago.revisar || !pago.creadoEl) return false
  return ahora.getTime() - new Date(pago.creadoEl).getTime() > DIAS_PARA_PAGAR * 86_400_000
}

/** El estado de Mercado Pago, en el nuestro. */
export function estadoDelPago(status: unknown): 'aprobado' | 'rechazado' | 'cancelado' | 'pendiente' {
  if (status === 'approved') return 'aprobado'
  if (status === 'rejected') return 'rechazado'
  if (status === 'cancelled' || status === 'refunded' || status === 'charged_back') return 'cancelado'
  return 'pendiente'
}
