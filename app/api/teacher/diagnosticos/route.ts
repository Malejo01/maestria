import { NextResponse } from 'next/server'
import { ID_MAXIMO_DE_LA_BASE, esIdDeLaBase, esIdDeTexto, idDeTextoSchema } from '@/lib/id-valido'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { bloqueoIndividual, bloqueoParaGenerar } from '@/lib/planes-server'
import { crearDiagnostico, diagnosticoDisponible, grupoDe, temasDificilesDe } from '@/lib/diagnostico-server'
import { leerEstadoDelDiagnostico } from '@/lib/diagnostico-estado-server'
import { grupoPropio } from '@/lib/diagnostico-grupo-server'
import { destinatarioDisponible } from '@/lib/destinatario-server'
import type { Destino } from '@/lib/fichas-server'
import { DIAGNOSTICO, PROGRAMA_PENDIENTE, ERRORES_API } from '@/lib/textos'
import { aulaSinPrograma } from '@/lib/aula-pendiente'

export const dynamic = 'force-dynamic'

function destinoDe(params: URLSearchParams | { alumno?: string; invitacion?: number }): Destino | null {
  const alumno = params instanceof URLSearchParams ? params.get('alumno') : params.alumno
  if (alumno) return esIdDeTexto(alumno) ? { userId: alumno } : null
  const invitacion = Number(params instanceof URLSearchParams ? params.get('invitacion') : params.invitacion)
  return esIdDeLaBase(invitacion) ? { invitacionId: invitacion } : null
}

/**
 * GET /api/teacher/diagnosticos?alumno=… | ?invitacion=…
 *
 * J4/J6: lo que la ficha necesita para "Armar diagnóstico" (el grupo, las
 * unidades de su materia, los temas que le cuestan) y los diagnósticos que ya
 * tiene con su resultado. `disponible: false` si la 027 no corrió.
 */
export async function GET(req: Request) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })
  const destino = destinoDe(new URL(req.url).searchParams)
  if (!destino) return NextResponse.json({ error: ERRORES_API.faltaElAlumno }, { status: 400 })

  try {
    const estado = await leerEstadoDelDiagnostico(teacher.id, destino)
    if (!estado) return NextResponse.json({ error: ERRORES_API.alumnoFueraDeTusGrupos }, { status: 404 })
    return NextResponse.json(estado)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/diagnosticos', operation: 'GET' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosLeerElDiagnosticoProba },
      { status: 500 },
    )
  }
}

const crearSchema = z.object({
  alumno: idDeTextoSchema.optional(),
  invitacion: z.number().int().positive().max(ID_MAXIMO_DE_LA_BASE).optional(),
  // L4: el diagnóstico o la práctica de un grupo entero (destinatario NULL).
  grupo: z.number().int().positive().max(ID_MAXIMO_DE_LA_BASE).optional(),
  modo: z.enum(['por_unidad', 'integral']),
})

/**
 * POST /api/teacher/diagnosticos — { alumno | invitacion, modo }
 *
 * Crea el diagnóstico de ESE alumno o invitación (L0: sólo para él, no para
 * el resto del grupo; sin la 028, 409). Los cuestionarios se generan después, uno
 * por pedido (POST /api/teacher/diagnosticos/[id]/cuestionarios), para que el
 * docente vea el avance y una falla no se lleve puestos a los demás.
 */
export async function POST(req: Request) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })
  const datos = crearSchema.safeParse(await req.json().catch(() => null))
  const destino = datos.success ? destinoDe(datos.data) : null
  const grupoId = datos.success ? datos.data.grupo : undefined
  if (!datos.success || (!destino && !grupoId)) return NextResponse.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })

  try {
    // Si ya no puede generar (plan vencido o tope), que se entere antes de crear nada.
    // L40-c: el del grupo, por su grupo; el de un alumno, por los grupos de ese alumno.
    const curso = destino
      ? { alumnoId: 'userId' in destino ? destino.userId : null, invitacionId: 'invitacionId' in destino ? destino.invitacionId : null }
      : { grupoId }
    const bloqueo = await bloqueoParaGenerar(teacher.id, teacher.email, {}, { cuestionario: true, curso })
    if (bloqueo) return bloqueo
    if (!(await diagnosticoDisponible())) {
      return NextResponse.json({ error: ERRORES_API.diagnosticoNoDisponible }, { status: 409 })
    }
    // L4: el del grupo no necesita la 028: es como fueron siempre las asignaciones.
    if (!destino) {
      const grupo = await grupoPropio(teacher.id, grupoId!)
      if (!grupo) return NextResponse.json({ error: ERRORES_API.eseGrupoNoEsTuyo }, { status: 404 })
      if (aulaSinPrograma(grupo.unidades)) {
        return NextResponse.json({ error: PROGRAMA_PENDIENTE.bloqueo.generar(grupo.materia) }, { status: 400 })
      }
      const diagnosticoId = await crearDiagnostico({
        teacherId: teacher.id,
        classroomId: grupo.classroomId,
        materiaId: grupo.materiaId,
        modo: datos.data.modo,
        destinatario: null,
      })
      return NextResponse.json({ diagnosticoId })
    }
    if (!(await destinatarioDisponible())) {
      return NextResponse.json({ error: DIAGNOSTICO.faltaActualizacion }, { status: 409 })
    }
    // B1: el diagnóstico de un alumno es una función individual (plan Particular).
    const soloParticular = await bloqueoIndividual(teacher.id, teacher.email, curso)
    if (soloParticular) return soloParticular
    const dificiles = await temasDificilesDe(teacher.id, destino)
    const grupo = await grupoDe(teacher.id, destino, dificiles.materiaId)
    if (!grupo) return NextResponse.json({ error: ERRORES_API.alumnoFueraDeTusGrupos }, { status: 404 })
    if (aulaSinPrograma(grupo.unidades)) {
      return NextResponse.json({ error: PROGRAMA_PENDIENTE.bloqueo.generar(grupo.materia) }, { status: 400 })
    }
    const diagnosticoId = await crearDiagnostico({
      teacherId: teacher.id,
      classroomId: grupo.classroomId,
      materiaId: grupo.materiaId,
      modo: datos.data.modo,
      destinatario: destino,
    })
    return NextResponse.json({ diagnosticoId })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/diagnosticos', operation: 'POST' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosCrearElDiagnosticoProba },
      { status: 500 },
    )
  }
}
