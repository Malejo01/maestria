/**
 * CZ3a · «Listo para el piloto»: la parte pura del script `scripts/qa/listo-para-el-piloto.ts` (C206).
 *
 * Recibe filas ya leídas (solo conteos y ids, nunca nombres, mails ni slugs) y devuelve qué falta antes de mandar los links.
 * Los textos son salida de consola para Mauro, como en CU1: no van en `lib/textos.ts`.
 * Las consultas se leen en `READ ONLY` y pasan `esSoloLectura` (el script las revisa antes de correr).
 */

export type Migracion = '074' | '075' | '076' | '077' | '078' | '079'
export const MIGRACIONES: readonly Migracion[] = ['074', '075', '076', '077', '078', '079']

/** Qué crea cada migración (lo que el código de `loop6` usa). La 079 es opcional: sin ella el traspaso sigue como antes. */
export const QUE_CREA: Record<Migracion, string> = {
  '074': 'el slug y la llave del portal del instituto (instituciones.slug)',
  '075': 'los links personales (links_personales)',
  '076': 'los cursos del instituto (cursos_institucion)',
  '077': 'la sugerencia del curso (cursos_institucion.sugerencia)',
  '078': 'los trabajos entregados y su corrección (trabajos_entregados.corregido_el)',
  '079': 'juntar la práctica de otro aparato (autodidacta_resultados.movido_de)',
}

export type EstadoDeRevision = 'listo' | 'aviso' | 'falta'
export interface ItemDeRevision {
  que: string
  estado: EstadoDeRevision
  detalle: string
}

export interface FilaDeInstituto {
  id: number
  portalActivo: boolean
  programas: number
  publicados: number
  /** Publicados y de nivel Superior: los únicos que sirven para armar un curso (lib/cursos-institucion-server.ts:93). */
  publicadosSuperior: number
  /** Miembros con rol `docente`. */
  docentes: number
  invitacionesVigentes: number
  invitacionesVencidas: number
  cursosAbiertos: number
  cursosConLinkVigente: number
  /** Cursos abiertos sobre un programa archivado, sin publicar, de otro nivel o de otro instituto. */
  cursosSobreProgramaQueNoCumple: number
}

export interface FilasDelPiloto {
  entorno: { marca: 'production' | 'staging' | 'development' | null; origenCoincide: boolean | null }
  migraciones: Record<Migracion, boolean>
  institutos: FilaDeInstituto[]
}

// ---------------------------------------------------------------------------------------------------------------------
// Consultas (solo SELECT, sin datos de personas)
// ---------------------------------------------------------------------------------------------------------------------

/** El marcador del entorno (migración 017). `origin_host` no se imprime: solo se compara con el host al que se conectó. */
export const CONSULTA_ENTORNO = `SELECT environment, origin_host FROM deployment_env WHERE id = true LIMIT 1`

/** Qué tablas y columnas de las migraciones 074 a 079 existen. */
export const CONSULTA_MIGRACIONES = `SELECT table_name, column_name FROM information_schema.columns
WHERE table_schema = 'public' AND (
  (table_name = 'instituciones' AND column_name = 'slug')
  OR (table_name = 'links_personales' AND column_name = 'id')
  OR (table_name = 'cursos_institucion' AND column_name IN ('id', 'sugerencia'))
  OR (table_name = 'trabajos_entregados' AND column_name = 'corregido_el')
  OR (table_name = 'autodidacta_resultados' AND column_name = 'movido_de')
)`

/**
 * Un renglón por instituto con `slug`, solo ids y conteos. `$1` es el id pedido (o NULL para todos). Con `con076` falso
 * (sin la tabla de cursos) los conteos de cursos salen en 0.
 */
export function consultaDeInstitutos(con076: boolean): string {
  // E11 · La coordinación que tiene cursos también da clases: el número no baja de cuántas personas tienen un curso abierto.
  // Va con GREATEST para no cruzar personas en esta consulta (es solo conteos).
  const miembros = `(SELECT COUNT(*) FROM miembros_institucion m WHERE m.institucion_id = i.id AND m.rol = 'docente')`
  const docentes = con076
    ? `GREATEST(${miembros}, (SELECT COUNT(DISTINCT c.docente_id) FROM cursos_institucion c WHERE c.institucion_id = i.id AND c.cerrado_el IS NULL))`
    : miembros
  const cursos = con076
    ? `(SELECT COUNT(*) FROM cursos_institucion c WHERE c.institucion_id = i.id AND c.cerrado_el IS NULL)::int AS cursos_abiertos,
  (SELECT COUNT(*) FROM cursos_institucion c WHERE c.institucion_id = i.id AND c.cerrado_el IS NULL
     AND c.token_hash IS NOT NULL AND c.revocado_el IS NULL AND c.vence_el > NOW())::int AS cursos_con_link_vigente,
  (SELECT COUNT(*) FROM cursos_institucion c JOIN programas_compartidos p ON p.id = c.programa_compartido_id
   WHERE c.institucion_id = i.id AND c.cerrado_el IS NULL
     AND NOT (p.institucion_id = c.institucion_id AND p.nivel = 'Superior' AND p.estado = 'publicado'))::int AS cursos_sobre_programa_que_no_cumple`
    : `0 AS cursos_abiertos, 0 AS cursos_con_link_vigente, 0 AS cursos_sobre_programa_que_no_cumple`
  return `SELECT i.id, i.portal_activo,
  (SELECT COUNT(*) FROM programas_compartidos p WHERE p.institucion_id = i.id)::int AS programas,
  (SELECT COUNT(*) FROM programas_compartidos p WHERE p.institucion_id = i.id AND p.estado = 'publicado')::int AS publicados,
  (SELECT COUNT(*) FROM programas_compartidos p WHERE p.institucion_id = i.id AND p.estado = 'publicado' AND p.nivel = 'Superior')::int AS publicados_superior,
  ${docentes}::int AS docentes,
  (SELECT COUNT(*) FROM invitaciones_institucion v WHERE v.institucion_id = i.id AND v.usada_el IS NULL AND v.vence_el > NOW())::int AS invitaciones_vigentes,
  (SELECT COUNT(*) FROM invitaciones_institucion v WHERE v.institucion_id = i.id AND v.usada_el IS NULL AND v.vence_el <= NOW())::int AS invitaciones_vencidas,
  ${cursos}
FROM instituciones i
WHERE i.slug IS NOT NULL AND ($1::int IS NULL OR i.id = $1::int)
ORDER BY i.id
LIMIT 200`
}

// ---------------------------------------------------------------------------------------------------------------------
// De las filas crudas a las filas del informe
// ---------------------------------------------------------------------------------------------------------------------

export function migracionesDeLasFilas(filas: readonly { table_name: string; column_name: string }[]): Record<Migracion, boolean> {
  const hay = (t: string, c: string) => filas.some((f) => f.table_name === t && f.column_name === c)
  return {
    '074': hay('instituciones', 'slug'),
    '075': hay('links_personales', 'id'),
    '076': hay('cursos_institucion', 'id'),
    '077': hay('cursos_institucion', 'sugerencia'),
    '078': hay('trabajos_entregados', 'corregido_el'),
    '079': hay('autodidacta_resultados', 'movido_de'),
  }
}

type Cruda = Record<string, unknown>
const n = (v: unknown) => Number(v ?? 0) || 0

export function institutoDeLaFila(f: Cruda): FilaDeInstituto {
  return {
    id: n(f.id),
    portalActivo: f.portal_activo === true,
    programas: n(f.programas),
    publicados: n(f.publicados),
    publicadosSuperior: n(f.publicados_superior),
    docentes: n(f.docentes),
    invitacionesVigentes: n(f.invitaciones_vigentes),
    invitacionesVencidas: n(f.invitaciones_vencidas),
    cursosAbiertos: n(f.cursos_abiertos),
    cursosConLinkVigente: n(f.cursos_con_link_vigente),
    cursosSobreProgramaQueNoCumple: n(f.cursos_sobre_programa_que_no_cumple),
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// La revisión
// ---------------------------------------------------------------------------------------------------------------------

const plural = (cantidad: number, uno: string, varios: string) => `${cantidad} ${cantidad === 1 ? uno : varios}`

/** De las filas leídas a la lista de lo que está listo, lo que merece un aviso y lo que falta. */
export function revisar(filas: FilasDelPiloto): ItemDeRevision[] {
  const items: ItemDeRevision[] = []

  // El entorno.
  const { marca, origenCoincide } = filas.entorno
  if (marca === null) {
    items.push({ que: 'entorno', estado: 'aviso', detalle: 'La base no tiene el marcador de entorno (migración 017): se la trata como producción.' })
  } else if (marca === 'production' && origenCoincide === false) {
    items.push({ que: 'entorno', estado: 'aviso', detalle: 'El marcador dice producción pero el host no es el de origen: parece un clon sin marcar.' })
  } else {
    items.push({ que: 'entorno', estado: 'listo', detalle: `Entorno: ${marca}${origenCoincide === false ? ' (el host no es el de origen)' : ''}.` })
  }

  // Las migraciones: de la 074 a la 078 las usa el código de loop6; la 079 es opcional.
  const faltan = MIGRACIONES.filter((m) => m !== '079' && !filas.migraciones[m])
  for (const m of faltan) {
    items.push({ que: `migración ${m}`, estado: 'falta', detalle: `Falta la ${m}: crea ${QUE_CREA[m]}. Correla en la base antes de mandar los links.` })
  }
  if (!filas.migraciones['079']) {
    items.push({ que: 'migración 079', estado: 'aviso', detalle: 'Falta la 079 (opcional): sin ella, lo que la alumna practicó en otro aparato se archiva, como hasta ahora.' })
  }
  if (faltan.length === 0) {
    items.push({ que: 'migraciones 074 a 078', estado: 'listo', detalle: filas.migraciones['079'] ? 'Están la 074 a la 079.' : 'Están la 074 a la 078.' })
  }

  // Los institutos con slug.
  if (filas.institutos.length === 0) {
    items.push({ que: 'institutos', estado: 'aviso', detalle: 'No hay ningún instituto con slug para revisar.' })
  }
  for (const i of filas.institutos) {
    const que = `instituto ${i.id}`
    const resumen = `${plural(i.docentes, 'docente', 'docentes')}, ${plural(i.programas, 'programa asignado', 'programas asignados')} (${i.publicados} publicados, ${i.publicadosSuperior} publicados de nivel Superior), ${plural(i.cursosAbiertos, 'curso abierto', 'cursos abiertos')}.`
    const sirven = `Programas que sirven para cursos: ${i.publicadosSuperior}.`
    const antes = items.length
    if (i.portalActivo && i.docentes > 0 && i.publicadosSuperior === 0) {
      items.push({
        que, estado: 'falta',
        detalle: `Portal prendido, ${plural(i.docentes, 'docente', 'docentes')} y 0 programas que sirvan para cursos (publicados: ${i.publicados} de ${i.programas}, de nivel Superior: 0). Asigná un programa Superior y publicado, o cambiale el nivel.`,
      })
    }
    if (i.cursosSobreProgramaQueNoCumple > 0) {
      items.push({
        que, estado: 'aviso',
        detalle: `${plural(i.cursosSobreProgramaQueNoCumple, 'curso abierto sobre un programa', 'cursos abiertos sobre programas')} que ya no cumple${i.cursosSobreProgramaQueNoCumple === 1 ? '' : 'n'} (archivado, sin publicar o de otro nivel): sus links no sirven. ${sirven}`,
      })
    }
    if (i.invitacionesVencidas > 0 && i.invitacionesVigentes === 0) {
      items.push({
        que, estado: 'aviso',
        detalle: `${plural(i.invitacionesVencidas, 'invitación vencida', 'invitaciones vencidas')} (duran 7 días) y ninguna vigente: generá una nueva antes de mandar el link. ${sirven}`,
      })
    }
    if (items.length === antes) items.push({ que, estado: 'listo', detalle: `${i.portalActivo ? 'Portal prendido' : 'Portal apagado'}. ${resumen}` })
  }

  return items
}

/** El peor estado de la lista: el que decide cómo sale el script. */
export function estadoGeneral(items: readonly ItemDeRevision[]): EstadoDeRevision {
  if (items.some((i) => i.estado === 'falta')) return 'falta'
  if (items.some((i) => i.estado === 'aviso')) return 'aviso'
  return 'listo'
}
