import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getTeacherViewer } from '@/lib/auth-session'
import { contarEnElBanco, leerBanco } from '@/lib/banco-server'
import { clavesDeLaUrl } from '@/lib/banco-a-tarea'
import { leerDeLaUrl } from '@/lib/banco'
import { QUESTION_TYPE_VALUES } from '@/lib/quiz-generation'
import type { QuestionType } from '@/lib/types'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * Ronda W · W1 — GET /api/teacher/banco?texto=&materia=&unidad=&tema=&tipo=&valoracion=&aviso=1
 * Las preguntas del banco del docente, filtradas, y lo que se puede elegir en cada filtro.
 * BO5: `&claves=12:3,g:5` devuelve sólo esas (Armar las vuelve a pedir al llegar del Banco). Siempre se lee el banco de
 * quien pide: una clave de otro docente no existe en el suyo y no vuelve.
 * L63: `?materia=&solo=conteo` devuelve solo `{ total }`, sin leer las preguntas (`null` si no se pudo contar).
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams
  const soloConteo = q.get('solo') === 'conteo'
  let teacher: Awaited<ReturnType<typeof getTeacherViewer>>
  try {
    teacher = await getTeacherViewer()
  } catch (error) {
    if (!soloConteo) throw error
    captureRouteFailure(error, { endpoint: '/api/teacher/banco', operation: 'conteo' })
    return NextResponse.json({ total: null })
  }
  if (!teacher) return NextResponse.json({ error: ERRORES_API.sinPermiso }, { status: 401 })
  const tipo = q.get('tipo')
  const valoracion = q.get('valoracion')
  const materia = Number(q.get('materia'))
  const claves = q.get('claves')
  if (soloConteo && !esIdDeLaBase(materia)) return NextResponse.json({ error: ERRORES_API.materiaNoValida }, { status: 400 })
  if (soloConteo) {
    try {
      return NextResponse.json({ total: await contarEnElBanco(teacher.id, materia) })
    } catch (error) {
      // Nunca un 500: está en el camino de la docente nueva. Sin el dato la pantalla deja el botón.
      captureRouteFailure(error, { endpoint: '/api/teacher/banco', operation: 'conteo' })
      return NextResponse.json({ total: null })
    }
  }
  // L69-6: «Ver más» sube cuántas se leen (de las tareas y de las guardadas); lo que se lee es lo que se puede mostrar.
  const leer = leerDeLaUrl(q.get('leer'))
  try {
    return NextResponse.json(
      await leerBanco(teacher.id, {
        texto: q.get('texto')?.slice(0, 100) || undefined,
        materiaId: esIdDeLaBase(materia) ? materia : null,
        unidad: q.get('unidad') || null,
        tema: q.get('tema') || null,
        tipo: tipo && (QUESTION_TYPE_VALUES as readonly string[]).includes(tipo) ? (tipo as QuestionType) : null,
        soloGuardadas: q.get('guardadas') === '1',
        conAviso: q.get('aviso') === '1',
        ...(claves !== null ? { claves: clavesDeLaUrl(claves.split(',')) } : {}),
        valoracion: valoracion === 'arriba' || valoracion === 'abajo' || valoracion === 'sin' ? valoracion : null,
      }, leer * 2, leer),
    )
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/banco', operation: 'GET' })
    return NextResponse.json({ error: ERRORES_API.noPudimosLeerElBancoProba }, { status: 500 })
  }
}
