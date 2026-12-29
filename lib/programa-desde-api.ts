import { parseCreatedFrom, parseNivel } from '@/lib/teacher-programs'
import type { TeacherProgram } from '@/lib/types'

/**
 * AE3 · Un programa tal como lo devuelve GET /api/teacher/programs/[id] (la fila
 * en snake_case, o ya en camelCase) a la forma `TeacherProgram` que entiende el
 * armado de temario. Nunca lanza: lo que falta toma un valor por defecto.
 */
export type ProgramaCrudo = Partial<TeacherProgram> & {
  user_id?: string
  subject_name?: string
  icon_name?: TeacherProgram['iconName']
  color_name?: TeacherProgram['colorName']
  pedagogy_profile?: TeacherProgram['pedagogyProfile']
  source_file_name?: string | null
  created_at?: string
  created_from?: TeacherProgram['createdFrom']
}

export function aPrograma(crudo: ProgramaCrudo): TeacherProgram {
  return {
    id: Number(crudo.id),
    userId: crudo.userId ?? crudo.user_id ?? '',
    subjectName: crudo.subjectName ?? crudo.subject_name ?? '',
    iconName: crudo.iconName ?? crudo.icon_name ?? 'book-open',
    colorName: crudo.colorName ?? crudo.color_name ?? 'teal',
    pedagogyProfile: crudo.pedagogyProfile ??
      crudo.pedagogy_profile ?? {
        level: '',
        degree: '',
        academicYear: '',
        complexity: 'Intermedia',
        assessmentStyle: 'mixto',
        methodology: '',
      },
    units: Array.isArray(crudo.units) ? crudo.units : [],
    sourceFileName: crudo.sourceFileName ?? crudo.source_file_name ?? null,
    createdAt: crudo.createdAt ?? crudo.created_at ?? new Date().toISOString(),
    nivel: parseNivel(crudo.nivel),
    grado: crudo.grado ? String(crudo.grado) : null,
    jurisdiccion: crudo.jurisdiccion ? String(crudo.jurisdiccion) : null,
    createdFrom: parseCreatedFrom(crudo.createdFrom ?? crudo.created_from),
    ...(crudo.delInstituto ? { delInstituto: true } : {}),
  }
}
