/**
 * CQ1 · El diagnóstico de «Me preparo solo» se cobra al responder la primera pregunta (D2).
 *
 * Al generarlo, el servidor firma un cobro: quién (userId), qué materia (programId), qué tipo y cuándo (`emitidoEn`).
 * Nada de lo que decide el cobro viaja sin firma: el navegador solo devuelve el sobre. La hora firmada es también la
 * clave de idempotencia (ver `cobrarDiagnosticoUnaVez`): el mismo diagnóstico no se cobra dos veces.
 *
 * Puro: sin base ni red. El contenido no lleva datos del alumno más allá de su id.
 */

/** El borrador del cuestionario vive 7 días (CL1), más un día de margen. */
export const VIGENCIA_DEL_COBRO_MS = 8 * 24 * 60 * 60 * 1000

/** Lo que viaja al navegador y vuelve en `/uso` y en `resultados`. */
export interface CobroDelDiagnostico {
  emitidoEn: number
  firma: string
}

/** Lo que se firma: JSON canónico (claves en orden fijo). */
export function contenidoDelCobro(userId: string, programId: number, emitidoEn: number): string {
  return JSON.stringify({ tipo: 'diagnostico', userId, programId, emitidoEn })
}

/** Ni del futuro (más de 1 min de desfase) ni vencido. */
export const cobroVigente = (emitidoEn: unknown, ahora = Date.now()): emitidoEn is number =>
  typeof emitidoEn === 'number' && Number.isFinite(emitidoEn) && emitidoEn <= ahora + 60_000 && ahora - emitidoEn < VIGENCIA_DEL_COBRO_MS

/** ¿Tiene la forma de un cobro? (no dice si la firma vale) */
export function esCobroConForma(valor: unknown): valor is CobroDelDiagnostico {
  if (!valor || typeof valor !== 'object') return false
  const v = valor as Record<string, unknown>
  return typeof v.emitidoEn === 'number' && Number.isInteger(v.emitidoEn) && typeof v.firma === 'string' && v.firma.length > 0 && v.firma.length <= 200
}

/**
 * CQ1-M1: quitar después de esa fecha. Los diagnósticos generados antes de publicar CQ1 ya se cobraron al generar y su
 * borrador (hasta 7 días) no trae `cobro`. Hasta acá se aceptan sin `cobro` si la materia tiene un cobro viejo sin
 * consumir. Vence 10 días después del 22/12/2026 (00:00 de Argentina); pasada la fecha, sin `cobro` vuelve a ser 400.
 */
export const ACEPTA_DIAGNOSTICOS_SIN_COBRO_HASTA = Date.parse('2027-01-01T03:00:00Z')

export function aceptaDiagnosticoSinCobro(ahora: number = Date.now()): boolean {
  return ahora < ACEPTA_DIAGNOSTICOS_SIN_COBRO_HASTA
}
