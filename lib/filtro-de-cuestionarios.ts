/** El filtro de cuestionarios por materia: «all» o `teacher-<id>`. Si apunta a una materia que ya no está, vuelve a «all». */
export function filtroVigente(filtro: string, idsDeMaterias: readonly number[]): string {
  if (filtro === 'all' || !filtro.startsWith('teacher-')) return filtro
  const id = Number(filtro.replace('teacher-', ''))
  return idsDeMaterias.includes(id) ? filtro : 'all'
}
