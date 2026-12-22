import { NextResponse } from 'next/server'
import { leerDocente } from '@/lib/docente-de-quizzes'
import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { esIdDeLaBase } from '@/lib/id-valido'

/** Cuántos borradores se borran de una vez, como mucho. */
export const TOPE_DE_BORRADORES = 200

/**
 * EQB1.3 · «Borrar los borradores»: el cuerpo trae los `ids` que la docente ve (hasta 200); se borran SOLO los que son borradores
 * (058) y suyos. Un borrador no
 * se asigna ni se comparte (AM5), así que nunca hay intentos ni asignaciones colgando. Sin la 058 no hay borradores:
 * no borra nada (la válvula de siempre: `to_jsonb` lee la columna sin romper si no existe).
 */
export async function DELETE(req: Request) {
  const { teacher, haySesion } = await leerDocente()
  if (!haySesion) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenEliminarTareas }, { status: 403 })

  const cuerpo = await leerCuerpoJson(req)
  const ids: unknown = cuerpo?.ids
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > TOPE_DE_BORRADORES || !ids.every(esIdDeLaBase)) return pedidoIlegible()

  try {
    const filas = (await sql`
      DELETE FROM teacher_quizzes
      WHERE user_id = ${teacher.id} AND id = ANY(${[...new Set(ids as number[])]}::int[]) AND to_jsonb(teacher_quizzes) ->> 'borrador' = 'true'
      RETURNING id
    `) as { id: number }[]
    return NextResponse.json({ success: true, ids: filas.map((f) => Number(f.id)) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/quizzes/borradores', operation: 'DELETE' })
    return NextResponse.json({ error: ERRORES_API.noPudimosEliminarLaTareaProba }, { status: 500 })
  }
}
