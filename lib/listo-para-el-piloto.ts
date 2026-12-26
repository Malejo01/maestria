/**
 * CZ3a · «Listo para el piloto»: la parte pura del script `scripts/qa/listo-para-el-piloto.ts` (C206).
 *
 * Recibe filas ya leídas (solo conteos y ids, nunca nombres, mails ni slugs) y devuelve qué falta antes de mandar los links.
 * Los textos son salida de consola para Mauro, como en CU1: no van en `lib/textos.ts`.
 * Las consultas se leen en `READ ONLY` y pasan `esSoloLectura` (el script las revisa antes de correr).
 */

export type Migracion = '074' | '075' | '076' | '077' | '078' | '079' | '080' | '081' | '082' | '083'
export const MIGRACIONES: readonly Migracion[] = ['074', '075', '076', '077', '078', '079', '080', '081', '082', '083']

/** Las que sin correr dejan la app como antes (cada una con su válvula): su falta es un aviso, no una falta. */
const DE_LOOP7: readonly Migracion[] = ['080', '081', '082', '083']

/** Qué crea cada migración. La 079 y las 080 a 083 tienen válvula: sin ellas la app anda como antes. */
export const QUE_CREA: Record<Migracion, string> = {
  '074': 'el slug y la llave del portal del instituto (instituciones.slug)',
  '075': 'los links personales (links_personales)',
  '076': 'los cursos del instituto (cursos_institucion)',
  '077': 'la sugerencia del curso (cursos_institucion.sugerencia)',
  '078': 'los trabajos entregados y su corrección (trabajos_entregados.corregido_el)',
  '079': 'juntar la práctica de otro aparato (autodidacta_resultados.movido_de)',
  '080': 'el banco de preguntas del programa (banco_programa_preguntas, servidas y lotes)',
  '081': 'el calendario y los pases del instituto (instituciones.calendario y pases_del_instituto)',
  '082': 'el «¿Cómo te fue en la mesa?» (resultados_de_examen)',
  '083': 'el aviso de la materia pedida (avisos_de_pedido)',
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
  /** Programas publicados con al menos una pregunta activa en el banco (0 sin la 080). */
  publicadosConBanco: number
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

/** Qué tablas y columnas de las migraciones 074 a 083 existen. */
export const CONSULTA_MIGRACIONES = `SELECT table_name, column_name FROM information_schema.columns
WHERE table_schema = 'public' AND (
  (table_name = 'instituciones' AND column_name = 'slug')
  OR (table_name = 'links_personales' AND column_name = 'id')
  OR (table_name = 'cursos_institucion' AND column_name IN ('id', 'sugerencia'))
  OR (table_name = 'trabajos_entregados' AND column_name = 'corregido_el')
  OR (table_name = 'autodidacta_resultados' AND column_name = 'movido_de')
  OR (table_name = 'banco_programa_preguntas' AND column_name = 'id')
  OR (table_name = 'banco_programa_servidas' AND column_name = 'pregunta_id')
  OR (table_name = 'banco_programa_lotes' AND column_name = 'id')
  OR (table_name = 'instituciones' AND column_name = 'calendario')
  OR (table_name = 'pases_del_instituto' AND column_name = 'id')
  OR (table_name = 'resultados_de_examen' AND column_name = 'id')
  OR (table_name = 'avisos_de_pedido' AND column_name = 'id')
)`

/**
 * Un renglón por instituto con `slug`, solo ids y conteos. `$1` es el id pedido (o NULL para todos). Con `con076` falso
 * (sin la tabla de cursos) los conteos de cursos salen en 0, y con `con080` falso (sin el banco) el de programas con banco.
 */
export function consultaDeInstitutos(con076: boolean, con080: boolean): string {
  // E11 · La coordinación que tiene un curso abierto también da clases y cuenta como docente.
  // El `user_id` solo cruza filas dentro del EXISTS: nunca sale en el resultado.
  const daClases = con076
    ? `(m.rol = 'docente' OR (m.rol = 'coordinacion' AND EXISTS (SELECT 1 FROM cursos_institucion c WHERE c.institucion_id = i.id AND c.docente_id = m.user_id AND c.cerrado_el IS NULL)))`
    : `m.rol = 'docente'`
  const docentes = `(SELECT COUNT(*) FROM miembros_institucion m WHERE m.institucion_id = i.id AND ${daClases})`
  const conBanco = con080
    ? `(SELECT COUNT(*) FROM programas_compartidos p WHERE p.institucion_id = i.id AND p.estado = 'publicado'
     AND EXISTS (SELECT 1 FROM banco_programa_preguntas b WHERE b.programa_id = p.id AND b.estado = 'activa'))::int AS publicados_con_banco`
    : `0 AS publicados_con_banco`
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
  ${cursos},
  ${conBanco}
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
    '080': hay('banco_programa_preguntas', 'id') && hay('banco_programa_servidas', 'pregunta_id') && hay('banco_programa_lotes', 'id'),
    '081': hay('instituciones', 'calendario') && hay('pases_del_instituto', 'id'),
    '082': hay('resultados_de_examen', 'id'),
    '083': hay('avisos_de_pedido', 'id'),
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
    publicadosConBanco: n(f.publicados_con_banco),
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
  const faltan = MIGRACIONES.filter((m) => m !== '079' && !DE_LOOP7.includes(m) && !filas.migraciones[m])
  for (const m of faltan) {
    items.push({ que: `migración ${m}`, estado: 'falta', detalle: `Falta la ${m}: crea ${QUE_CREA[m]}. Correla en la base antes de mandar los links.` })
  }
  if (!filas.migraciones['079']) {
    items.push({ que: 'migración 079', estado: 'aviso', detalle: 'Falta la 079 (opcional): sin ella, lo que la alumna practicó en otro aparato se archiva, como hasta ahora.' })
  }
  if (faltan.length === 0) {
    items.push({ que: 'migraciones 074 a 078', estado: 'listo', detalle: filas.migraciones['079'] ? 'Están la 074 a la 079.' : 'Están la 074 a la 078.' })
  }

  // Las de la 080 a la 083: cada una con su válvula.
  const faltanDeLoop7 = DE_LOOP7.filter((m) => !filas.migraciones[m])
  for (const m of faltanDeLoop7) {
    items.push({ que: `migración ${m}`, estado: 'aviso', detalle: `Falta la ${m}: crea ${QUE_CREA[m]}. Sin ella la app anda como antes; correla antes de prender lo que la usa.` })
  }
  if (faltanDeLoop7.length === 0) {
    items.push({ que: 'migraciones 080 a 083', estado: 'listo', detalle: 'Están la 080 a la 083.' })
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

    // El banco, en renglón aparte: no cambia el del instituto.
    if (filas.migraciones['080'] && i.publicados > 0) {
      const cuantos = `Banco armado (con alguna pregunta activa) en ${i.publicadosConBanco} de ${plural(i.publicados, 'programa publicado', 'programas publicados')}.`
      items.push(
        i.publicadosConBanco < i.publicados
          ? {
              que: `banco del instituto ${i.id}`, estado: 'aviso',
              detalle: `${cuantos} Con MAESTRIA_BANCO_DEL_PROGRAMA=1 y MAESTRIA_BANCO_TOPE_USD_POR_LOTE, tocá «Armar banco» en /admin/programas/<programa>, de a una unidad.`,
            }
          : { que: `banco del instituto ${i.id}`, estado: 'listo', detalle: cuantos },
      )
    }
  }

  return items
}

/** El peor estado de la lista: el que decide cómo sale el script. */
export function estadoGeneral(items: readonly ItemDeRevision[]): EstadoDeRevision {
  if (items.some((i) => i.estado === 'falta')) return 'falta'
  if (items.some((i) => i.estado === 'aviso')) return 'aviso'
  return 'listo'
}
