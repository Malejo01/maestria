/**
 * AN2 · La demo guiada, como datos.
 *
 * Son los pasos del recorrido de AM7 (lib/recorrido.ts): cada uno lleva a una
 * pantalla e ilumina el botón real (`data-recorrido`). Las rutas con id salen de
 * lo que devuelve el endpoint de ejemplo (`grupoId`), nunca se inventan.
 *
 * «Generar» NO llama a la IA: el paso sólo ilumina la pestaña «Armar» y explica.
 * Nada de acá cambia datos.
 *
 * AT4: «Ahora con tu materia» y «Borrar el ejemplo» se ofrecen al final (`demoEnCurso`), y un paso abre
 * «Ver quién la hizo» para mostrar cómo le fue a cada alumno en cada pregunta.
 */
import { rutaDePestana } from '@/lib/grupo-del-docente'
import type { EstadoDelRecorrido, PasoDelRecorrido } from '@/lib/recorrido'
import { DEMO } from '@/lib/textos'

/** El menú no pudo armar la demo: el inicio muestra el aviso (sessionStorage + evento, por si hay que navegar antes). */
export const CLAVE_FALLO_DEMO = 'maestria:demo-fallo'
export const EVENTO_FALLO_DEMO = 'maestria:demo-fallo'

export const RUTA_DE_MATERIAS = '/teacher?seccion=materias'

/** El último paso: crear la materia propia. */
export const PASO_CON_TU_MATERIA: PasoDelRecorrido = { ruta: RUTA_DE_MATERIAS, objetivo: 'crear-materia', texto: DEMO.pasos.final }

/** Los pasos de la demo. Sin grupo de ejemplo (no debería pasar), los que dependen de él se omiten. */
export function pasosDeLaDemo(grupoId: number | null): PasoDelRecorrido[] {
  const delGrupo = (pestana: 'alumnos' | 'tareas', objetivo: string, texto: string, extra: Partial<PasoDelRecorrido> = {}): PasoDelRecorrido[] =>
    grupoId === null ? [] : [{ ruta: rutaDePestana(grupoId, pestana), objetivo, texto, ...extra }]
  const pasos: PasoDelRecorrido[] = [
    { ruta: RUTA_DE_MATERIAS, objetivo: 'materia', texto: DEMO.pasos.materia },
    ...delGrupo('alumnos', 'grupo-lista-alumnos', DEMO.pasos.alumnos),
    { ruta: '/teacher?seccion=tareas', objetivo: 'tareas-armar', texto: DEMO.pasos.generar },
    { ruta: '/teacher?seccion=tareas', objetivo: 'tareas-guardadas', texto: DEMO.pasos.revisar },
    // «Siguiente» abre «Ver quién la hizo» (sin cambiar datos) para que el paso que sigue encuentre las preguntas de cada alumno.
    ...delGrupo('tareas', 'grupo-quienes', DEMO.pasos.resultados, { tocarAlSeguir: true }),
    ...delGrupo('tareas', 'grupo-preguntas', DEMO.pasos.preguntas),
    ...delGrupo('alumnos', 'grupo-ficha', DEMO.pasos.ficha),
    PASO_CON_TU_MATERIA,
  ]
  return pasos.map((p) => ({ ...p, demo: true }))
}

/**
 * AT4 · ¿Hay una demo a medias? Sí si el recorrido en curso es el de la demo y todavía no llegó a su último
 * paso (el de «Ahora con tu materia»): mientras tanto, el aviso del ejemplo no ofrece seguir ni borrar.
 */
export function demoEnCurso(estado: EstadoDelRecorrido | null): boolean {
  if (!estado || estado.pasos.length < 2) return false
  return estado.pasos[0].demo === true && estado.indice < estado.pasos.length - 1
}

/** AU6c · Con esta cantidad de «primeros pasos» hechos, el inicio ya no ofrece la demo (en el menú de la cuenta sigue). */
export const PASOS_HECHOS_PARA_NO_OFRECER_LA_DEMO = 3

export function ofreceLaDemoEnHoy(pasosHechos: number | null | undefined): boolean {
  return (pasosHechos ?? 0) < PASOS_HECHOS_PARA_NO_OFRECER_LA_DEMO
}
