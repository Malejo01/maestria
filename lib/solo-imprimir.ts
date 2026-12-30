/**
 * ux79 · La regla única de «imprimir o exportar»: en la materia de un curso del instituto las tareas no llegan al curso, así que solo se
 * pueden mandar a un grupo abierto que ya tenga miembros. La usan el diálogo de mandar, los botones que lo abren y la tarjeta del curso.
 */
export interface GrupoParaLaRegla {
  teacher_program_id?: number | string | null
  status?: string
  member_count: number
}

export const gruposConMiembros = <G extends GrupoParaLaRegla>(grupos: readonly G[], materiaId: number): G[] =>
  grupos.filter((g) => Number(g.teacher_program_id) === materiaId && g.status === 'open' && Number(g.member_count) > 0)

export const soloImprimirOExportar = (esMateriaDelCurso: boolean, grupos: readonly GrupoParaLaRegla[], materiaId: number): boolean =>
  esMateriaDelCurso && gruposConMiembros(grupos, materiaId).length === 0
