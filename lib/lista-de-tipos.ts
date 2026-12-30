import type { QuestionType } from '@/lib/types'

/** EQF2 · La lista sola: `lib/tipos-moodle.ts` trae además cómo se corrige cada uno, con el evaluador de fórmulas. */
// W5: el ensayo va con estos ("Más tipos", sólo el docente) aunque Moodle lo tenga desde siempre.
export const TIPOS_MOODLE = ['multiple_response', 'matching', 'ordering', 'gapselect', 'ddwtos', 'missing_word', 'calculated', 'essay'] as const satisfies readonly QuestionType[]
export type TipoMoodle = (typeof TIPOS_MOODLE)[number]
