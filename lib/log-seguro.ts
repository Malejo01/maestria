/**
 * BL2 · Lo que se imprime en los logs del servidor (y que `captureConsoleIntegration` también manda a Sentry).
 *
 * Los errores del SDK de IA arrastran el pedido entero (prompt, respuesta del alumno, texto de la pregunta) en
 * `requestBodyValues`, `cause` o el mensaje. Imprimir el objeto del error filtraba eso a los logs. Este módulo
 * deja solo lo que sirve para diagnosticar: nombre, código HTTP y un mensaje corto sin emails ni citas largas.
 */
import { redactTexto, resumenDeErrorDeEsquema } from '@/lib/sentry-scrub'

/** Descripción segura de un error para `console.*`. Nunca imprimir el objeto del error. */
export function errorParaLog(error: unknown): string {
  if (error instanceof Error) {
    const status = (error as { statusCode?: unknown }).statusCode
    const encabezado = `${error.name}${typeof status === 'number' ? ` ${status}` : ''}`
    const mensaje = resumenDeErrorDeEsquema(error.message, error.name) ?? redactTexto(error.message)
    return `${encabezado}: ${mensaje}`
  }
  return redactTexto(String(error))
}

/** «12 caracteres» en vez del texto: para logs que antes imprimían una pregunta o una respuesta. */
export function largoParaLog(texto: string | null | undefined): string {
  return `${texto?.length ?? 0} caracteres`
}
