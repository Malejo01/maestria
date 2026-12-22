import { NextResponse } from 'next/server'
import { leerDocente } from '@/lib/docente-de-quizzes'
import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'

/**
 * EQB1.3 · «Borrar los borradores»: borra SOLO los borradores (058) de la docente que pide, de una vez. Un borrador no
 * se asigna ni se comparte (AM5), así que nunca hay intentos ni asignaciones colgando. Sin la 058 no hay borradores:
 * no borra nada (la válvula de siempre: `to_jsonb` lee la columna sin romper si no existe).
 */
export async function DELETE() {
  const { teacher, haySesion } = await leerDocente()
  if (!haySesion) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenEliminarTareas }, { status: 403 })

  try {
    const filas = (await sql`
      DELETE FROM teacher_quizzes
      WHERE user_id = ${teacher.id} AND to_jsonb(teacher_quizzes) ->> 'borrador' = 'true'
      RETURNING id
    `) as { id: number }[]
    return NextResponse.json({ success: true, ids: filas.map((f) => Number(f.id)) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/quizzes/borradores', operation: 'DELETE' })
    return NextResponse.json({ error: ERRORES_API.noPudimosEliminarLaTareaProba }, { status: 500 })
  }
}
