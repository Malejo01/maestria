import { temaDelPrograma } from '@/lib/a-reforzar'
import { normalizeUnits } from '@/lib/teacher-programs'
import { SIN_TEMA } from '@/lib/textos'

/**
 * L14-a (C372) · Un tema que no está en el temario de la materia (p. ej. la categoría de Moodle «Importadas») se muestra
 * como «Sin tema» y no viaja en la URL. Solo cambia cómo se muestra: lo guardado no se toca. Puro.
 */

/** Los nombres que cuentan como «del temario»: unidades y temas. */
export function nombresDelTemario(unidades: unknown): string[] {
  return normalizeUnits(unidades).flatMap((u) => [u.name, ...u.topics.map((t) => t.name)]).filter(Boolean)
}

/** El tema como se muestra. Sin temario conocido (vacío) no se puede decir nada: queda como está. */
export function temaVisible(tema: string, temario: readonly string[]): string {
  return temario.length === 0 || temaDelPrograma(tema, temario) ? tema : SIN_TEMA
}
