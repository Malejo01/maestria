import { estadoDeDiagnostico, type EstadoDeCuestionario } from '@/lib/diagnostico-alumnos'
import type { ResultadoDeTema } from '@/lib/diagnostico-resultados'

/**
 * AO2 · Lo que el alumno ve de SU diagnóstico, y sólo cuando el docente lo
 * cerró. Parte pura.
 *
 * Es una lectura, no una nota: temas que tiene bien y temas que tiene que
 * reforzar. Nada de puntaje, porcentaje ni «3 de 5»: cada tema viaja con su
 * id y su nombre y nada más. Un tema que no respondió no se dice ni bien ni mal.
 */

export interface TemaParaElAlumno {
  temaId: string
  nombre: string
}

export interface LecturaParaElAlumno {
  bien: TemaParaElAlumno[]
  aReforzar: TemaParaElAlumno[]
  /** Los temas a reforzar que existen en el programa: los que «Practicar lo que me falta» puede pedir. */
  practicables: { id: string; name: string }[]
}

export function lecturaParaElAlumno(temas: ResultadoDeTema[]): LecturaParaElAlumno {
  // Un tema puede estar en dos cuestionarios: si falló en alguno, es a reforzar.
  const porTema = new Map<string, { nombre: string; fallo: boolean; acerto: boolean }>()
  for (const t of temas) {
    const actual = porTema.get(t.temaId) ?? { nombre: t.nombre, fallo: false, acerto: false }
    if (t.estado === 'fallo') actual.fallo = true
    if (t.estado === 'acerto') actual.acerto = true
    porTema.set(t.temaId, actual)
  }
  const bien: TemaParaElAlumno[] = []
  const aReforzar: TemaParaElAlumno[] = []
  for (const [temaId, t] of porTema) {
    if (t.fallo) aReforzar.push({ temaId, nombre: t.nombre })
    else if (t.acerto) bien.push({ temaId, nombre: t.nombre })
  }
  return {
    bien,
    aReforzar,
    practicables: aReforzar.filter((t) => !t.temaId.startsWith('sin-tema:')).map((t) => ({ id: t.temaId, name: t.nombre })),
  }
}

/** El resultado es del alumno recién cuando el diagnóstico está cerrado: abierto o por aprobar, nada. */
export function puedeVerSuResultado(estados: readonly EstadoDeCuestionario[]): boolean {
  return estadoDeDiagnostico(estados) === 'cerrado'
}
