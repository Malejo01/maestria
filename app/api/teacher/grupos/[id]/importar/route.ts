import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { borrarInvitaciones, crearInvitaciones, leerGrupoParaImportar } from '@/lib/importar-alumnos-server'
import { TOPE_POR_PEDIDO, normalizarNombreImportado, planearImportacion, lugarEnElCurso, ocupadosPorNombre, quienFrena } from '@/lib/importar-alumnos'
import { lugaresParaImportar } from '@/lib/planes-server'
import { marcarHitoDespues } from '@/lib/hitos-server'
import { gruposDelCursoDeLaDocente } from '@/lib/grupo-del-curso-server'
import { IMPORTAR_ALUMNOS as T, CURSO_DEL_INSTITUTO, ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/** El menor de dos lugares libres; `null` = sin tope. */
const menorLugar = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.min(a, b))

const idDe = async (params: Promise<{ id: string }>) => {
  const id = Number((await params).id)
  return esIdDeLaBase(id) ? id : null
}

/**
 * GET /api/teacher/grupos/[id]/importar
 *
 * AP1: lo que la vista previa necesita de ese grupo: los nombres que ya están
 * (alumnos e invitaciones), cuántos lugares quedan (`libres`, null = sin tope)
 * y el cuerpo del muro/límite para mostrar si la lista no entra.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })
  const grupoId = await idDe(params)
  if (!grupoId) return NextResponse.json({ error: T.errores.grupo, codigo: 'grupo_invalido' }, { status: 400 })

  try {
    const grupo = await leerGrupoParaImportar(teacher.id, grupoId)
    if (!grupo) return NextResponse.json({ error: T.errores.noEsTuyo }, { status: 404 })
    const lugares = await lugaresParaImportar(teacher.id, teacher.email, grupo.id)
    // LS1: además del cupo del plan, el curso tiene su propio tope (Aula).
    const enElCurso = lugarEnElCurso(lugares.porCurso ?? null, lugares.ocupadosEnElCurso ?? ocupadosPorNombre(grupo.existentes))
    const libres = menorLugar(lugares.libres, enElCurso)
    const frena = quienFrena(lugares.libres, enElCurso)
    return NextResponse.json({
      grupo: { id: grupo.id, nombre: grupo.nombre },
      existentes: grupo.existentes,
      libres,
      // Si frena el curso, el muro del plan no corresponde.
      limite: frena === 'curso' ? null : lugares.limite,
      frena,
      topeCurso: frena === 'curso' ? (lugares.porCurso ?? null) : null,
    })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/grupos/[id]/importar', operation: 'GET' })
    return NextResponse.json({ error: T.errores.leer, codigo: 'no_se_pudo_leer' }, { status: 500 })
  }
}

const cuerpoSchema = z.object({ nombres: z.array(z.string().max(200)).min(1).max(TOPE_POR_PEDIDO * 5) })

/**
 * POST /api/teacher/grupos/[id]/importar   { nombres: string[] }
 *
 * AP1: crea las invitaciones del grupo de una vez (una sola sentencia). El
 * servidor decide otra vez, sin confiar en la vista previa: repetidos, los que
 * ya están, y el cupo (los que no entran no se crean). Hasta 200 por pedido.
 * Responde cuántos se crearon y cuáles se saltearon, con el motivo. Si no entra
 * ninguno por el cupo, 402 con el cuerpo que la UI sabe leer.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: ERRORES_API.soloDocentes }, { status: 403 })
  const grupoId = await idDe(params)
  if (!grupoId) return NextResponse.json({ error: T.errores.grupo, codigo: 'grupo_invalido' }, { status: 400 })

  const cuerpo = cuerpoSchema.safeParse(await req.json().catch(() => null))
  if (!cuerpo.success) return NextResponse.json({ error: T.errores.vacio }, { status: 400 })
  const nombres = cuerpo.data.nombres.map(normalizarNombreImportado).filter(Boolean)
  if (nombres.length === 0) return NextResponse.json({ error: T.errores.vacio }, { status: 400 })
  if (nombres.length > TOPE_POR_PEDIDO) return NextResponse.json({ error: T.errores.tope(TOPE_POR_PEDIDO) }, { status: 400 })

  try {
    const grupo = await leerGrupoParaImportar(teacher.id, grupoId)
    if (!grupo) return NextResponse.json({ error: T.errores.noEsTuyo }, { status: 404 })
    // L59 (K9): a un grupo de un curso del instituto no se le cargan nombres (esas invitaciones no abren sin el link del curso).
    if ((await gruposDelCursoDeLaDocente(teacher.id)).grupos.includes(grupo.id)) {
      return NextResponse.json({ error: CURSO_DEL_INSTITUTO.mandarElLinkDelCurso, soloPorElInstituto: true }, { status: 409 })
    }

    const lugares = await lugaresParaImportar(teacher.id, teacher.email, grupo.id)
    const enElCurso = lugarEnElCurso(lugares.porCurso ?? null, lugares.ocupadosEnElCurso ?? ocupadosPorNombre(grupo.existentes))
    const libres = menorLugar(lugares.libres, enElCurso)
    const frena = quienFrena(lugares.libres, enElCurso)
    // Si el que frena es el curso (y no el plan), el muro del plan no corresponde: el docente tiene cupo en otros cursos.
    const limite = frena === 'curso' ? null : lugares.limite
    const topeCurso = frena === 'curso' ? (lugares.porCurso ?? null) : null
    const plan = planearImportacion(nombres, grupo.existentes, libres)
    if (plan.crear.length === 0 && plan.saltados.some((s) => s.motivo === 'sin_cupo') && limite) {
      return NextResponse.json({ ...limite, saltados: plan.saltados, frena }, { status: 402 })
    }

    const ids = await crearInvitaciones(grupo.id, plan.crear)
    let creados = ids.length
    const saltados = [...plan.saltados]
    // Lo que frena al final: puede cambiar si la carrera la pierde el curso y no el plan (o al revés).
    let limiteFinal = limite
    let frenaFinal = frena
    let topeFinal = topeCurso

    // Carrera por el cupo: otro pedido (u otro «Agregar alumno») pudo entrar entre
    // que contamos y que insertamos. Recontamos con lo ya insertado; si nos pasamos,
    // deshacemos los últimos de los que acabamos de crear. LS13: se recuentan los DOS topes,
    // el del plan y el del curso (Aula); se deshace lo que pasa del que más se pasó.
    if (ids.length > 0 && (lugares.libres !== null || lugares.porCurso != null)) {
      const despues = await lugaresParaImportar(teacher.id, teacher.email, grupo.id)
      const excesoPlan = despues.holgura != null && despues.holgura < 0 ? -despues.holgura : 0
      const excesoCurso = despues.porCurso != null && despues.ocupadosEnElCurso != null ? Math.max(0, despues.ocupadosEnElCurso - despues.porCurso) : 0
      const exceso = Math.min(Math.max(excesoPlan, excesoCurso), ids.length)
      if (exceso > 0) {
        await borrarInvitaciones(grupo.id, ids.slice(-exceso))
        for (const nombre of plan.crear.slice(-exceso)) saltados.push({ nombre, motivo: 'sin_cupo' })
        creados -= exceso
        // Si empatan, manda el plan: si el plan también se pasó, el docente tiene que ver su muro (402), no el aviso del curso.
        if (excesoCurso > excesoPlan) {
          frenaFinal = 'curso'
          limiteFinal = null
          topeFinal = despues.porCurso ?? null
        } else {
          frenaFinal = 'plan'
          limiteFinal = despues.limite
          topeFinal = null
        }
      }
    }

    const huboSinCupo = saltados.some((s) => s.motivo === 'sin_cupo')
    if (creados === 0 && huboSinCupo && limiteFinal) {
      return NextResponse.json({ ...limiteFinal, saltados, frena: frenaFinal }, { status: 402 })
    }
    if (creados > 0) marcarHitoDespues(teacher.id, 'primer_alumno', { deGrupo: grupo.id }) // AW1
    return NextResponse.json({ creados, saltados, limite: huboSinCupo ? limiteFinal : null, frena: huboSinCupo ? frenaFinal : null, topeCurso: huboSinCupo ? topeFinal : null })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/grupos/[id]/importar', operation: 'POST' })
    return NextResponse.json({ error: T.errores.crear }, { status: 500 })
  }
}
