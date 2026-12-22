import { MIME_DOC, MIME_DOCX, MIME_PDF, normalizarMimeDePrograma } from '@/lib/lectura-programa'
import { fechaConCeroYAnioAR } from '@/lib/fecha-ar'
import { nombreDePersonaLimpio } from '@/lib/texto-de-campo'
import { PEDIR_MATERIA as T } from '@/lib/textos'

/**
 * BW1b · Pedir una materia: la parte pura (sin base ni red). Valida lo que llega del formulario, arma la marca que se guarda
 * en el `jsonb` `perfil` del borrador y el mail a los admins. Los topes y la lectura viven en `pedido-de-materia-server.ts`.
 */

/** La clave dentro de `programas_compartidos.perfil`. Quien copia el `perfil` a la materia de un alumno la tiene que sacar. */
export const CLAVE_DEL_PEDIDO = 'pedidoDeAlumno'

/** Topes por día (ventana de 24 h) de los pedidos que quedaron guardados. */
export const PEDIDOS_POR_INVITADO_POR_DIA = 3
export const PEDIDOS_POR_INSTITUTO_POR_DIA = 10
/** 4 MB y no los 5 de /admin/programas: Vercel corta el cuerpo de una función en 4,5 MB con un 413 sin JSON, y el alumno vería un error genérico. */
export const PESO_MAXIMO_DEL_PEDIDO = 4 * 1024 * 1024

export const LARGO_MAXIMO_DEL_NOMBRE_DE_MATERIA = 120
export const LARGO_MAXIMO_DEL_EMAIL = 254
export const ANIO_MAXIMO = 8
/** COM8a (C294) · Cuántos días vive el email de un aviso sin publicar: pasados, el barrido del cron lo borra. */
export const DIAS_QUE_VIVE_EL_EMAIL = 90

export interface PedidoValido {
  nombre: string
  anio: number
  carrera: string
  email: string | null
  /** COM8a (C295): tildó «Avisame por mail cuando esté lista». Solo vale con un email escrito; sin la casilla el email no se guarda en ningún lado. */
  avisame: boolean
}

export type ResultadoDeValidar = { ok: true; pedido: PedidoValido } | { ok: false; error: string }

const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/

/** `carreras`: las del instituto. Con una sola, esa es la carrera; con varias, la elegida tiene que ser una de ellas. */
/** Lo que manda el formulario para la casilla: `true`, `'true'`, `'1'` u `'on'`. Todo lo demás es sin tildar. */
export const casillaTildada = (v: unknown): boolean => v === true || (typeof v === 'string' && ['true', '1', 'on'].includes(v.trim().toLowerCase()))

export function validarPedido(entrada: { nombre?: unknown; anio?: unknown; carrera?: unknown; email?: unknown; avisame?: unknown }, carreras: readonly string[]): ResultadoDeValidar {
  const nombre = nombreDePersonaLimpio(entrada.nombre, LARGO_MAXIMO_DEL_NOMBRE_DE_MATERIA)
  if (nombre.length < 2) return { ok: false, error: T.errores.faltaNombre }

  const anio = typeof entrada.anio === 'string' && /^\d{1,2}$/.test(entrada.anio.trim()) ? Number(entrada.anio.trim()) : typeof entrada.anio === 'number' ? entrada.anio : NaN
  if (!Number.isInteger(anio) || anio < 1 || anio > ANIO_MAXIMO) return { ok: false, error: T.errores.faltaAnio }

  let carrera = ''
  if (carreras.length === 1) carrera = carreras[0]
  else if (carreras.length > 1) {
    const pedida = typeof entrada.carrera === 'string' ? entrada.carrera.trim() : ''
    if (!carreras.includes(pedida)) return { ok: false, error: T.errores.faltaCarrera }
    carrera = pedida
  }

  const crudo = typeof entrada.email === 'string' ? entrada.email.trim() : ''
  if (crudo && (crudo.length > LARGO_MAXIMO_DEL_EMAIL || !EMAIL.test(crudo))) return { ok: false, error: T.errores.emailInvalido }
  const avisame = casillaTildada(entrada.avisame)
  if (avisame && !crudo) return { ok: false, error: T.errores.avisameSinEmail }
  return { ok: true, pedido: { nombre, anio, carrera, email: crudo ? crudo.toLowerCase() : null, avisame } }
}

/** PDF o Word, por extensión y tipo (la misma normalización que usa la lectura de /admin/programas). */
export function esArchivoDePedido(nombre: string, tipo: string): boolean {
  const mime = normalizarMimeDePrograma(nombre, tipo)
  return mime === MIME_PDF || mime === MIME_DOC || mime === MIME_DOCX
}

export interface MarcaDelPedido {
  fecha: string
  anio: number
  carrera: string
  nombre: string
  /** Solo en los pedidos de antes de la 083 (y sin ella): con la 083 el email va a `avisos_de_pedido`, si hay casilla, y no a la marca. */
  email?: string | null
  /** Quién lo pidió (id del invitado o de la cuenta): sirve para contar el tope diario. */
  invitadoId: string
}

/**
 * Lo que se guarda en `perfil.pedidoDeAlumno`. `fecha` es ISO. `conLa083` (C294): el email NO va a la marca, aunque lo haya escrito;
 * si hay casilla va a `avisos_de_pedido` y si no, no se guarda en ningún lado. Sin la 083 la marca es la de siempre.
 */
export function armarMarca(pedido: PedidoValido, invitadoId: string, ahora: Date, conLa083 = false): MarcaDelPedido {
  const base = { fecha: ahora.toISOString(), anio: pedido.anio, carrera: pedido.carrera, nombre: pedido.nombre }
  return conLa083 ? { ...base, invitadoId } : { ...base, email: pedido.email, invitadoId }
}

/** El email que se guarda en `avisos_de_pedido`: solo con la casilla tildada y un email escrito (C295); si no, null. */
export const emailParaElAviso = (pedido: PedidoValido): string | null => (pedido.avisame && pedido.email ? pedido.email : null)

/** 21/12/2026, en el día argentino ('' si la fecha no se entiende). */
export function fechaCorta(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : fechaConCeroYAnioAR(d)
}

/** La marca de la lista de /admin/programas, a partir del `perfil` guardado; null si el borrador no es un pedido. */
export function leerMarca(perfil: unknown): { fecha: string; anio: number | null } | null {
  const m = (perfil as Record<string, unknown> | null)?.[CLAVE_DEL_PEDIDO] as Record<string, unknown> | undefined
  if (!m || typeof m !== 'object' || typeof m.fecha !== 'string') return null
  const anio = typeof m.anio === 'number' && Number.isFinite(m.anio) ? m.anio : null
  return { fecha: m.fecha, anio }
}

/** El perfil sin la marca del pedido (el email y el id del alumno no pasan a la materia de otro alumno). */
export function sinMarcaDelPedido<P extends Record<string, unknown>>(perfil: P | null | undefined): Omit<P, typeof CLAVE_DEL_PEDIDO> | Record<string, never> {
  if (!perfil) return {}
  const { [CLAVE_DEL_PEDIDO]: _marca, ...resto } = perfil
  void _marca
  return resto
}

/**
 * DA1 (C223) · La definición pura de lo que hace el UPDATE de `cambiarEstado` al publicar (el SQL es el que vale, porque corre sobre
 * el perfil vigente y no pisa una edición concurrente): la marca pierde `email`, `nombre` e `invitadoId` y deja lo demás. Si había
 * `invitadoId` queda `invitadoHash = md5(invitadoId)` (`hash`), que no identifica a nadie pero deja contar el tope diario y, desde DB1 (C227), que quien lo pidió reconozca su materia ya publicada (`md5(viewer.id)` contra el hash).
 * Devuelve null si no hay nada que cambiar (sin marca, o ya reducida).
 */
export function marcaAlPublicar(perfil: Record<string, unknown> | null | undefined, hash: (id: string) => string = (id) => id): Record<string, unknown> | null {
  const m = perfil?.[CLAVE_DEL_PEDIDO]
  if (!perfil || !m || typeof m !== 'object' || Array.isArray(m)) return null
  const { email, nombre, invitadoId, ...resto } = m as Record<string, unknown>
  if (email === undefined && nombre === undefined && invitadoId === undefined) return null
  const reducida: Record<string, unknown> = { ...resto }
  if (typeof invitadoId === 'string') reducida.invitadoHash = hash(invitadoId)
  return { ...perfil, [CLAVE_DEL_PEDIDO]: reducida }
}

const escapar = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
/** Un asunto es una línea: se quitan los saltos de lo que escribió el alumno. */
const unaLinea = (v: string) => v.replace(/[\r\n\u2028\u2029]+/g, ' ').trim()

/** El HTML de los dos mails (el pedido a los admins y el aviso a quien pidió): los mismos colores y la misma estructura. */
function htmlDelMail(parrafos: string[], url: string, boton: string, pie?: string): string {
  const p = (x: string) => `<p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#1f2933">${escapar(x)}</p>`
  const htmlDelPie = pie ? `\n<p style="margin:0;font-size:13px;line-height:1.5;color:#1f2933">${escapar(pie)}</p>` : ''
  return `<!doctype html>
<html lang="es"><body style="margin:0;padding:24px;background:#ffffff;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif">
<div style="max-width:520px;margin:0 auto">
${parrafos.map(p).join('\n')}
<p style="margin:22px 0"><a href="${escapar(url)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#1f2933;color:#ffffff;font-size:16px;font-weight:700;text-decoration:none">${escapar(boton)}</a></p>${htmlDelPie}
</div></body></html>`
}

export function armarMailDelPedido(datos: { instituto: string; marca: MarcaDelPedido; url: string }): { asunto: string; texto: string; html: string } {
  const { instituto, marca, url } = datos
  const M = T.mail
  const materia = unaLinea(marca.nombre)
  const carrera = unaLinea(marca.carrera)
  const cuerpo = M.cuerpo(unaLinea(instituto), fechaCorta(marca.fecha), Boolean(marca.email))
  const lineas = [cuerpo, materia, [marca.anio ? T.anioDe(marca.anio) : M.sinAnio, carrera].filter(Boolean).join(' · ')]
  const texto = [...lineas, '', `${M.boton}: ${url}`].join('\n')
  return { asunto: M.asunto(materia, marca.anio ? T.anioDe(marca.anio) : M.sinAnio, carrera || undefined), texto, html: htmlDelMail(lineas, url, M.boton) }
}

/**
 * COM8b (C296) · El mail a quien pidió la materia, cuando se publica: una línea, el botón al portal y el pie. Sin el nombre de la
 * persona, sin link personal y sin seguimiento. El nombre de la materia y del instituto se escapan en el HTML y van en una sola línea.
 */
export function armarMailDeMateriaPublicada(datos: { materia: string; instituto: string; url: string }): { asunto: string; texto: string; html: string } {
  const M = T.mailPublicada
  const materia = unaLinea(datos.materia)
  const linea = M.cuerpo(materia, unaLinea(datos.instituto))
  return {
    asunto: M.asunto(materia),
    texto: [linea, '', `${M.boton}: ${datos.url}`, '', M.pie].join('\n'),
    html: htmlDelMail([linea], datos.url, M.boton, M.pie),
  }
}
