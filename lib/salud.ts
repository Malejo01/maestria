/**
 * Ronda Y · Y1 — La salud del sistema (puro): tasas de las generaciones y las
 * alertas para la campanita del admin.
 *
 *   - Más del 10 % de las generaciones de la última hora fallaron (con al
 *     menos 5: una sola fallida de una no es un incendio).
 *   - Un pago para revisar: Mercado Pago cobró un monto distinto del pedido, o
 *     el pago quedó pendiente con un pago de Mercado Pago ya asociado.
 */
import { ADMIN } from '@/lib/textos'

export const UMBRAL_DE_FALLAS = 0.1
export const MINIMO_PARA_ALERTAR = 5
/** Una generación "pendiente" hace más de esto se cuenta como fallida (se colgó). */
export const MINUTOS_COLGADA = 10
/** C532: el LIMIT de cada lectura de «Para atender». Al llegar, el número dice «o más». */
export const TOPE_PAGOS_A_REVISAR = 20
export const TOPE_PAGOS_PARA_DEVOLVER = 50
export const TOPE_LOTES_SIN_TERMINAR = 50

export interface CuentaDeGeneraciones {
  total: number
  fallidas: number
  /** null sin la 049. */
  crudas: number | null
  descartadas: number | null
  /** C526: la consulta falló porque faltan las columnas de la 049. */
  sin049?: boolean
}

/** Una proporción, o null si no hay sobre qué calcularla. */
export function tasa(parte: number | null, total: number | null): number | null {
  if (parte === null || total === null || !Number.isFinite(parte) || !Number.isFinite(total) || total <= 0) return null
  return parte / total
}

export function resumenDeGeneraciones(g: CuentaDeGeneraciones): { tasaDeFallas: number | null; tasaDeDescarte: number | null } {
  return { tasaDeFallas: tasa(g.fallidas, g.total), tasaDeDescarte: tasa(g.descartadas, g.crudas) }
}

export function fallanDemasiado(g: CuentaDeGeneraciones): boolean {
  const t = tasa(g.fallidas, g.total)
  return g.total >= MINIMO_PARA_ALERTAR && t !== null && t > UMBRAL_DE_FALLAS
}

export interface PagoARevisar {
  id: number
  docente: string
  monto: number
  motivo: 'montoDistinto' | 'monedaDistinta' | 'montoDesconocido' | 'falloAlAcreditar' | 'pendienteEnMercadoPago' | 'vencido'
  /** Desde cuándo está así (ISO). */
  desde: string
}

/** Un pago cobrado sin cuenta a la que acreditar y todavía sin devolver. */
export interface PagoParaDevolver {
  id: number
  docente: string
  monto: number
  mpPaymentId: string | null
  /** Cuándo cambió por última vez (ISO): con eso se fecha su alerta. */
  desde?: string
}

export interface AlertaDelSistema {
  clave: string
  tipo: 'generaciones' | 'pago'
  fecha: string
  pagoId?: number
  fallidas?: number
  total?: number
  docente?: string
  monto?: number
  motivo?: PagoARevisar['motivo'] | 'paraDevolver'
}

/** La hora (UTC) truncada: la alerta de generaciones es una por hora. */
const horaDe = (ahora: Date) => `${ahora.toISOString().slice(0, 13)}:00:00.000Z`

export function alertasDelSistema(e: {
  ultimaHora: CuentaDeGeneraciones
  pagos: readonly PagoARevisar[]
  paraDevolver?: readonly PagoParaDevolver[]
  ahora: Date
}): AlertaDelSistema[] {
  const alertas: AlertaDelSistema[] = []
  if (fallanDemasiado(e.ultimaHora)) {
    const hora = horaDe(e.ahora)
    alertas.push({ clave: `alerta-generaciones|${hora}`, tipo: 'generaciones', fecha: hora, fallidas: e.ultimaHora.fallidas, total: e.ultimaHora.total })
  }
  for (const p of e.paraDevolver ?? []) {
    alertas.push({ clave: `alerta-devolver|${p.id}`, tipo: 'pago', fecha: p.desde ?? horaDe(e.ahora), pagoId: p.id, docente: p.docente, monto: p.monto, motivo: 'paraDevolver' })
  }
  for (const p of e.pagos) {
    alertas.push({ clave: `alerta-pago|${p.id}`, tipo: 'pago', fecha: p.desde, pagoId: p.id, docente: p.docente, monto: p.monto, motivo: p.motivo })
  }
  return alertas
}

export interface LotesSinTerminar {
  cuantos: number
  /** Los programas de esos lotes, sin repetir, del más reciente al más viejo. `clave` es la de /admin/programas/<clave>. */
  programas: { clave: string; nombre: string }[]
}

/** C524: lo que la portada del admin mira. `null`: no se pudo leer. */
export interface ParaAtender {
  devolver: number | null
  revisar: number | null
  pedidos: number | null
  lotes: LotesSinTerminar | null
  respaldoSinConfigurar: boolean | null
}

export interface CosaParaAtender {
  clave: 'devolver' | 'revisar' | 'pedidos' | 'lotes' | 'respaldo'
  texto: string
  href: string
}

export function cosasParaAtender(p: ParaAtender): { cosas: CosaParaAtender[]; sinRevisar: string[] } {
  const T = ADMIN.paraAtender
  const cosas: CosaParaAtender[] = []
  if (p.devolver) cosas.push({ clave: 'devolver', texto: T.devolver(p.devolver, p.devolver >= TOPE_PAGOS_PARA_DEVOLVER), href: '/admin/planes#para-devolver' })
  if (p.revisar) cosas.push({ clave: 'revisar', texto: T.revisar(p.revisar, p.revisar >= TOPE_PAGOS_A_REVISAR), href: '/admin/salud#salud-pagos' })
  if (p.pedidos) cosas.push({ clave: 'pedidos', texto: T.pedidos(p.pedidos), href: '/admin/programas' })
  if (p.lotes?.cuantos) {
    const [unico, ...otros] = p.lotes.programas
    cosas.push({ clave: 'lotes', texto: T.lotes(p.lotes.cuantos, p.lotes.cuantos >= TOPE_LOTES_SIN_TERMINAR), href: unico && otros.length === 0 ? `/admin/programas/${unico.clave}` : '/admin/programas' })
  }
  if (p.respaldoSinConfigurar) cosas.push({ clave: 'respaldo', texto: T.respaldo, href: '/admin/salud#salud-respaldo' })
  const claves = ['devolver', 'revisar', 'pedidos', 'lotes', 'respaldoSinConfigurar'] as const
  const nombres = { devolver: T.nombres.devolver, revisar: T.nombres.revisar, pedidos: T.nombres.pedidos, lotes: T.nombres.lotes, respaldoSinConfigurar: T.nombres.respaldo }
  return { cosas, sinRevisar: claves.filter((k) => p[k] === null).map((k) => nombres[k]) }
}

/** "12,5 %" — para mostrar una tasa. */
export function porcentaje(t: number | null): string | null {
  if (t === null) return null
  return `${(Math.round(t * 1000) / 10).toLocaleString('es-AR')} %`
}
