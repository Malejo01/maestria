/**
 * AL0 · El veredicto de la IA sobre una respuesta corta, firmado.
 *
 * La IA corrige una respuesta corta cuando la corrección local no alcanza, y
 * su veredicto no se puede volver a calcular al guardar el intento (cuesta una
 * llamada y puede dar otra cosa). Para que el cliente no pueda inventarlo, el
 * servidor lo firma con una HMAC que ata el veredicto al alumno, la tarea, la
 * pregunta y el texto exacto; save-result sólo lo acepta si la firma coincide.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'
import { secretoDelServidor } from '@/lib/secreto-servidor'

export interface ContextoDelVeredicto {
  userId: string
  assignmentId: number
  questionId: string
  texto: string
}

const firma = (c: ContextoDelVeredicto, correcta: boolean) =>
  createHmac('sha256', secretoDelServidor())
    .update(['veredicto-corta', c.userId, String(c.assignmentId), c.questionId, c.texto, correcta ? '1' : '0'].join('\n'))
    .digest('hex')

/** `1.<firma>` o `0.<firma>`. */
export function firmarVeredicto(c: ContextoDelVeredicto, correcta: boolean): string {
  return `${correcta ? '1' : '0'}.${firma(c, correcta)}`
}

/** `true`/`false` si el token es de este alumno, tarea, pregunta y texto; `null` si falta o no vale. */
export function leerVeredicto(token: unknown, c: ContextoDelVeredicto): boolean | null {
  if (typeof token !== 'string') return null
  const [bit, hex] = token.split('.')
  if ((bit !== '1' && bit !== '0') || !hex) return null
  const correcta = bit === '1'
  const esperado = Buffer.from(firma(c, correcta))
  const recibido = Buffer.from(hex)
  if (esperado.length !== recibido.length || !timingSafeEqual(esperado, recibido)) return null
  return correcta
}
