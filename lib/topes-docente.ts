import { TOPES_DOCENTE_TEXTOS as T } from '@/lib/textos'

/**
 * LS273: topes de escritura de las rutas del docente (materias y cuestionarios).
 * Pasan de largo lo que genera la propia app (la generación llega a 50
 * preguntas); frenan lo que nadie escribió a mano.
 */
export const TOPES_DOCENTE = {
  preguntas: 100,
  titulo: 120,
  temas: 200,
  nombreDeMateria: 120,
  unidades: 100,
  /** Largo del JSON serializado de lo que se guarda. */
  bytesDelJson: 1_000_000,
} as const

function pesaDemasiado(valor: unknown): boolean {
  return JSON.stringify(valor ?? null).length > TOPES_DOCENTE.bytesDelJson
}

/** El mensaje del primer tope que se pasa, o null si el cuestionario entra. */
export function errorDeTopesDeCuestionario(datos: { title: string; selectedTopics: unknown[]; questions: unknown[] }): string | null {
  if (datos.title.length > TOPES_DOCENTE.titulo) return T.titulo(TOPES_DOCENTE.titulo)
  if (datos.questions.length > TOPES_DOCENTE.preguntas) return T.preguntas(TOPES_DOCENTE.preguntas)
  if (datos.selectedTopics.length > TOPES_DOCENTE.temas) return T.temas(TOPES_DOCENTE.temas)
  if (pesaDemasiado(datos.questions) || pesaDemasiado(datos.selectedTopics)) return T.peso
  return null
}

/** El mensaje del primer tope que se pasa, o null si la materia entra. */
export function errorDeTopesDePrograma(datos: { subjectName: string; units: unknown[] }): string | null {
  if (datos.subjectName.length > TOPES_DOCENTE.nombreDeMateria) return T.nombreDeMateria(TOPES_DOCENTE.nombreDeMateria)
  if (datos.units.length > TOPES_DOCENTE.unidades) return T.unidades(TOPES_DOCENTE.unidades)
  if (pesaDemasiado(datos.units)) return T.peso
  return null
}

/** Un peso en bytes que cabe en la columna: entero, no negativo y razonable; si no, null (no se guarda). */
export function pesoValido(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') return null
  const n = Number(valor)
  return Number.isInteger(n) && n >= 0 && n <= 2_000_000_000 ? n : null
}
