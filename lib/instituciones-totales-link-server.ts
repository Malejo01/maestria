import { sql } from '@/lib/db'
import { totalesDeLinkActivos } from '@/lib/coordinacion-vista'
import { CONSENTIMIENTO_CURSO_VERSION_TOTALES } from '@/lib/cursos-institucion'
import { cursosDisponibles } from '@/lib/cursos-institucion-server'
import { UMBRAL_DE_ALUMNOS } from '@/lib/instituciones'
import { miInstitucion } from '@/lib/instituciones-server'

/** L59 (K6) · Con menos cursos que lleguen al mínimo no sale ningún número. */
const CURSOS_MINIMOS = 3

/**
 * L40-d (H5) · Los totales de los cursos con link, para la coordinación. ÚNICA lectura de la coordinación sobre esos cursos, y solo
 * con MAESTRIA_COORDINACION_TOTALES_LINK=1. Además, cuántos cursos hay abiertos (L54, C664). De la base sale UNA fila de números: ningún id, nombre ni mail de nadie.
 *
 * Entra solo quien aceptó el texto que avisa de los totales (`CONSENTIMIENTO_CURSO_VERSION_TOTALES`) y sigue compartiendo. Un curso
 * suma solo con 5 o más así; las prácticas y la nota, solo si además 5 o más practicaron o tienen nota (la misma defensa contra la
 * resta de los temas de la institución). Además, cada número pide 3 cursos (K6).
 *
 * K8: un curso cerrado sigue sumando a quienes compartían al cerrarse (`retirado_en` es el momento del cierre), con lo hecho hasta
 * entonces. `curso_cerrado_id` es de la 092: se lee con `to_jsonb`, así que sin ella los cerrados no cuentan, como antes. Los cursos de
 * quien ya no es docente del instituto no cuentan.
 */
export interface TotalesDeLosLinks {
  /** L54 (C664): los cursos sin cerrar, tengan los alumnos que tengan. */
  abiertos: number
  /** L59 (K8): cuántos de los que suman están cerrados; sin la propiedad, ninguno. */
  cerrados?: number
  /** null: no hay suficientes cursos que lleguen al mínimo. */
  alumnos: number | null
  practicas: number | null
  promedio: number | null
}

const numero = (v: unknown) => (v === null || v === undefined ? null : Number(v))

export async function totalesDeLink(userId: string): Promise<TotalesDeLosLinks | null> {
  if (!totalesDeLinkActivos() || !(await cursosDisponibles())) return null
  const mia = await miInstitucion(userId)
  if (!mia || mia.rol !== 'coordinacion') return null
  const [f] = (await sql`
    SELECT (SELECT COUNT(*) FROM cursos_institucion a
            WHERE a.institucion_id = ${mia.id} AND a.cerrado_el IS NULL)::int AS abiertos,
           COUNT(*)::int AS cursos,
           COUNT(*) FILTER (WHERE x.cerrado)::int AS cerrados,
           COUNT(*) FILTER (WHERE x.con_practica >= ${UMBRAL_DE_ALUMNOS})::int AS cursos_con_practica,
           COUNT(*) FILTER (WHERE x.con_nota >= ${UMBRAL_DE_ALUMNOS})::int AS cursos_con_nota,
           SUM(x.alumnos)::int AS alumnos,
           SUM(x.practicas) FILTER (WHERE x.con_practica >= ${UMBRAL_DE_ALUMNOS})::int AS practicas,
           ROUND(SUM(x.suma_notas) FILTER (WHERE x.con_nota >= ${UMBRAL_DE_ALUMNOS})
                 / NULLIF(SUM(x.notas) FILTER (WHERE x.con_nota >= ${UMBRAL_DE_ALUMNOS}), 0), 1) AS promedio
    FROM (
      SELECT COUNT(DISTINCT t.user_id) AS alumnos,
             BOOL_OR(c.cerrado_el IS NOT NULL) AS cerrado,
             COUNT(r.id) AS practicas,
             COUNT(DISTINCT t.user_id) FILTER (WHERE r.id IS NOT NULL) AS con_practica,
             COUNT(r.nota) AS notas,
             SUM(r.nota) AS suma_notas,
             COUNT(DISTINCT t.user_id) FILTER (WHERE r.nota IS NOT NULL) AS con_nota
      FROM cursos_institucion c
      JOIN miembros_institucion m ON m.user_id = c.docente_id AND m.institucion_id = c.institucion_id AND m.rol = 'docente'
      JOIN programas_compartidos p ON p.id = c.programa_compartido_id AND p.nivel = 'Superior'
        AND (c.cerrado_el IS NOT NULL OR (p.institucion_id = c.institucion_id AND p.estado = 'publicado'))
      JOIN teacher_programs t ON t.personal = TRUE AND t.status = 'active' AND t.user_id <> c.docente_id
        AND ((c.cerrado_el IS NULL AND t.curso_id = c.id AND t.compartir_con_profe = TRUE AND (t.retirado_en IS NULL OR t.compartido_en > t.retirado_en))
          OR (c.cerrado_el IS NOT NULL AND (to_jsonb(t) ->> 'curso_cerrado_id')::int = c.id AND t.retirado_en = c.cerrado_el))
      JOIN users u ON u.id = t.user_id AND u.is_guest = FALSE
      LEFT JOIN autodidacta_resultados r ON r.program_id = t.id AND r.tipo = 'practica' AND (c.cerrado_el IS NULL OR r.creado_el <= c.cerrado_el)
      WHERE c.institucion_id = ${mia.id}
        AND t.consentimiento_version = ${CONSENTIMIENTO_CURSO_VERSION_TOTALES}
      GROUP BY c.id
      HAVING COUNT(DISTINCT t.user_id) >= ${UMBRAL_DE_ALUMNOS}
    ) x
  `) as Record<string, unknown>[]
  const desde3 = (cursos: unknown, valor: unknown) => (Number(cursos ?? 0) >= CURSOS_MINIMOS ? numero(valor) : null)
  const alumnos = desde3(f?.cursos, f?.alumnos)
  const cerrados = alumnos === null ? 0 : Number(f?.cerrados ?? 0)
  return {
    abiertos: Number(f?.abiertos ?? 0),
    ...(cerrados > 0 ? { cerrados } : {}),
    alumnos,
    practicas: alumnos === null ? null : desde3(f?.cursos_con_practica, f?.practicas),
    promedio: alumnos === null ? null : desde3(f?.cursos_con_nota, f?.promedio),
  }
}
