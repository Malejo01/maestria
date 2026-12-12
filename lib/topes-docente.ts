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
  /** LS404: la jurisdicción de una materia («Provincia de Buenos Aires»). */
  jurisdiccion: 120,
  /** LS404: el contexto pedagógico que la pantalla guarda con un cuestionario (varias líneas). */
  contextoPedagogico: 20_000,
  unidades: 100,
  /** Largo (en caracteres, no en bytes) del JSON serializado de lo que se guarda. */
  caracteresDelJson: 1_000_000,
} as const

/** El código que acompaña al 400 de un tope: el cliente lo reconoce y muestra el texto del servidor. */
export const CODIGO_TOPE = 'tope'

const caracteres = (valor: unknown): number => JSON.stringify(valor ?? null).length

/** Cuánto tenía ya guardado lo que se edita: lo que ya pasaba un tope puede seguir editándose mientras no crezca. */
export interface Previo {
  title?: string
  preguntas?: number
  temas?: number
  caracteresDePreguntas?: number
  caracteresDeTemas?: number
  nombreDeMateria?: string
  unidades?: number
  caracteresDeUnidades?: number
}

/** Se pasa del tope Y crece respecto de lo guardado (sin guardado previo, alcanza con pasarse). */
const excede = (valor: number, tope: number, previo: number | undefined) => valor > tope && (previo === undefined || valor > previo)

/**
 * El mensaje del primer tope que se pasa, o null si entra. Cada campo se mide
 * sólo si viene (un autoguardado que manda sólo `questions` no mide el título).
 * Con `previo` (una edición), un campo que ya estaba por encima del tope entra
 * mientras no sea más grande que lo guardado.
 */
export function errorDeTopesDeCuestionario(
  datos: { title?: string; selectedTopics?: unknown[]; questions?: unknown[] },
  previo?: Previo,
): string | null {
  // El título pasado de largo sólo entra si es el mismo que ya estaba guardado (reenviado sin tocar); otro de igual largo, no.
  if (datos.title !== undefined && datos.title.length > TOPES_DOCENTE.titulo && datos.title.trim() !== previo?.title?.trim()) {
    return T.titulo(TOPES_DOCENTE.titulo)
  }
  if (datos.questions !== undefined) {
    if (excede(datos.questions.length, TOPES_DOCENTE.preguntas, previo?.preguntas)) return T.preguntas(TOPES_DOCENTE.preguntas)
    if (excede(caracteres(datos.questions), TOPES_DOCENTE.caracteresDelJson, previo?.caracteresDePreguntas)) return T.peso
  }
  if (datos.selectedTopics !== undefined) {
    if (excede(datos.selectedTopics.length, TOPES_DOCENTE.temas, previo?.temas)) return T.temas(TOPES_DOCENTE.temas)
    if (excede(caracteres(datos.selectedTopics), TOPES_DOCENTE.caracteresDelJson, previo?.caracteresDeTemas)) return T.peso
  }
  return null
}

/** Lo mismo para una materia: cada campo se mide sólo si viene, y lo que ya estaba pasado no se vuelve a frenar si no crece. */
export function errorDeTopesDePrograma(datos: { subjectName?: string; units?: unknown[] }, previo?: Previo): string | null {
  if (datos.subjectName !== undefined && excede(datos.subjectName.length, TOPES_DOCENTE.nombreDeMateria, previo?.nombreDeMateria?.length)) {
    return T.nombreDeMateria(TOPES_DOCENTE.nombreDeMateria)
  }
  if (datos.units !== undefined) {
    if (excede(datos.units.length, TOPES_DOCENTE.unidades, previo?.unidades)) return T.unidades(TOPES_DOCENTE.unidades)
    if (excede(caracteres(datos.units), TOPES_DOCENTE.caracteresDelJson, previo?.caracteresDeUnidades)) return T.peso
  }
  return null
}

/** Un peso en bytes que cabe en la columna: entero, no negativo y razonable; si no, null (no se guarda). */
export function pesoValido(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') return null
  const n = Number(valor)
  return Number.isInteger(n) && n >= 0 && n <= 2_000_000_000 ? n : null
}

/** Recorta un nombre al tope del título (para los que se arman solos: nunca nacen más largos que lo que la API acepta). */
export const recortarTitulo = (titulo: string): string => titulo.slice(0, TOPES_DOCENTE.titulo).trim()
