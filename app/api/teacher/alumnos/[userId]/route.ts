import { NextResponse } from 'next/server'
import { esIdDeLaBase, esIdDeTexto } from '@/lib/id-valido'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { LARGO_MAXIMO_CONTEXTO, guardarContexto, leerFichaAlumno, quitarAlumno } from '@/lib/alumnos-docente-server'
import { borrarFechaDeLaFicha, leerPreparacionDe, validarPreparacionDelPedido } from '@/lib/fichas-server'
import { guardarPreparacion, tieneLa051 } from '@/lib/preparacion-server'
import { FICHA_PREPARACION, ERRORES_API, TEXTO_DE_CAMPO } from '@/lib/textos'
import { textoSeguro } from '@/lib/texto-de-campo'

export const dynamic = 'force-dynamic'

/**
 * GET /api/teacher/alumnos/[userId]
 *
 * La ficha de un alumno: qué prepara, cómo le va tema por tema, sus intentos y
 * los errores que se le repiten. Sólo lo que hizo dentro de los grupos de este
 * docente; 404 si no es alumno suyo.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ userId: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })

  const { userId } = await params
  if (!esIdDeTexto(userId)) return NextResponse.json({ error: ERRORES_API.alumnoFueraDeTusGrupos }, { status: 404 })

  try {
    const ficha = await leerFichaAlumno(teacher.id, userId)
    if (!ficha) return NextResponse.json({ error: ERRORES_API.alumnoFueraDeTusGrupos }, { status: 404 })
    // AE4: qué prepara y para cuándo (null / hayLa051 false sin la migración 051).
    // Si esta lectura falla, la ficha carga igual (sin el editor): se registra y se sigue.
    let lectura: Awaited<ReturnType<typeof leerPreparacionDe>> = null
    try {
      lectura = await leerPreparacionDe(teacher.id, { userId })
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/api/teacher/alumnos/[userId]', operation: 'GET_preparacion' })
    }
    return NextResponse.json({ ficha, hayLa051: lectura?.hayLa051 ?? false, grupos: lectura?.grupos ?? [] })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/alumnos/[userId]', operation: 'GET' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosLeerLaFichaProba },
      { status: 500 },
    )
  }
}

// LS404: texto recortado, con tope y sin caracteres de control (antes sólo el tope).
const contextoSchema = z.object({ contexto: textoSeguro({ max: LARGO_MAXIMO_CONTEXTO }) })

/**
 * PATCH /api/teacher/alumnos/[userId] — { classroomId, preparacion: { tipo, otro, fecha }, borrarFecha? } | { contexto }
 *
 * AE4: con la migración 051, guarda qué prepara (lista cerrada, «otro» y fecha)
 * en ESE grupo (`classroomId`, obligatorio; 400 si falta o no es un grupo del docente donde está el alumno); 400 con `errores` por campo.
 * `{ contexto }` (texto libre, migración 025) sigue aceptándose: es la válvula
 * para antes de la 051.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ userId: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })

  const { userId } = await params
  if (!esIdDeTexto(userId)) return NextResponse.json({ error: ERRORES_API.alumnoFueraDeTusGrupos }, { status: 404 })

  try {
    const cuerpo = await req.json().catch(() => null)

    if (cuerpo && typeof cuerpo === 'object' && 'preparacion' in cuerpo) {
      const validada = validarPreparacionDelPedido((cuerpo as { preparacion: unknown }).preparacion)
      if (!validada.ok) {
        return NextResponse.json({ error: Object.values(validada.errores)[0], errores: validada.errores }, { status: 400 })
      }
      const classroomId = Number((cuerpo as { classroomId?: unknown }).classroomId)
      if (!esIdDeLaBase(classroomId)) {
        return NextResponse.json({ error: FICHA_PREPARACION.errores.grupo }, { status: 400 })
      }
      if (!(await tieneLa051())) return NextResponse.json({ error: FICHA_PREPARACION.sinActualizar }, { status: 409 })
      const guardada = await guardarPreparacion(teacher.id, userId, validada.preparacion, classroomId)
      if (!guardada) return NextResponse.json({ error: FICHA_PREPARACION.errores.grupo }, { status: 400 })
      // EQC8.1: sólo cuando la borró; un pedido sin fecha no dice nada de la ficha.
      const borrarFecha = (cuerpo as { borrarFecha?: unknown }).borrarFecha === true && !validada.preparacion.fecha
      // `fichaSinFecha` false: la de la ficha era de otra materia y sigue.
      const fichaSinFecha = borrarFecha ? await borrarFechaDeLaFicha(teacher.id, { userId }, classroomId) : undefined
      return NextResponse.json({ preparacion: validada.preparacion, fichaSinFecha })
    }

    const datos = contextoSchema.safeParse(cuerpo)
    if (!datos.success) {
      const sinControles = datos.error.issues.some((i) => i.message === TEXTO_DE_CAMPO.controles)
      return NextResponse.json({ error: sinControles ? TEXTO_DE_CAMPO.controles : `Hasta ${LARGO_MAXIMO_CONTEXTO} caracteres.` }, { status: 400 })
    }

    const guardado = await guardarContexto(teacher.id, userId, datos.data.contexto)
    if (!guardado) return NextResponse.json({ error: ERRORES_API.alumnoFueraDeTusGrupos }, { status: 404 })
    return NextResponse.json({ contexto: datos.data.contexto })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/alumnos/[userId]', operation: 'PATCH' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosGuardarElCambio },
      { status: 500 },
    )
  }
}

/**
 * DELETE /api/teacher/alumnos/[userId]
 *
 * J1: quita al alumno de todos los grupos de este docente. Reversible: no se
 * borra nada de lo que respondió (lib/alumnos-docente-server.ts, quitarAlumno).
 */
export async function DELETE(_req: Request, { params }: { params: Promise<{ userId: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })

  const { userId } = await params
  if (!esIdDeTexto(userId)) return NextResponse.json({ error: ERRORES_API.alumnoFueraDeTusGrupos }, { status: 404 })

  try {
    const quitadas = await quitarAlumno(teacher.id, userId)
    if (quitadas === 0) return NextResponse.json({ error: ERRORES_API.alumnoFueraDeTusGrupos }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/alumnos/[userId]', operation: 'DELETE' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosQuitarlo },
      { status: 500 },
    )
  }
}
