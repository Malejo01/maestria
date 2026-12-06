/**
 * AM2 · La devolución («por qué te equivocaste») a la vista.
 *
 * Lo que comparten la ruta y el cliente: cómo se pide en streaming, cómo se saca el tipo de
 * confusión y el apunte del texto entero, y cómo se lee el cuerpo a medida que llega.
 */

export interface DatosDeLaDevolucion {
  misconceptionType: string
  tipText: string
}

/** Sección 1 (tipo de confusión) y sección 4 (apunte) del texto de la devolución. */
export function datosDeLaDevolucion(text: string): DatosDeLaDevolucion {
  let misconceptionType = 'Confusión conceptual'
  let tipText = ''

  const sec1Match = text.match(/## 1\.[^\n]*\n([\s\S]*?)(?=## 2\.|$)/i)
  if (sec1Match && sec1Match[1]) {
    const rawLines = sec1Match[1].split('\n').map((l) => l.trim()).filter(Boolean)
    if (rawLines.length > 0) {
      misconceptionType = rawLines[0].replace(/^[-*•\s]+/, '').substring(0, 110)
    }
  }

  const sec4Match = text.match(/## 4\.[^\n]*\n([\s\S]*?)$/i)
  if (sec4Match && sec4Match[1]) {
    tipText = sec4Match[1].trim()
  }

  return { misconceptionType, tipText: tipText || text.substring(0, 200) }
}

/** ¿El pedido quiere la devolución en streaming? `Accept: text/plain` o `?stream=1`. */
export function pideStreaming(req: Request): boolean {
  const accept = req.headers.get('accept') ?? ''
  if (/(^|[\s,])text\/plain(?=[\s,;]|$)/i.test(accept)) return true
  try {
    return new URL(req.url).searchParams.get('stream') === '1'
  } catch {
    return false
  }
}

/**
 * Lee un cuerpo de texto a medida que llega y avisa con el texto acumulado cada vez.
 * Devuelve el texto entero. `onTexto` recibe siempre el acumulado, no el pedazo.
 */
export async function leerTextoEnVivo(response: Response, onTexto: (acumulado: string) => void): Promise<string> {
  const lector = response.body?.getReader()
  if (!lector) {
    const todo = await response.text()
    if (todo) onTexto(todo)
    return todo
  }
  const decodificador = new TextDecoder()
  let acumulado = ''
  for (;;) {
    const { done, value } = await lector.read()
    if (done) break
    acumulado += decodificador.decode(value, { stream: true })
    onTexto(acumulado)
  }
  acumulado += decodificador.decode()
  onTexto(acumulado)
  return acumulado
}
