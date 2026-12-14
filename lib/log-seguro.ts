/**
 * BL2 · Lo que se imprime en los logs del servidor (y que `captureConsoleIntegration` también manda a Sentry).
 *
 * Los errores del SDK de IA arrastran el pedido entero (prompt, respuesta del alumno, texto de la pregunta) en
 * `requestBodyValues`, `cause` o el mensaje. Imprimir el objeto del error filtraba eso a los logs. Este módulo
 * deja solo lo que sirve para diagnosticar: nombre, código HTTP y un mensaje corto sin emails ni citas largas.
 */
import { redactTexto, resumenDeErrorDeEsquema } from '@/lib/sentry-scrub'

const MAXIMO_DE_MENSAJE = 150

/**
 * Descripción segura de un error para `console.*`. Nunca imprimir el objeto del error.
 * Suma el `code` (si es corto) y el nombre de la causa. Los errores del SDK de IA con `requestBodyValues` o
 * `url` (el pedido al proveedor) se reducen a nombre + status + code, sin mensaje.
 */
export function errorParaLog(error: unknown): string {
  if (error instanceof Error) {
    const datos = error as { statusCode?: unknown; code?: unknown; cause?: unknown; requestBodyValues?: unknown; url?: unknown }
    const status = datos.statusCode
    const codigo = typeof datos.code === 'string' && /^[\w.-]{1,20}$/.test(datos.code) ? datos.code : null
    const causa = datos.cause instanceof Error ? datos.cause.name : null
    const encabezado = [
      `${error.name}${typeof status === 'number' ? ` ${status}` : ''}`,
      codigo ? `code=${codigo}` : null,
      causa ? `causa=${causa}` : null,
    ]
      .filter(Boolean)
      .join(' ')
    if (datos.requestBodyValues !== undefined || datos.url !== undefined) return encabezado
    const mensaje = resumenDeErrorDeEsquema(error.message, error.name) ?? redactTexto(error.message)
    return `${encabezado}: ${mensaje.length > MAXIMO_DE_MENSAJE ? `${mensaje.slice(0, MAXIMO_DE_MENSAJE)}…` : mensaje}`
  }
  return redactTexto(String(error))
}

/** «12 caracteres» en vez del texto: para logs que antes imprimían una pregunta o una respuesta. */
export function largoParaLog(texto: string | null | undefined): string {
  return `${texto?.length ?? 0} caracteres`
}
