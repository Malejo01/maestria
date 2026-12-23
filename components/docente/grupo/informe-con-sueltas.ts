import type { InformeDelGrupo } from './use-informe-del-grupo'

/** EQB33.3b · El informe como lo lee la particular: recuadro, columnas, orden, CSV y temas con las entregas sueltas. */
export function informeConSueltas(informe: InformeDelGrupo): InformeDelGrupo {
  const s = informe.summary
  return {
    ...informe,
    students: informe.students.map((a) => ({ ...a, ...a.conSueltas })),
    topics: informe.topicsConSueltas ?? informe.topics,
    summary: s && {
      ...s,
      tareasEntregadas: s.tareasEntregadasConSueltas ?? s.tareasEntregadas,
      inactiveCount: s.inactiveCountConSueltas ?? s.inactiveCount,
      groupAverage: s.groupAverageConSueltas !== undefined ? s.groupAverageConSueltas : s.groupAverage,
      weakTopicCount: s.weakTopicCountConSueltas ?? s.weakTopicCount,
    },
  }
}
