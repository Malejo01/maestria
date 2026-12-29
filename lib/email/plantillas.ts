/**
 * Tanda AI · AI1: las cinco plantillas de mail al docente. Puras: reciben los
 * datos y devuelven { asunto, preheader, texto, html, boton }.
 *
 * Reglas: voseo, corto, UN botón, sin imágenes (nada de http:// ni <img>),
 * firma «Mauro · MaestrIA» y pie con «No quiero recibir estos mails» (también
 * en el texto plano). Un mail no tiene tokens.css: el HTML usa estilos inline
 * con colores neutros (los hexadecimales de acá están exentos del test del sistema
 * de diseño a propósito: lib/email no está en sus zonas y un cliente de mail no
 * lee tokens.css ni variables CSS). Todo dato que viene de afuera (nombres, temas) se escapa.
 */
import { MAILS_DOCENTE, MAILS_SEGUIMIENTO, RESUMEN_LUNES } from '@/lib/textos'
import type { TipoDeMail } from '@/lib/email/tipos'

const T = MAILS_DOCENTE.mail

export interface Plantilla {
  asunto: string
  preheader: string
  texto: string
  html: string
  boton: { texto: string; url: string }
}

interface Comunes {
  /** Primer nombre del docente, si se conoce. */
  nombre?: string | null
  /** Link al lugar al que lleva el botón (absoluto). */
  urlDelBoton: string
}

export type DatosDeMail =
  // AY2 / AY3: un resumen diario con una línea por alumno; el botón lleva a «Mis alumnos».
  | ({ tipo: 'invitado_sin_entrar'; nombres: string[] } & Comunes)
  | ({ tipo: 'examen_cerca'; lineas: string[] } & Comunes)
  /** L48-7: las fechas, ya escritas. */
  | ({ tipo: 'instituto_al_plan'; ultimoDiaGratis: string; primerDiaEnElPlan: string } & Comunes)
  | ({ tipo: 'bienvenida_1' } & Comunes)
  | ({ tipo: 'bienvenida_2'; whatsapp?: string | null } & Comunes)
  | ({ tipo: 'bienvenida_3'; mensajeParaAlumnos: string } & Comunes)
  | ({ tipo: 'practico'; alumno: string; tema?: string | null; aciertos: number; total: number; leCuesta?: string | null; otros?: number } & Comunes)
  | ({
      tipo: 'semanal'
      hayActividad: boolean
      resumen?: string | null
      /** Para el asunto: alumnos que practicaron y alumnos en total. Sin ellos, el asunto es el de siempre. */
      practicaron?: number
      alumnos?: number
      /** AY1 · El resumen del lunes ampliado: reemplaza el cuerpo y el asunto, con un solo botón «Ver la semana». */
      resumenLunes?: { asunto: string; preheader?: string; parrafos: string[] }
    } & Comunes)

export function escaparHtml(valor: string): string {
  return valor.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

/**
 * LS287 · El asunto es una sola línea y tiene tope: lleva texto de otra persona (el tema, el nombre de un alumno) y un
 * salto de línea ahí es un encabezado colado en el mail.
 */
/** LS374 · El largo hasta el que un cliente de mail muestra el asunto entero (más allá se corta, y lo que sigue al nombre del tema se pierde). */
export const LARGO_DEL_ASUNTO = 78

/** LS374 · El asunto con el tema acortado para que entre en `LARGO_DEL_ASUNTO`: el nombre de la materia o del tema lo escribe el docente y puede ser larguísimo. */
function asuntoConTemaCorto(armar: (tema: string | null) => string, tema: string | null): string {
  const limpio = tema ? tema.replace(/\s+/g, ' ').trim() : ''
  const entero = asuntoDeUnaLinea(armar(limpio || null))
  if (!limpio || entero.length <= LARGO_DEL_ASUNTO) return entero
  const lugar = LARGO_DEL_ASUNTO - (armar('.').length - 1) // lo que queda para el tema una vez puesto el resto del asunto
  if (lugar < 8) return asuntoDeUnaLinea(armar(null))
  return asuntoDeUnaLinea(armar(`${limpio.slice(0, lugar - 1).trimEnd()}…`))
}

export function asuntoDeUnaLinea(asunto: string): string {
  const limpio = asunto.replace(/\s+/g, ' ').trim()
  return limpio.length > 150 ? `${limpio.slice(0, 149).trimEnd()}…` : limpio
}

function primerNombre(nombre: string | null | undefined): string | null {
  const n = nombre?.trim().split(/\s+/)[0]
  return n ? n : null
}

/** El link de WhatsApp (wa.me) de un número cargado a mano, o null si no parece un número. */
export function linkDeWhatsAppDe(numero: string): string | null {
  const digitos = numero.replace(/\D/g, '')
  return digitos.length >= 8 && digitos.length <= 15 ? `https://wa.me/${digitos}` : null
}

/** El contenido propio de cada mail, antes de ponerle marco. */
interface Contenido {
  asunto: string
  preheader: string
  /** Párrafos de texto. */
  parrafos: string[]
  /** Una línea propia y destacada, antes del botón («Le cuesta X»). */
  destacado?: string | null
  /** Un bloque aparte y copiable (el mensaje para WhatsApp). */
  citado?: { encabezado: string; texto: string } | null
  /** Un contacto de WhatsApp como texto con link, junto a los párrafos. */
  whatsapp?: { rotulo: string; numero: string; url: string | null } | null
  boton: string
}

function contenidoDe(datos: DatosDeMail): Contenido {
  switch (datos.tipo) {
    case 'invitado_sin_entrar': {
      const M = MAILS_SEGUIMIENTO.invitado
      return { asunto: M.asunto(datos.nombres.length), preheader: M.titulo(datos.nombres.length), parrafos: [M.intro, ...datos.nombres.map((n) => `· ${n}`)], boton: M.boton }
    }
    case 'examen_cerca': {
      const M = MAILS_SEGUIMIENTO.examen
      return { asunto: M.asunto(datos.lineas.length), preheader: M.titulo(datos.lineas.length), parrafos: [M.intro, ...datos.lineas.map((l) => `· ${l}`)], boton: M.boton }
    }
    case 'instituto_al_plan': {
      const M = MAILS_SEGUIMIENTO.institutoAlPlan
      return { asunto: M.asunto(datos.primerDiaEnElPlan), preheader: M.preheader(datos.ultimoDiaGratis), parrafos: M.parrafos(datos.ultimoDiaGratis, datos.primerDiaEnElPlan), boton: M.boton }
    }
    case 'bienvenida_1':
      return { asunto: T.bienvenida1.asunto, preheader: T.bienvenida1.preheader, parrafos: [...T.bienvenida1.parrafos], boton: T.bienvenida1.boton }
    case 'bienvenida_2': {
      const numero = datos.whatsapp?.trim()
      return {
        asunto: T.bienvenida2.asunto,
        preheader: T.bienvenida2.preheader,
        parrafos: [...T.bienvenida2.parrafos],
        whatsapp: numero ? { rotulo: T.bienvenida2.whatsapp, numero, url: linkDeWhatsAppDe(numero) } : null,
        boton: T.bienvenida2.boton,
      }
    }
    case 'bienvenida_3': {
      // Sin tarea mandada todavía no hay mensaje para copiar: se la manda a armar.
      const mensaje = datos.mensajeParaAlumnos.trim()
      return {
        asunto: T.bienvenida3.asunto,
        preheader: T.bienvenida3.preheader,
        parrafos: [...(mensaje ? T.bienvenida3.parrafos : T.bienvenida3.parrafosSinTarea)],
        citado: mensaje ? { encabezado: T.bienvenida3.encabezadoDelMensaje, texto: mensaje } : null,
        boton: T.bienvenida3.boton,
      }
    }
    case 'practico': {
      const tema = datos.tema?.trim() || null
      const parrafos = [T.practico.linea(datos.alumno, tema, datos.aciertos, datos.total)]
      if (datos.otros && datos.otros > 0) parrafos.push(T.practico.otros(datos.otros))
      return {
        asunto: asuntoConTemaCorto((t) => T.practico.asunto(datos.alumno, t), tema),
        preheader: T.practico.preheader,
        parrafos,
        destacado: datos.leCuesta?.trim() ? T.practico.leCuesta(datos.leCuesta.trim()) : null,
        boton: T.practico.boton,
      }
    }
    case 'semanal': {
      if (datos.resumenLunes && datos.resumenLunes.parrafos.length > 0) {
        return { asunto: datos.resumenLunes.asunto, preheader: datos.resumenLunes.preheader ?? RESUMEN_LUNES.mail.preheader, parrafos: datos.resumenLunes.parrafos, boton: RESUMEN_LUNES.mail.boton }
      }
      const resumen = datos.resumen?.trim()
      const conDato = typeof datos.practicaron === 'number' && typeof datos.alumnos === 'number'
      if (datos.hayActividad && resumen) {
        return {
          asunto: conDato ? T.semanal.asuntoConDato(datos.practicaron as number, datos.alumnos as number) : T.semanal.asunto,
          preheader: T.semanal.preheader,
          parrafos: resumen.split(/\n+/),
          boton: T.semanal.botonConActividad,
        }
      }
      // Sin actividad el mail dice qué hacer, no «0 de 0».
      return { asunto: T.semanal.asuntoSinActividad, preheader: T.semanal.preheader, parrafos: [...T.semanal.sinActividad], boton: T.semanal.botonSinActividad }
    }
  }
}

const TIPO_DE_LETRA = "font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif"

export function armarMail(datos: DatosDeMail, enlaces: { urlDeBaja: string }): Plantilla {
  const c = contenidoDe(datos)
  // LS374 · Cada párrafo es UNA línea: un nombre con un salto de línea no puede armar, en el texto plano, una línea que parezca otra cosa («Entrá: https://...»).
  c.parrafos = c.parrafos.map((p) => p.replace(/\s+/g, ' ').trim())
  const saludo = T.saludo(primerNombre(datos.nombre))
  const boton = { texto: c.boton, url: datos.urlDelBoton }

  const texto = [
    saludo,
    '',
    ...c.parrafos.flatMap((p) => [p, '']),
    ...(c.whatsapp ? [`${c.whatsapp.rotulo} ${c.whatsapp.url ?? c.whatsapp.numero}`, ''] : []),
    ...(c.citado ? [c.citado.encabezado, c.citado.texto, ''] : []),
    ...(c.destacado ? [c.destacado, ''] : []),
    `${boton.texto}: ${boton.url}`,
    '',
    T.firma,
    '',
    '--',
    T.pie.porQue,
    `${T.pie.noQuiero}: ${enlaces.urlDeBaja}`,
  ].join('\n')

  const parrafo = (p: string) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.5;color:#1f2933">${escaparHtml(p)}</p>`
  const whatsapp = c.whatsapp
    ? `<p style="margin:0 0 14px;font-size:16px;line-height:1.5;color:#1f2933">${escaparHtml(c.whatsapp.rotulo)} ${
        c.whatsapp.url
          ? `<a href="${escaparHtml(c.whatsapp.url)}" style="color:#1f2933;text-decoration:underline">${escaparHtml(c.whatsapp.numero)}</a>`
          : escaparHtml(c.whatsapp.numero)
      }</p>`
    : ''
  const citado = c.citado
    ? `<p style="margin:0 0 6px;font-size:14px;color:#52606d">${escaparHtml(c.citado.encabezado)}</p>
<div style="margin:0 0 18px;padding:12px 14px;border:1px solid #cbd2d9;border-radius:8px;background:#f5f7fa;font-size:15px;line-height:1.5;color:#1f2933;white-space:pre-wrap">${escaparHtml(c.citado.texto)}</div>`
    : ''
  const destacado = c.destacado
    ? `<p style="margin:0 0 14px;padding:10px 14px;border-left:4px solid #1f2933;background:#f5f7fa;font-size:16px;font-weight:700;line-height:1.5;color:#1f2933">${escaparHtml(c.destacado)}</p>`
    : ''

  const html = `<!doctype html>
<html lang="es"><body style="margin:0;padding:24px;background:#ffffff;${TIPO_DE_LETRA}">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escaparHtml(c.preheader)}</span>
<div style="max-width:520px;margin:0 auto">
<p style="margin:0 0 14px;font-size:16px;line-height:1.5;color:#1f2933">${escaparHtml(saludo)}</p>
${c.parrafos.map(parrafo).join('\n')}
${whatsapp}
${citado}
${destacado}
<p style="margin:22px 0"><a href="${escaparHtml(boton.url)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#1f2933;color:#ffffff;font-size:16px;font-weight:700;text-decoration:none">${escaparHtml(boton.texto)}</a></p>
<p style="margin:0 0 28px;font-size:16px;color:#1f2933">${escaparHtml(T.firma)}</p>
<hr style="border:0;border-top:1px solid #cbd2d9;margin:0 0 12px">
<p style="margin:0 0 6px;font-size:13px;line-height:1.5;color:#52606d">${escaparHtml(T.pie.porQue)}</p>
<p style="margin:0;font-size:13px;line-height:1.5"><a href="${escaparHtml(enlaces.urlDeBaja)}" style="color:#52606d;text-decoration:underline">${escaparHtml(T.pie.noQuiero)}</a></p>
</div>
</body></html>`

  return { asunto: asuntoDeUnaLinea(c.asunto), preheader: c.preheader, texto, html, boton }
}

export type { TipoDeMail }
