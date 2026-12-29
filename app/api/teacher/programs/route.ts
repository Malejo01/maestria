import { getViewer } from '@/lib/auth-session'
import { errorParaLog } from '@/lib/log-seguro'
import { NextResponse } from 'next/server'
import { captureRouteFailure } from '@/lib/observability'
import { sql } from '@/lib/db'
import { completarAreaDelPrograma } from '@/lib/area-del-programa'
import { upsertTeacherSubject } from '@/lib/subjects'
import { DEFAULT_JURISDICTION } from '@/lib/curriculum-config'
import { resolveGradoForNivel } from '@/lib/grado-server'
import { parseCreatedFrom, parseNivel, withDerivedPedagogyProfile } from '@/lib/teacher-programs'
import type { PedagogyProfile, ProgramUnit, SubjectColorName, SubjectIconName } from '@/lib/types'
import { bloqueoParaGenerar } from '@/lib/planes-server'
import { cursosSinPlan } from '@/lib/plan-del-curso-server'
import { marcarHitoDespues } from '@/lib/hitos-server'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { CODIGO_TOPE, errorDeTopesDePrograma, pesoValido, TOPES_DOCENTE } from '@/lib/topes-docente'
import { identificadorCorto, leerCampo, mensajeDeCampo, metadatoLimpio } from '@/lib/texto-de-campo'
import { esDocenteEnLaBase } from '@/lib/es-docente-server'
import { tieneLa051 } from '@/lib/preparacion-server'
import { ERRORES_API } from '@/lib/textos'

export async function GET(req: Request) {
  const viewer = await getViewer()
  const userId = viewer && !viewer.isGuest ? viewer.id : null

  if (!userId) {
    return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  }

  try {
    const isTeacher = await esDocenteEnLaBase(userId)
    if (!isTeacher) {
      return NextResponse.json({ programs: [] })
    }

    // Widest query first (after migration 014), then degrade one migration at a
    // time so a dashboard on an un-migrated DB still lists its programs.
    let programs: Awaited<ReturnType<typeof sql>>
    try {
      programs = await sql`
        SELECT id, user_id, subject_name, icon_name, color_name, pedagogy_profile, units, source_file_name, created_at,
               nivel, grado, jurisdiccion, created_from
        FROM teacher_programs
        WHERE user_id = ${userId} AND status = 'active'
          -- E1: la materia personal (modo autodidacta) no es una materia del docente.
          AND COALESCE((to_jsonb(teacher_programs) ->> 'personal')::boolean, false) = false
        ORDER BY created_at DESC
      `
    } catch {
      try {
        programs = await sql`
          SELECT id, user_id, subject_name, icon_name, color_name, pedagogy_profile, units, source_file_name, created_at
          FROM teacher_programs
          WHERE user_id = ${userId} AND status = 'active'
            AND COALESCE((to_jsonb(teacher_programs) ->> 'personal')::boolean, false) = false
          ORDER BY created_at DESC
        `
      } catch {
        programs = await sql`
          SELECT id, user_id, subject_name, pedagogy_profile, units, source_file_name, created_at
          FROM teacher_programs
          WHERE user_id = ${userId} AND status = 'active'
            AND COALESCE((to_jsonb(teacher_programs) ->> 'personal')::boolean, false) = false
          ORDER BY created_at DESC
        `
      }
    }

    const { searchParams } = new URL(req.url)
    const nameFilter = searchParams.get('name')?.trim().toLowerCase() || ''
    const levelFilter = searchParams.get('level')?.trim().toLowerCase() || ''
    const degreeFilter = searchParams.get('degree')?.trim().toLowerCase() || ''
    const createdAfter = searchParams.get('createdAfter')?.trim() || ''

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- la fila SQL llega sin tipo y se lee campo por campo; tiparla obliga a reescribir su consumo
    const filteredPrograms = programs.filter((program: Record<string, any>) => {
      const pedagogyProfile = (program.pedagogy_profile || {}) as PedagogyProfile
      const matchesName = nameFilter.length === 0 || String(program.subject_name || '').toLowerCase().includes(nameFilter)
      // Post-014 programs carry nivel in its own column; older ones only have
      // the free-text profile level, so the filter has to look at both.
      const levelHaystack = `${program.nivel ?? ''} ${pedagogyProfile.level ?? ''}`.toLowerCase()
      const matchesLevel = levelFilter.length === 0 || levelHaystack.includes(levelFilter)
      const matchesDegree = degreeFilter.length === 0 || String(pedagogyProfile.degree || '').toLowerCase().includes(degreeFilter)

      const createdAtTime = new Date(program.created_at).getTime()
      const createdAfterTime = createdAfter.length > 0 ? new Date(createdAfter).getTime() : Number.NaN
      const matchesDate = Number.isNaN(createdAfterTime) || createdAtTime >= createdAfterTime

      return matchesName && matchesLevel && matchesDegree && matchesDate
    })

    // Ronda T · A2: en la lista, el área se completa en memoria (se guarda al
    // abrir o editar el programa: GET y PATCH de /api/teacher/programs/[id]).
    const conArea = filteredPrograms.map((program: Record<string, unknown>) => {
      const perfil = (program.pedagogy_profile || {}) as PedagogyProfile
      const completo = completarAreaDelPrograma({
        materia: String(program.subject_name || ''),
        carrera: perfil.degree,
        perfil,
        unidades: Array.isArray(program.units) ? (program.units as ProgramUnit[]) : [],
      })
      return completo.cambio ? { ...program, pedagogy_profile: completo.perfil, units: completo.unidades } : program
    })

    // EQC8.1: sin materias, la barra necesita saber si igual se puede cargar un alumno (051).
    const hayLa051 = programs.length === 0 ? await tieneLa051().catch(() => false) : undefined
    // L48-6 (J3): la pantalla no ofrece editar ni sumar grupos a la materia de un curso del instituto.
    const delInstituto = (await cursosSinPlan(userId)).materias
    const programas = conArea.map((p: Record<string, unknown>) => (delInstituto.includes(Number(p.id)) ? { ...p, delInstituto: true } : p))
    return NextResponse.json({ programs: programas, hayLa051 })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/programs', operation: 'GET' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosObtenerLasMateriasProba },
      { status: 500 }
    )
  }
}

export async function POST(req: Request) {
  const viewer = await getViewer()
  const userId = viewer && !viewer.isGuest ? viewer.id : null

  if (!viewer || !userId) {
    return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  }

  try {
    const isTeacher = await esDocenteEnLaBase(userId)
    if (!isTeacher) {
      return NextResponse.json({ error: ERRORES_API.soloDocentesPuedenCrearMaterias }, { status: 403 })
    }

    // Plan vencido: modo solo lectura (lib/planes.ts).
    const bloqueo = await bloqueoParaGenerar(userId, viewer.email ?? null)
    if (bloqueo) return bloqueo

    const body = await leerCuerpoJson(req)
    if (!body) return pedidoIlegible()
    // LS404: el nombre, texto y sin caracteres de control (el vacío y el largo los dicen los mensajes de más abajo).
    const nombreLeido = leerCampo(body?.subjectName, { max: Infinity })
    if (!nombreLeido.ok) return NextResponse.json({ error: mensajeDeCampo(nombreLeido.motivo, TOPES_DOCENTE.nombreDeMateria) }, { status: 400 })
    const subjectName = nombreLeido.valor
    const units = body?.units as ProgramUnit[]
    const pedagogyProfile = body?.pedagogyProfile as PedagogyProfile
    // LS404: metadatos del archivo subido: sin controles y con tope (un nombre de archivo no pasa de 255).
    const sourceFileName = metadatoLimpio(body?.sourceFileName, 255)
    const sourceMimeType = metadatoLimpio(body?.sourceMimeType, 100)
    const sourceFileSizeBytes = pesoValido(body?.sourceFileSizeBytes)
    const iconName = identificadorCorto(body?.iconName, 'book-open') as SubjectIconName
    const colorName = identificadorCorto(body?.colorName, 'teal') as SubjectColorName
    const nivel = parseNivel(body?.nivel)
    const jurisdiccionLeida = body?.jurisdiccion ? leerCampo(body.jurisdiccion, { max: TOPES_DOCENTE.jurisdiccion }) : null
    if (jurisdiccionLeida && !jurisdiccionLeida.ok) {
      return NextResponse.json({ error: mensajeDeCampo(jurisdiccionLeida.motivo, TOPES_DOCENTE.jurisdiccion) }, { status: 400 })
    }
    const jurisdiccion = jurisdiccionLeida?.valor || DEFAULT_JURISDICTION
    // Snap "6" / "sexto" to the curriculum's own "6to Año" — grado is a join
    // key, and a mismatched spelling silently empties the topic panel.
    const grado = await resolveGradoForNivel(nivel, body?.grado ?? null, jurisdiccion)
    const createdFrom = parseCreatedFrom(body?.createdFrom, sourceFileName ? 'upload' : 'manual')

    if (!subjectName) {
      return NextResponse.json({ error: ERRORES_API.laMateriaEsObligatoria }, { status: 400 })
    }

    if (body?.nivel && !nivel) {
      return NextResponse.json({ error: ERRORES_API.elNivelDebeSerPrimarioSecundario }, { status: 400 })
    }

    if (!Array.isArray(units) || units.length === 0) {
      return NextResponse.json({ error: ERRORES_API.faltaAlMenosUnaUnidad }, { status: 400 })
    }

    // LS273: topes de tamaño antes de tocar la base.
    const excedido = errorDeTopesDePrograma({ subjectName, units })
    if (excedido) return NextResponse.json({ error: excedido, codigo: CODIGO_TOPE }, { status: 400 })

    // Ronda T · A2: el área y el carácter de cada unidad, siempre completos.
    const conArea = completarAreaDelPrograma({
      materia: subjectName,
      carrera: pedagogyProfile?.degree,
      perfil: withDerivedPedagogyProfile(pedagogyProfile, nivel, grado),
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
      INSERT INTO teacher_programs (
        user_id,
        subject_name,
        icon_name,
        color_name,
        pedagogy_profile,
        units,
        source_file_name,
        source_mime_type,
        source_file_size_bytes,
        source_expires_at,
        nivel,
        grado,
        jurisdiccion,
        created_from,
        status,
        created_at,
        updated_at
      )
      VALUES (
        ${userId},
        ${subjectName},
        ${iconName},
        ${colorName},
        ${JSON.stringify(resolvedProfile)},
        ${JSON.stringify(unitsConCaracter)},
        ${sourceFileName},
        ${sourceMimeType},
        ${sourceFileSizeBytes},
        NOW() + INTERVAL '24 hours',
        ${nivel},
        ${grado},
        ${jurisdiccion},
        ${createdFrom},
        'active',
        NOW(),
        NOW()
      )
      RETURNING id, user_id, subject_name, icon_name, color_name, pedagogy_profile, units, source_file_name, created_at,
                nivel, grado, jurisdiccion, created_from
    `

    const createdProgram = rows[0]
    marcarHitoDespues(userId, 'primera_materia') // AW1

    try {
      await upsertTeacherSubject({
        programId: Number(createdProgram.id),
        subjectName,
        iconName,
        colorName,
        nivel,
      })
    } catch (registryError) {
      console.error('No se pudo registrar la materia en el indice de materias', errorParaLog(registryError))
    }

    return NextResponse.json({ program: createdProgram })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/programs', operation: 'POST' })
    return NextResponse.json(
      { error: ERRORES_API.noPudimosCrearLaMateriaProba },
      { status: 500 }
    )
  }
}
