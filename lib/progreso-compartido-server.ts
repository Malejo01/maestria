import { fechaDeColumna } from '@/lib/fecha-de-columna'
import { sql } from '@/lib/db'
import { diaArgentino } from '@/lib/autodidacta'
import { claveDeConsentimiento, consentimientoVigente, decideNombreDesde, armarVistaDelPrograma, type AlumnoCrudo, type Consentimiento, type ResultadoCrudo, type UnidadBase, type VistaDelPrograma } from '@/lib/progreso-compartido'
import type { DecideNombre } from '@/lib/opiniones'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'
import { cursosDisponibles, tieneLa076, tieneLa076ParaLeer } from '@/lib/cursos-institucion-server'
import { consentimientoDelCursoVigente, cursosActivos } from '@/lib/cursos-institucion'
import { totalesDeLinkActivos } from '@/lib/coordinacion-vista'
import { leerRespuestasDeExamen } from '@/lib/resultados-de-examen-server'

/**
 * BR3 · Lo que toca la base del consentimiento de compartir el progreso (columnas de la migración 071).
 *
 * La válvula: sin la 071 (columna inexistente, 42703, o tabla, 42P01) no hay materias enlazadas:
 * `leerConsentimiento` devuelve null, `cambiarConsentimiento` 'sin_migracion', la vista queda vacía y
 * el nombre nunca se muestra. Nada da 500 por eso.
 *
 * BZ1 (076): este consentimiento es el de BR3, cuyo destinatario es el admin. Una materia en un curso (`curso_id`) tiene otro
 * destinatario (la docente del curso): el admin no ve su nombre ni su consentimiento (el CASE del nombre, `consentimientoDe`
 * y `decideNombreConsentido`), pero los conteos sin nombre la siguen sumando, así que el WHERE de la vista NO filtra por curso.
 * Y `cambiarConsentimiento` no la toca. Sin la 076, todo queda como antes (`tieneLa076()`).
 */
const faltaLaMigracion = (e: unknown) => esFaltaDeMigracion(e)
const iso = (v: unknown) => (v ? new Date(String(v)).toISOString() : null)

export interface EstadoDelConsentimiento extends Consentimiento {
  /** true: la materia vino de un programa compartido (solo ésas muestran «Compartir con tu profe»). */
  deProgramaCompartido: boolean
  /** Lo que de verdad se comparte hoy. */
  vigente: boolean
  /**
   * BZ2 · El curso del instituto en el que está la materia (con los cursos disponibles), o null. Si lo hay, `compartir` y `vigente`
   * son el consentimiento hacia la DOCENTE del curso, no el de BR3.
   */
  curso: { id: number; nombre: string; docente: string; activo: boolean; /** E11 · La docente del curso además coordina el instituto. */ coordina?: true; /** L40-d · La coordinación ve totales (variable prendida). */ totales?: true } | null
  /**
   * BZ2 · La casilla de BR3 («Compartir con tu profe», cuyo destinatario es el admin) no se muestra: la materia está en un curso o
   * viene de un programa asignado a un instituto y los cursos están disponibles (ahí «tu profe» sería el admin). No se oculta si
   * hoy se comparte (hay que poder dejar de compartir).
   */
  ocultaLaCasillaDeBR3: boolean
}

/** null si la materia no es suya (o sin la 071). */
export async function leerConsentimiento(userId: string, materiaId: number): Promise<EstadoDelConsentimiento | null> {
  try {
    const [f] = (await sql`
      SELECT programa_compartido_id, compartir_con_profe, compartido_en, retirado_en
      FROM teacher_programs WHERE id = ${materiaId} AND user_id = ${userId} AND personal = TRUE
    `) as Record<string, unknown>[]
    if (!f) return null
    const c: Consentimiento = { compartir: f.compartir_con_profe === true, compartidoEn: iso(f.compartido_en), retiradoEn: iso(f.retirado_en) }
    let vigente = consentimientoVigente(c)
    let curso: EstadoDelConsentimiento['curso'] = null
    let oculta = false
    // BZ2 · Sin las llaves de los cursos (o sin la 076) no se pregunta nada más: todo como antes.
    if (cursosActivos() && (await cursosDisponibles())) {
      const [x] = (await sql`
        SELECT p.institucion_id, t.curso_id, t.consentimiento_version, c.nombre AS curso, COALESCE(NULLIF(TRIM(d.name), ''), 'tu docente') AS docente,
               (c.id IS NOT NULL AND c.cerrado_el IS NULL AND c.docente_id IS NOT NULL) AS activo,
               m.rol AS rol_docente
        FROM teacher_programs t
        LEFT JOIN programas_compartidos p ON p.id = t.programa_compartido_id
        LEFT JOIN cursos_institucion c ON c.id = t.curso_id
        LEFT JOIN users d ON d.id = c.docente_id
        LEFT JOIN miembros_institucion m ON m.user_id = c.docente_id AND m.institucion_id = c.institucion_id
        WHERE t.id = ${materiaId} AND t.user_id = ${userId} AND t.personal = TRUE
      `) as Record<string, unknown>[]
      // «En un curso» es `curso_id IS NOT NULL`, aunque la docente ya no exista (cuenta borrada): se puede salir y no hay casilla de BR3.
      if (x?.curso_id != null) curso = { id: Number(x.curso_id), nombre: String(x.curso ?? ''), docente: String(x.docente), activo: x.activo === true, ...(x.rol_docente === 'coordinacion' ? { coordina: true as const } : totalesDeLinkActivos() ? { totales: true as const } : {}) }
      oculta = curso !== null || (x?.institucion_id != null && !vigente)
      // En un curso, el consentimiento es el de la docente y vale solo con la versión actual del texto.
      if (curso) vigente = curso.activo && consentimientoDelCursoVigente({ ...c, version: typeof x.consentimiento_version === 'string' ? x.consentimiento_version : null }, curso.coordina)
    }
    return { ...c, deProgramaCompartido: f.programa_compartido_id != null, vigente, curso, ocultaLaCasillaDeBR3: oculta }
  } catch (error) {
    if (faltaLaMigracion(error)) return null
    throw error
  }
}

/**
 * «Compartir con tu profe: sí / no». Solo la dueña, solo en una materia que vino de un programa compartido.
 * Retirar apaga el consentimiento en el momento y deja `retirado_en`; volver a darlo lo vuelve a encender.
 */
export async function cambiarConsentimiento(userId: string, materiaId: number, compartir: boolean): Promise<EstadoDelConsentimiento | 'ajena' | 'sin_programa' | 'en_curso' | 'sin_migracion'> {
  try {
    // Con la 076, este es el consentimiento de BR3 (hacia el admin): una materia en un curso no cambia (`curso_id IS NULL`).
    const conCursos = await tieneLa076()
    const [f] = (conCursos
      ? await sql`
      UPDATE teacher_programs SET
        compartir_con_profe = ${compartir},
        compartido_en = CASE WHEN ${compartir} THEN NOW() ELSE compartido_en END,
        retirado_en = CASE WHEN ${compartir} THEN retirado_en ELSE NOW() END
      WHERE id = ${materiaId} AND user_id = ${userId} AND personal = TRUE AND curso_id IS NULL
        AND (programa_compartido_id IS NOT NULL OR NOT ${compartir})
      RETURNING compartir_con_profe, compartido_en, retirado_en
    `
      : await sql`
      UPDATE teacher_programs /* sin-076: la columna curso_id no existe todavía */ SET
        compartir_con_profe = ${compartir},
        compartido_en = CASE WHEN ${compartir} THEN NOW() ELSE compartido_en END,
        retirado_en = CASE WHEN ${compartir} THEN retirado_en ELSE NOW() END
      WHERE id = ${materiaId} AND user_id = ${userId} AND personal = TRUE
        AND (programa_compartido_id IS NOT NULL OR NOT ${compartir})
      RETURNING compartir_con_profe, compartido_en, retirado_en
    `) as Record<string, unknown>[]
    if (!f) {
      const hay = (conCursos
        ? await sql`SELECT programa_compartido_id, curso_id FROM teacher_programs WHERE id = ${materiaId} AND user_id = ${userId} AND personal = TRUE`
        : await sql`SELECT programa_compartido_id FROM teacher_programs WHERE id = ${materiaId} AND user_id = ${userId} AND personal = TRUE`) as Record<string, unknown>[]
      if (hay.length === 0) return 'ajena'
      // «No cambió por estar en un curso» no es «no existe» ni «no viene de un programa»: la ruta responde 409.
      return hay[0].curso_id != null ? 'en_curso' : 'sin_programa'
    }
    const c: Consentimiento = { compartir: f.compartir_con_profe === true, compartidoEn: iso(f.compartido_en), retiradoEn: iso(f.retirado_en) }
    return { ...c, deProgramaCompartido: true, vigente: consentimientoVigente(c), curso: null, ocultaLaCasillaDeBR3: false }
  } catch (error) {
    if (faltaLaMigracion(error)) return 'sin_migracion'
    throw error
  }
}

/** Para /admin/programas/<slug>: los números de todos y el detalle solo de quienes comparten. */
export async function leerVistaDelPrograma(programaId: number, unidades: readonly UnidadBase[], ahora = new Date()): Promise<VistaDelPrograma | 'sin_migracion'> {
  try {
    // Leer lo justo: el nombre solo de quien comparte (el CASE), los conteos agregados de todos y el detalle por tema solo de los vigentes.
    // Con la 076, quien está en un curso no comparte con el admin: ni nombre ni consentimiento (pero sigue en los conteos: el WHERE no filtra).
    // Lectura del admin: ante un error de la válvula, filtra como si la 076 existiera (fallo cerrado).
    const conCursos = await tieneLa076ParaLeer()
    const materias = (conCursos
      ? await sql`
      SELECT p.id, p.user_id, p.fecha_examen, p.status, p.compartir_con_profe, p.compartido_en, p.retirado_en, p.curso_id,
             CASE WHEN p.compartir_con_profe = TRUE AND p.curso_id IS NULL AND (p.retirado_en IS NULL OR p.compartido_en > p.retirado_en) THEN u.name END AS name,
             (SELECT COUNT(*)::int FROM autodidacta_resultados r WHERE r.program_id = p.id AND r.tipo = 'diagnostico') AS n_diagnosticos,
             (SELECT COUNT(*)::int FROM autodidacta_resultados r WHERE r.program_id = p.id AND r.tipo = 'practica') AS n_practicas
      FROM teacher_programs p LEFT JOIN users u ON u.id = p.user_id
      WHERE p.programa_compartido_id = ${programaId} AND p.personal = TRUE
    `
      : await sql`
      SELECT p.id, p.user_id, p.fecha_examen, p.status, p.compartir_con_profe, p.compartido_en, p.retirado_en,
             CASE WHEN p.compartir_con_profe = TRUE AND (p.retirado_en IS NULL OR p.compartido_en > p.retirado_en) THEN u.name END AS name,
             (SELECT COUNT(*)::int FROM autodidacta_resultados r WHERE r.program_id = p.id AND r.tipo = 'diagnostico') AS n_diagnosticos,
             (SELECT COUNT(*)::int FROM autodidacta_resultados r WHERE r.program_id = p.id AND r.tipo = 'practica') AS n_practicas
      FROM teacher_programs p LEFT JOIN users u ON u.id = p.user_id
      WHERE p.programa_compartido_id = ${programaId} AND p.personal = TRUE
    `) as Record<string, unknown>[]
    // El consentimiento de quien está en un curso es hacia la docente: para el admin es como si no hubiera dicho que sí.
    const consentimientoDe = (m: Record<string, unknown>): Consentimiento => ({ compartir: m.compartir_con_profe === true && m.curso_id == null, compartidoEn: iso(m.compartido_en), retiradoEn: iso(m.retirado_en) })
    const ids = materias.filter((m) => consentimientoVigente(consentimientoDe(m))).map((m) => Number(m.id))
    const resultados = ids.length
      ? ((await sql`SELECT program_id, tipo, por_tema, creado_el FROM autodidacta_resultados WHERE program_id = ANY(${ids}) ORDER BY creado_el`) as Record<string, unknown>[])
      : []
    // COM6a (082): lo que contestó en «¿Cómo te fue?», solo de quienes comparten (los mismos ids). Sin la 082, vacío: sale de `archivada`.
    const respuestas = await leerRespuestasDeExamen(ids)
    const porMateria = new Map<number, ResultadoCrudo[]>()
    for (const r of resultados) {
      const lista = porMateria.get(Number(r.program_id)) ?? []
      lista.push({ tipo: r.tipo as ResultadoCrudo['tipo'], porTema: (Array.isArray(r.por_tema) ? r.por_tema : []) as ResultadoCrudo['porTema'], creadoEl: new Date(String(r.creado_el)).toISOString() })
      porMateria.set(Number(r.program_id), lista)
    }
    const alumnos: AlumnoCrudo[] = materias.map((m) => ({
      userId: String(m.user_id),
      nombre: typeof m.name === 'string' ? m.name : null,
      fechaExamen: fechaDeColumna(m.fecha_examen),
      archivada: m.status === 'archived',
      // Solo la del turno actual (la fecha del examen de hoy): «no aprobé» de un examen anterior no pisa la fecha nueva.
      respuestaDeExamen: (respuestas.get(Number(m.id)) ?? []).filter((r) => r.turno === fechaDeColumna(m.fecha_examen)).at(-1)?.resultado ?? null,
      consentimiento: consentimientoDe(m),
      diagnosticos: Number(m.n_diagnosticos ?? 0),
      practicas: Number(m.n_practicas ?? 0),
      resultados: porMateria.get(Number(m.id)) ?? [],
    }))
    return armarVistaDelPrograma(unidades, alumnos, diaArgentino(ahora))
  } catch (error) {
    if (faltaLaMigracion(error)) return 'sin_migracion'
    throw error
  }
}

/** El `DecideNombre` real de /admin/opiniones: el nombre sale solo de las materias con consentimiento vigente. */
export async function decideNombreConsentido(): Promise<DecideNombre> {
  try {
    const filas = ((await tieneLa076ParaLeer())
      ? await sql`
      SELECT id, user_id, compartir_con_profe, compartido_en, retirado_en FROM teacher_programs
      WHERE personal = TRUE AND programa_compartido_id IS NOT NULL AND compartir_con_profe = TRUE AND curso_id IS NULL
    `
      : await sql`
      SELECT id, user_id, compartir_con_profe, compartido_en, retirado_en FROM teacher_programs
      WHERE personal = TRUE AND programa_compartido_id IS NOT NULL AND compartir_con_profe = TRUE
    `) as Record<string, unknown>[]
    return decideNombreDesde(
      new Map(filas.map((f) => [claveDeConsentimiento(String(f.user_id), Number(f.id)), { compartir: true, compartidoEn: iso(f.compartido_en), retiradoEn: iso(f.retirado_en) }])),
    )
  } catch (error) {
    if (faltaLaMigracion(error)) return () => false
    throw error
  }
}
