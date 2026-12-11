import { z } from 'zod'

/**
 * El pedido de POST /api/teacher/programs/guide. Todo lo que entra al prompt tiene tope (LS286).
 *
 * LS286b: las dos listas de lo que el docente rechazó se acumulan en la pantalla y salen de lo que generó la IA, así que pueden
 * pasarse del tope sin que nadie haya hecho nada raro: se RECORTAN (cada nombre a 300, y la lista a los más recientes) en vez
 * de dar un 400 en un flujo que antes andaba. Lo demás (ancla, temas ancla, nombre del archivo) lo manda la pantalla con
 * tamaños chicos: pasarse es un pedido malo y se rechaza.
 */
export const NOMBRE_MAXIMO = 300
export const RECHAZADOS_MAXIMO_UNIDADES = 200
export const RECHAZADOS_MAXIMO_TEMAS = 500

const nombresRecortados = (maximo: number) =>
  z
    .array(z.string())
    .transform((lista) =>
      lista
        .map((nombre) => nombre.trim().slice(0, NOMBRE_MAXIMO))
        .filter((nombre) => nombre.length > 0)
        .slice(-maximo),
    )

export const guideRequestSchema = z.object({
  sourceFileName: z.string().min(1).max(500),
  seedUnitName: z.string().min(1).max(NOMBRE_MAXIMO),
  seedTopics: z.array(z.string().min(1).max(NOMBRE_MAXIMO)).min(2).max(20),
  anchorUnitName: z.string().max(NOMBRE_MAXIMO).optional(),
  rejectedUnitNames: nombresRecortados(RECHAZADOS_MAXIMO_UNIDADES).optional(),
  rejectedTopicNames: nombresRecortados(RECHAZADOS_MAXIMO_TEMAS).optional(),
  guidanceNote: z.string().max(1000).optional(),
  retryCount: z.number().int().min(0).max(12).optional(),
})
