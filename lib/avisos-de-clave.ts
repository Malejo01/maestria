/**
 * CL4: de los hallazgos de `auditarClave` (CF1) a los avisos que ve la docente al revisar.
 * Puro. Avisa, no bloquea y no cambia lo que se guarda. Sirve para todos los tipos de la
 * unión y para las preguntas anteriores a la migración 013 (las normaliza `auditarClave`).
 */
import { auditarClave, REGLAS_DE_CLAVE, type ReglaDeClave } from './validar-claves'
import { AVISOS_DE_CLAVE } from './textos'

export interface AvisoDeClave {
  regla: ReglaDeClave
  texto: string
}

/** Un aviso por regla (sin duplicados), en el orden de `REGLAS_DE_CLAVE`. Sin hallazgos: `[]`. */
export function avisosDeClave(pregunta: unknown): AvisoDeClave[] {
  const vistas = new Set(auditarClave(pregunta).map((h) => h.regla))
  return REGLAS_DE_CLAVE.filter((r) => vistas.has(r)).map((regla) => ({
    regla,
    texto: AVISOS_DE_CLAVE.reglas[regla],
  }))
}
