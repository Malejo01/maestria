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

export interface Veredicto {
  correcta: boolean
  /** EQE2.1: la IA la dio por parcial (suma la mitad). */
  parcial: boolean
}

// `1`/`0` son los tokens de siempre; la `p` (parcial) va dentro de la firma, así que no se puede agregar ni sacar.
const marca = (correcta: boolean, parcial: boolean) => `${correcta ? '1' : '0'}${parcial ? 'p' : ''}`

const firma = (c: ContextoDelVeredicto, bit: string) =>
  createHmac('sha256', secretoDelServidor())
    .update(['veredicto-corta', c.userId, String(c.assignmentId), c.questionId, c.texto, bit].join('\n'))
    .digest('hex')

/** `1.<firma>`, `0.<firma>` o, si es parcial, `1p.<firma>` / `0p.<firma>`. */
export function firmarVeredicto(c: ContextoDelVeredicto, correcta: boolean, parcial = false): string {
  const bit = marca(correcta, parcial)
  return `${bit}.${firma(c, bit)}`
}

/** El veredicto si el token es de este alumno, tarea, pregunta y texto; `null` si falta o no vale. */
export function leerVeredictoCompleto(token: unknown, c: ContextoDelVeredicto): Veredicto | null {
  if (typeof token !== 'string') return null
  const [bit, hex] = token.split('.')
  if (!/^[01]p?$/.test(bit) || !hex) return null
  const esperado = Buffer.from(firma(c, bit))
  const recibido = Buffer.from(hex)
  if (esperado.length !== recibido.length || !timingSafeEqual(esperado, recibido)) return null
  return { correcta: bit.startsWith('1'), parcial: bit.endsWith('p') }
}

/** Solo si quedó correcta; `null` si el token no vale. */
export function leerVeredicto(token: unknown, c: ContextoDelVeredicto): boolean | null {
  return leerVeredictoCompleto(token, c)?.correcta ?? null
}

/** Para un token guardado por el servidor (no viene del navegador): si dice parcial. */
export const esTokenParcial = (token: string) => /^[01]p\./.test(token)
