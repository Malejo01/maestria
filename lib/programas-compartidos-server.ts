import { sql } from '@/lib/db'
import {
  esEstadoDePrograma,
  idNumericoValido,
  generarSlug,
  puedePasarA,
  slugValido,
  type DatosDelPrograma,
  type EstadoDePrograma,
  type UnidadDePrograma,
} from '@/lib/programas-compartidos'
import { cerrarCursosDelPrograma } from '@/lib/cerrar-cursos-server'
import { captureRouteFailure } from '@/lib/observability'
import { leerMarca } from '@/lib/pedido-de-materia'
import type { Nivel } from '@/lib/types'
import { faltaLaTabla } from '@/lib/valvula-de-migracion'

/**
 * BR1 · La base de los programas compartidos (migración 071).
 *
 * La válvula: sin la 071 (42P01) todo devuelve 'sin_migracion' (o null al buscar para el alumno) y nada da 500.
 * Los programas reales nunca pasan por el repo: acá solo hay SQL.
 */
const esRepetido = (e: unknown) => (e as { code?: string })?.code === '23505'

/**
 * BZ2 · Un programa que cambió de nivel o se despublicó deja de cumplir lo que pide un curso del instituto (ADR §4): sus cursos se
 * CIERRAN y sueltan a los alumnos (no se reabren si el programa vuelve). Con la válvula de la 076 adentro: sin ella no hace nada.
 * Si falla, el cambio del programa ya está hecho: se avisa y no se rompe (la vista y el link vuelven a exigir las condiciones).
 */
async function cerrarCursosQueYaNoCumplen(programaId: number): Promise<void> {
  try {
    await cerrarCursosDelPrograma(programaId)
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/programas-compartidos-server', operation: 'cerrar-cursos-del-programa' })
  }
}

export interface ProgramaEnLista {
  id: number
  slug: string | null
  nombre: string
  carrera: string
  anio: number | null
  nivel: Nivel
  estado: EstadoDePrograma
  unidades: number
  temas: number
  creadoEl: string
  actualizadoEl: string
  publicadoEl: string | null
  /** BR11 · Alumnos distintos que entraron por el link (tienen una materia que salió de este programa). */
  alumnos: number
  /** BW1b · Si el borrador lo pidió un alumno desde el portal: cuándo (ISO) y de qué año. */
  pedido?: { fecha: string; anio: number | null } | null
}

export interface ProgramaCompartido extends DatosDelPrograma {
  id: number
  slug: string | null
  estado: EstadoDePrograma
  temario: UnidadDePrograma[]
  perfil: Record<string, unknown> | null
  archivoNombre: string | null
  creadoPor: string
  creadoEl: string
  actualizadoEl: string
  /**
   * `actualizado_el::text` tal cual lo da Postgres, con microsegundos. Es lo que la pantalla devuelve para detectar
   * un cambio ajeno: se compara texto contra texto, sin pasar por Date (que pierde los microsegundos).
   */
  version: string
  publicadoEl: string | null
}

const iso = (v: unknown) => (v ? new Date(String(v)).toISOString() : null)

function desdeFila(f: Record<string, unknown>): ProgramaCompartido {
  return {
    id: Number(f.id),
    slug: typeof f.slug === 'string' ? f.slug : null,
    nombre: String(f.nombre),
    carrera: String(f.carrera ?? ''),
    anio: f.anio === null || f.anio === undefined ? null : Number(f.anio),
    nivel: f.nivel as Nivel,
    estado: f.estado as EstadoDePrograma,
    temario: (Array.isArray(f.temario) ? f.temario : []) as UnidadDePrograma[],
    perfil: (f.perfil as Record<string, unknown> | null) ?? null,
    archivoNombre: typeof f.archivo_nombre === 'string' ? f.archivo_nombre : null,
    creadoPor: String(f.creado_por ?? ''),
    creadoEl: iso(f.creado_el) as string,
    actualizadoEl: iso(f.actualizado_el) as string,
    version: typeof f.version === 'string' ? f.version : '',
    publicadoEl: iso(f.publicado_el),
  }
}

export async function listarProgramas(): Promise<ProgramaEnLista[] | 'sin_migracion'> {
  try {
    const filas = (await sql`
      SELECT id, slug, nombre, carrera, anio, nivel, estado, creado_el, actualizado_el, publicado_el,
             jsonb_array_length(temario) AS unidades,
             COALESCE((SELECT SUM(jsonb_array_length(u -> 'topics')) FROM jsonb_array_elements(temario) u), 0)::int AS temas,
             (SELECT COUNT(DISTINCT t.user_id)::int FROM teacher_programs t WHERE t.programa_compartido_id = programas_compartidos.id AND t.personal = TRUE) AS alumnos,
             perfil -> 'pedidoDeAlumno' AS pedido
      FROM programas_compartidos
      ORDER BY CASE estado WHEN 'borrador' THEN 0 WHEN 'publicado' THEN 1 ELSE 2 END, creado_el DESC
    `) as Record<string, unknown>[]
    return filas.map((f) => ({
      id: Number(f.id),
      slug: typeof f.slug === 'string' ? f.slug : null,
      nombre: String(f.nombre),
      carrera: String(f.carrera ?? ''),
      anio: f.anio === null || f.anio === undefined ? null : Number(f.anio),
      nivel: f.nivel as Nivel,
      estado: f.estado as EstadoDePrograma,
      unidades: Number(f.unidades ?? 0),
      temas: Number(f.temas ?? 0),
      creadoEl: iso(f.creado_el) as string,
      actualizadoEl: iso(f.actualizado_el) as string,
      publicadoEl: iso(f.publicado_el),
      alumnos: Number(f.alumnos ?? 0),
      pedido: leerMarca({ pedidoDeAlumno: f.pedido }),
    }))
  } catch (error) {
    if (faltaLaTabla(error)) return 'sin_migracion'
    throw error
  }
}

/** Por id numérico o por slug (el que viene en la URL de /admin/programas/[slug]). */
export async function obtenerPrograma(clave: string): Promise<ProgramaCompartido | null | 'sin_migracion'> {
  try {
    let filas: Record<string, unknown>[] = []
    const id = idNumericoValido(clave)
    if (id !== null) {
      filas = (await sql`SELECT id, slug, nombre, carrera, anio, nivel, temario, perfil, archivo_nombre, estado, creado_por, creado_el, actualizado_el, publicado_el, actualizado_el::text AS version FROM programas_compartidos WHERE id = ${id}`) as Record<string, unknown>[]
    } else if (/^\d+$/.test(clave)) {
      return null // un número que no entra en un id: no existe
    } else if (slugValido(clave)) {
      filas = (await sql`SELECT id, slug, nombre, carrera, anio, nivel, temario, perfil, archivo_nombre, estado, creado_por, creado_el, actualizado_el, publicado_el, actualizado_el::text AS version FROM programas_compartidos WHERE slug = ${clave}`) as Record<string, unknown>[]
    }
    return filas[0] ? desdeFila(filas[0]) : null
  } catch (error) {
    if (faltaLaTabla(error)) return 'sin_migracion'
    throw error
  }
}

/**
 * Para el alumno (BR2): solo un programa publicado. Cualquier otra cosa, o sin la 071, es null.
 * LS343: sin `creado_por` (el correo de quien lo cargó): este camino es el de la página pública y el del alumno.
 */
export async function obtenerPublicadoPorSlug(slug: string): Promise<ProgramaCompartido | null> {
  if (!slugValido(slug)) return null
  try {
    const filas = (await sql`SELECT id, slug, nombre, carrera, anio, nivel, temario, perfil, archivo_nombre, estado, creado_el, actualizado_el, publicado_el, actualizado_el::text AS version FROM programas_compartidos WHERE slug = ${slug} AND estado = 'publicado'`) as Record<string, unknown>[]
    return filas[0] ? desdeFila(filas[0]) : null
  } catch (error) {
    if (faltaLaTabla(error)) return null
    throw error
  }
}

export interface NuevoBorrador extends DatosDelPrograma {
  unidades: UnidadDePrograma[]
  perfil: Record<string, unknown> | null
  archivoNombre: string | null
  creadoPor: string
}

export async function crearBorrador(nuevo: NuevoBorrador): Promise<{ id: number } | 'sin_migracion'> {
  try {
    const filas = (await sql`
      INSERT INTO programas_compartidos (nombre, carrera, anio, nivel, temario, perfil, archivo_nombre, estado, creado_por)
      VALUES (${nuevo.nombre}, ${nuevo.carrera}, ${nuevo.anio}, ${nuevo.nivel}, ${JSON.stringify(nuevo.unidades)}::jsonb,
              ${nuevo.perfil ? JSON.stringify(nuevo.perfil) : null}::jsonb, ${nuevo.archivoNombre}, 'borrador', ${nuevo.creadoPor})
      RETURNING id
    `) as { id: number }[]
    return { id: Number(filas[0].id) }
  } catch (error) {
    if (faltaLaTabla(error)) return 'sin_migracion'
    throw error
  }
}

/** Guarda los datos y el temario ya validados. Las materias que ya copiaron el programa no cambian. */
export async function actualizarPrograma(
  id: number,
  datos: DatosDelPrograma,
  unidades: UnidadDePrograma[],
  /**
   * La `version` (actualizado_el::text) que la pantalla tenía: si otra persona guardó en el medio, 'conflicto' y no
   * se pisa. Es texto contra texto: pasar por Date (milisegundos) daba un conflicto falso en una página recién abierta.
   */
  esperado?: string,
): Promise<'ok' | 'no_existe' | 'conflicto' | 'sin_migracion'> {
  try {
    const filas = (await sql`
      UPDATE programas_compartidos
      SET nombre = ${datos.nombre}, carrera = ${datos.carrera}, anio = ${datos.anio}, nivel = ${datos.nivel},
          temario = ${JSON.stringify(unidades)}::jsonb, actualizado_el = NOW()
      WHERE id = ${id} AND (${esperado ?? null}::text IS NULL OR actualizado_el::text = ${esperado ?? null}::text)
      RETURNING id
    `) as unknown[]
    if (filas.length > 0) {
      await cerrarCursosQueYaNoCumplen(id)
      return 'ok'
    }
    if (esperado === undefined) return 'no_existe'
    // No actualizó nada: o no existe, o cambió en el medio.
    const existe = (await sql`SELECT 1 FROM programas_compartidos WHERE id = ${id}`) as unknown[]
    return existe.length > 0 ? 'conflicto' : 'no_existe'
  } catch (error) {
    if (faltaLaTabla(error)) return 'sin_migracion'
    throw error
  }
}

/**
 * Cambia el estado. Al publicar por primera vez se genera el slug; después se conserva (también si se
 * archiva y se vuelve a publicar), así el link ya repartido sigue siendo el mismo.
 */
export async function cambiarEstado(
  id: number,
  hasta: EstadoDePrograma,
  esperado?: string,
): Promise<ProgramaCompartido | 'no_existe' | 'transicion' | 'conflicto' | 'sin_migracion'> {
  if (!esEstadoDePrograma(hasta)) return 'transicion'
  const actual = await obtenerPrograma(String(id))
  if (actual === 'sin_migracion') return 'sin_migracion'
  if (!actual) return 'no_existe'
  if (esperado !== undefined && actual.version !== esperado) return 'conflicto'
  if (!puedePasarA(actual.estado, hasta)) return 'transicion'

  for (let intento = 0; intento < 5; intento++) {
    try {
      const filas = (await sql`
        UPDATE programas_compartidos
        SET estado = ${hasta},
            slug = CASE WHEN ${hasta} = 'publicado' THEN COALESCE(slug, ${generarSlug()}) ELSE slug END,
            publicado_el = CASE WHEN ${hasta} = 'publicado' THEN COALESCE(publicado_el, NOW()) ELSE publicado_el END,
            actualizado_el = NOW(),
            -- DA1 (C223) · al publicar, sobre el perfil vigente (no una lectura vieja): la marca del pedido pierde email, nombre e
            -- invitadoId; queda invitadoHash = md5(invitadoId) para que el tope diario siga contando. Ya reducida o sin marca: no cambia.
            perfil = CASE WHEN ${hasta} = 'publicado' AND jsonb_typeof(perfil -> 'pedidoDeAlumno') = 'object'
                          AND (perfil -> 'pedidoDeAlumno' ?| array['email', 'nombre', 'invitadoId'])
                     THEN jsonb_set(perfil, '{pedidoDeAlumno}',
                            ((perfil -> 'pedidoDeAlumno') - 'email' - 'nombre' - 'invitadoId')
                            || CASE WHEN perfil -> 'pedidoDeAlumno' ? 'invitadoId'
                                    THEN jsonb_build_object('invitadoHash', md5(perfil -> 'pedidoDeAlumno' ->> 'invitadoId'))
                                    ELSE '{}'::jsonb END)
                     -- COM8a (C294): archivar un borrador sin publicar también saca el email de la marca (el aviso ya no puede salir).
                     WHEN ${hasta} = 'archivado' AND jsonb_typeof(perfil -> 'pedidoDeAlumno') = 'object' AND (perfil -> 'pedidoDeAlumno') ? 'email'
                     THEN perfil #- '{pedidoDeAlumno,email}'
                     ELSE perfil END
        WHERE id = ${id} AND estado = ${actual.estado}
        RETURNING id, slug, nombre, carrera, anio, nivel, temario, perfil, archivo_nombre, estado, creado_por, creado_el, actualizado_el, publicado_el, actualizado_el::text AS version
      `) as Record<string, unknown>[]
      if (filas[0]) await cerrarCursosQueYaNoCumplen(id)
      return filas[0] ? desdeFila(filas[0]) : 'transicion'
    } catch (error) {
      if (esRepetido(error)) continue // el slug ya existía: se prueba con otro
      if (faltaLaTabla(error)) return 'sin_migracion'
      throw error
    }
  }
  throw new Error('No se pudo generar un slug único para el programa')
}
