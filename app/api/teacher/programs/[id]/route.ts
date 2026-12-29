import { getViewer } from '@/lib/auth-session'
import { errorParaLog } from '@/lib/log-seguro'
import { NextResponse } from 'next/server'
import { captureRouteFailure } from '@/lib/observability'
import { sql } from '@/lib/db'
import { completarAreaDelPrograma } from '@/lib/area-del-programa'
import { upsertTeacherSubject } from '@/lib/subjects'
import { resolveGradoForNivel } from '@/lib/grado-server'
import { parseCreatedFrom, parseNivel, withDerivedPedagogyProfile } from '@/lib/teacher-programs'
import { CODIGO_TOPE, errorDeTopesDePrograma, TOPES_DOCENTE } from '@/lib/topes-docente'
import { identificadorCorto, leerCampo, mensajeDeCampo } from '@/lib/texto-de-campo'
import type { PedagogyProfile, ProgramUnit, SubjectColorName, SubjectIconName } from '@/lib/types'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { esDocenteEnLaBase } from '@/lib/es-docente-server'
import { ERRORES_API, MATERIA_DEL_INSTITUTO } from '@/lib/textos'
import { esMateriaDelInstituto, esMateriaDelInstitutoOFalla } from '@/lib/materia-del-instituto-server'
import { esIdDeLaBase } from '@/lib/id-valido'

async function getTeacherProgram(programId: number, userId: string) {
  const rows = await sql`
    SELECT id, user_id, subject_name, icon_name, color_name, pedagogy_profile, units, source_file_name, created_at,
           nivel, grado, jurisdiccion, created_from
    FROM teacher_programs
    WHERE id = ${programId} AND user_id = ${userId} AND status = 'active'
    LIMIT 1
  `

  return rows[0] || null
}

/**
 * Ronda T · A2: un programa guardado antes de la ronda T no tiene área. Se
 * infiere al abrirlo y se guarda esa primera vez (sólo si sigue sin área: no
 * pisa lo que otra pestaña haya guardado). Si no se puede guardar, se
 * devuelve igual con el área inferida.
 */
async function conAreaGuardada(program: Record<string, unknown>, userId: string) {
  const perfil = (program.pedagogy_profile ?? {}) as PedagogyProfile
  const conArea = completarAreaDelPrograma({
    materia: String(program.subject_name ?? ''),
    carrera: perfil?.degree,
    perfil,
    unidades: Array.isArray(program.units) ? (program.units as ProgramUnit[]) : [],
  })
  if (!conArea.cambio) return program
  try {
    await sql`
      UPDATE teacher_programs
      SET pedagogy_profile = ${JSON.stringify(conArea.perfil)}, units = ${JSON.stringify(conArea.unidades)}
      WHERE id = ${Number(program.id)} AND user_id = ${userId}
        AND (pedagogy_profile ->> 'area') IS NULL
    `
  } catch (error) {
    console.error('No se pudo guardar el área inferida del programa', errorParaLog(error))
  }
  return { ...program, pedagogy_profile: conArea.perfil, units: conArea.unidades }
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer()
  const userId = viewer && !viewer.isGuest ? viewer.id : null

  if (!userId) {
    return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  }

  try {
    const isTeacher = await esDocenteEnLaBase(userId)
    if (!isTeacher) {
      return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenConsultarMaterias }, { status: 403 })
    }

    const { id } = await params
    const programId = Number(id)
    if (!esIdDeLaBase(programId)) {
      return NextResponse.json({ error: ERRORES_API.materiaNoValida }, { status: 400 })
    }

    const program = await getTeacherProgram(programId, userId)
    if (!program) {
      return NextResponse.json({ error: ERRORES_API.materiaNoEncontrada }, { status: 404 })
    }

    return NextResponse.json({ program: await conAreaGuardada(program, userId) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/programs/[id]', operation: 'GET' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosObtenerLaMateriaProba },
      { status: 500 }
    )
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer()
  const userId = viewer && !viewer.isGuest ? viewer.id : null

  if (!userId) {
    return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  }

  try {
    const isTeacher = await esDocenteEnLaBase(userId)
    if (!isTeacher) {
      return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenEditarMaterias }, { status: 403 })
    }

    const { id } = await params
    const programId = Number(id)
    if (!esIdDeLaBase(programId)) {
      return NextResponse.json({ error: ERRORES_API.materiaNoValida }, { status: 400 })
    }

    const existingProgram = await getTeacherProgram(programId, userId)
    if (!existingProgram) {
      return NextResponse.json({ error: ERRORES_API.materiaNoEncontrada }, { status: 404 })
    }

    // L48-6 (J3): el formulario manda el nombre y el programa juntos: no se edita nada.
    if (await esMateriaDelInstituto(userId, programId)) {
      return NextResponse.json({ error: MATERIA_DEL_INSTITUTO.noSeEdita }, { status: 403 })
    }

    const body = await leerCuerpoJson(req)
    if (!body) return pedidoIlegible()

    // LS404: el nombre, texto y sin caracteres de control. Un nombre viejo que ya los traía se puede reenviar igual.
    const nombreViejo = String(existingProgram.subject_name)
    const mismoNombre = typeof body?.subjectName === 'string' && body.subjectName.trim() === nombreViejo.trim()
    const nombreLeido = body?.subjectName && !mismoNombre ? leerCampo(body.subjectName, { max: Infinity }) : null
    if (nombreLeido && !nombreLeido.ok) {
      return NextResponse.json({ error: mensajeDeCampo(nombreLeido.motivo, TOPES_DOCENTE.nombreDeMateria) }, { status: 400 })
    }
    const subjectName = nombreLeido?.ok ? nombreLeido.valor : body?.subjectName ? body.subjectName.trim() : nombreViejo
    const iconName = identificadorCorto(body?.iconName, String(existingProgram.icon_name)) as SubjectIconName
    const colorName = identificadorCorto(body?.colorName, String(existingProgram.color_name)) as SubjectColorName
    const units = (Array.isArray(body?.units) ? body.units : existingProgram.units) as ProgramUnit[]
    const pedagogyProfile = (body?.pedagogyProfile || existingProgram.pedagogy_profile) as PedagogyProfile

    // nivel/grado/jurisdiccion are only overwritten when the caller sends them,
    // so a partial PATCH from an older client can't wipe them.
    const nivel = body?.nivel === undefined ? parseNivel(existingProgram.nivel) : parseNivel(body.nivel)
    // LS404b: la jurisdicción guardada se puede reenviar igual (el asistente la manda siempre), como el nombre.
    const mismaJurisdiccion = typeof body?.jurisdiccion === 'string' && existingProgram.jurisdiccion != null && body.jurisdiccion.trim() === String(existingProgram.jurisdiccion).trim()
    const jurisdiccionLeida = body?.jurisdiccion === undefined || body.jurisdiccion === null || mismaJurisdiccion ? null : leerCampo(body.jurisdiccion, { max: TOPES_DOCENTE.jurisdiccion })
    if (jurisdiccionLeida && !jurisdiccionLeida.ok) {
      return NextResponse.json({ error: mensajeDeCampo(jurisdiccionLeida.motivo, TOPES_DOCENTE.jurisdiccion) }, { status: 400 })
    }
    const jurisdiccion =
      body?.jurisdiccion === undefined
        ? (existingProgram.jurisdiccion as string | null)
        : mismaJurisdiccion
          ? (existingProgram.jurisdiccion as string | null)
          : jurisdiccionLeida?.valor || null
    // Re-resolved even when the client didn't send grado: editing a program
    // created before this normalization existed is what repairs its "6".
    const grado = await resolveGradoForNivel(
      nivel,
      body?.grado === undefined ? (existingProgram.grado as string | null) : (body.grado ?? null),
      jurisdiccion ?? undefined
    )
    const createdFrom = parseCreatedFrom(
      body?.createdFrom,
      parseCreatedFrom(existingProgram.created_from)
    )

    if (!subjectName) {
      return NextResponse.json({ error: ERRORES_API.laMateriaEsObligatoria }, { status: 400 })
    }

    if (body?.nivel && !nivel) {
      return NextResponse.json({ error: ERRORES_API.elNivelDebeSerPrimarioSecundario }, { status: 400 })
    }

    if (!Array.isArray(units) || units.length === 0) {
      return NextResponse.json({ error: ERRORES_API.faltaAlMenosUnaUnidad }, { status: 400 })
    }

    // LS273b: cada campo se mide sólo si viene, y lo ya guardado que pasa un tope se puede editar mientras no crezca.
    const unidadesGuardadas = Array.isArray(existingProgram.units) ? (existingProgram.units as unknown[]) : null
    const excedido = errorDeTopesDePrograma(
      {
        subjectName: body?.subjectName ? subjectName : undefined,
        units: Array.isArray(body?.units) ? units : undefined,
      },
      {
        nombreDeMateria: String(existingProgram.subject_name ?? ''),
        unidades: unidadesGuardadas?.length,
        caracteresDeUnidades: JSON.stringify(existingProgram.units ?? null).length,
      },
    )
    if (excedido) return NextResponse.json({ error: excedido, codigo: CODIGO_TOPE }, { status: 400 })

    // Ronda T · A2: el área y el carácter de cada unidad, siempre completos.
    // Lo inferido se vuelve a inferir (el nombre pudo cambiar); lo de la IA
    // y lo elegido a mano, no.
    const perfilBase = withDerivedPedagogyProfile(pedagogyProfile, nivel, grado)
    const conArea = completarAreaDelPrograma({
      materia: subjectName,
      carrera: pedagogyProfile?.degree,
      perfil:
        perfilBase.areaOrigen === 'inferida'
          ? { ...perfilBase, area: undefined, areaConfianza: undefined, areaOrigen: undefined }
          : perfilBase,
      unidades: units,
    })
    const resolvedProfile = conArea.perfil
    const unitsConCaracter = conArea.unidades

    const requiredPedagogy = [
      resolvedProfile?.level,
      resolvedProfile?.degree,
      resolvedProfile?.academicYear,
      resolvedProfile?.complexity,
      resolvedProfile?.assessmentStyle,
      // AS4: la metodología es opcional (vacía no rompe: pedagogyProfileToContext la omite).
    ]

    if (requiredPedagogy.some((value) => !value || String(value).trim().length === 0)) {
      return NextResponse.json({ error: ERRORES_API.completaTodosLosCamposObligatoriosDe }, { status: 400 })
    }

    const rows = await sql`
      UPDATE teacher_programs
      SET
        subject_name = ${subjectName},
        icon_name = ${iconName},
        color_name = ${colorName},
        pedagogy_profile = ${JSON.stringify(resolvedProfile)},
        units = ${JSON.stringify(unitsConCaracter)},
        nivel = ${nivel},
        grado = ${grado},
        jurisdiccion = ${jurisdiccion},
        created_from = ${createdFrom},
        updated_at = NOW()
      WHERE id = ${programId} AND user_id = ${userId}
      RETURNING id, user_id, subject_name, icon_name, color_name, pedagogy_profile, units, source_file_name, created_at,
                nivel, grado, jurisdiccion, created_from
    `

    try {
      await upsertTeacherSubject({
        programId,
        subjectName,
        iconName,
        colorName,
        nivel,
      })
    } catch (registryError) {
      console.error('No se pudo actualizar la materia en el indice de materias', errorParaLog(registryError))
    }

    return NextResponse.json({ program: rows[0] })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/programs/[id]', operation: 'PATCH' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosActualizarLaMateriaProba },
      { status: 500 }
    )
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer()
  const userId = viewer && !viewer.isGuest ? viewer.id : null

  if (!userId) {
    return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  }

  try {
    const isTeacher = await esDocenteEnLaBase(userId)
    if (!isTeacher) {
      return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenEliminarMaterias }, { status: 403 })
    }

    const { id } = await params
    const programId = Number(id)
    if (!esIdDeLaBase(programId)) {
      return NextResponse.json({ error: ERRORES_API.materiaNoValida }, { status: 400 })
    }

    // L51 (J3): se llevaría en cascada el grupo con sus alumnos. Solo contesta que sí para una materia propia.
    if (await esMateriaDelInstitutoOFalla(userId, programId)) {
      return NextResponse.json({ error: MATERIA_DEL_INSTITUTO.noSeEdita }, { status: 403 })
    }

    const deletedRows = await sql`
      DELETE FROM teacher_programs
      WHERE id = ${programId} AND user_id = ${userId}
      RETURNING id
    `

    if (deletedRows.length === 0) {
      return NextResponse.json({ error: ERRORES_API.materiaNoEncontrada }, { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/programs/[id]', operation: 'DELETE' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosEliminarLaMateriaProba },
      { status: 500 }
    )
  }
}
