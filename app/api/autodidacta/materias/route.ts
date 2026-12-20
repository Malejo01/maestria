import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getViewer } from '@/lib/auth-session'
import { crearMateriaPersonal, leerAutodidacta } from '@/lib/autodidacta-server'
import { fechaDeExamenValida } from '@/lib/autodidacta'
import { TOPE_DE_MATERIAS } from '@/lib/tope-de-materias'
import { AUTODIDACTA, ERRORES_API } from '@/lib/textos'
import { escribirContextoDelAlumno } from '@/lib/contexto-alumno-server'
import { captureRouteFailure } from '@/lib/observability'

export const dynamic = 'force-dynamic'

/**
 * Ronda T · E1 — POST: crea la materia personal (el temario que leyó la
 * subida del programa, la fecha del examen y el área detectada). BO2: sin
 * declarar la edad; la declaración de mayor de 18 se pide al pagar el pase.
 */
/**
 * Topes holgados a propósito: acá también llega lo que leyó `parse-program` de un archivo (la IA no topa temas ni nombres;
 * la lectura sin IA llega a 220 renglones). Los de la docente (200 temas, 120 caracteres) rechazarían programas reales.
 * Frenan lo que no escribió ni leyó nadie: miles de temas o nombres enormes.
 */
const TOPE_NOMBRE = 300
const TOPE_TEMAS = 500
const esquema = z.object({
  nombre: z.string().trim().min(2).max(120),
  fechaExamen: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  unidades: z
    .array(z.object({ name: z.string().max(TOPE_NOMBRE), topics: z.array(z.object({ name: z.string().max(TOPE_NOMBRE) })).min(1).max(TOPE_TEMAS) }))
    .min(1)
    .max(30)
    .refine((u) => u.reduce((n, x) => n + x.topics.length, 0) <= TOPE_TEMAS),
  area: z.string().optional(),
  areaConfianza: z.number().optional(),
})

export async function POST(req: Request) {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  const datos = esquema.safeParse(await req.json().catch(() => null))
  if (!datos.success) return NextResponse.json({ error: ERRORES_API.faltanElNombreLaFechaDel }, { status: 400 })
  // LS270: la misma fecha que acepta el cambio de fecha (real, de hoy en adelante, a menos de dos años). El pase vale hasta
  // el examen + 7 días: una fecha de 2099 daba un pase de décadas por un solo pago, y una imposible (31/02) era un 500.
  if (!fechaDeExamenValida(datos.data.fechaExamen, new Date())) return NextResponse.json({ error: AUTODIDACTA.fechaInvalida }, { status: 400 })
  try {
    const estado = await leerAutodidacta(viewer.id)
    if (!estado.disponible) return NextResponse.json({ error: ERRORES_API.todaviaNoDisponible }, { status: 409 })
    // CQ2: el tope se valida acá, en el servidor, dentro de la misma transacción del INSERT (con candado por cuenta).
    const id = await crearMateriaPersonal(viewer.id, datos.data, { conTope: TOPE_DE_MATERIAS })
    if (id === 'tope') return NextResponse.json({ error: AUTODIDACTA.topeDeMaterias, tope: true }, { status: 409 })
    // BJ3: sin grupos, la barra pasa a «Mis materias».
    await escribirContextoDelAlumno(viewer.id)
    return NextResponse.json({ id })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/materias', operation: 'POST' })
    return NextResponse.json({ error: ERRORES_API.noPudimosCrearLaMateriaProba }, { status: 500 })
  }
}
