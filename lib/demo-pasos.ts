/**
 * AN2 · La demo guiada, como datos.
 *
 * Son los pasos del recorrido de AM7 (lib/recorrido.ts): cada uno lleva a una
 * pantalla e ilumina el botón real (`data-recorrido`). Las rutas con id salen de
 * lo que devuelve el endpoint de ejemplo (`grupoId`), nunca se inventan.
 *
 * «Generar» NO llama a la IA: el paso sólo ilumina la pestaña «Armar» y explica.
 * Nada de acá cambia datos.
 */
import { rutaDePestana } from '@/lib/grupo-del-docente'
import type { PasoDelRecorrido } from '@/lib/recorrido'
import { DEMO } from '@/lib/textos'

export const RUTA_DE_MATERIAS = '/teacher?seccion=materias'

/** El último paso: crear la materia propia. */
export const PASO_CON_TU_MATERIA: PasoDelRecorrido = { ruta: RUTA_DE_MATERIAS, objetivo: 'crear-materia', texto: DEMO.pasos.final }

/** Los pasos de la demo. Sin grupo de ejemplo (no debería pasar), los que dependen de él se omiten. */
export function pasosDeLaDemo(grupoId: number | null): PasoDelRecorrido[] {
  const delGrupo = (pestana: 'alumnos' | 'tareas', objetivo: string, texto: string): PasoDelRecorrido[] =>
    grupoId === null ? [] : [{ ruta: rutaDePestana(grupoId, pestana), objetivo, texto }]
  return [
    { ruta: RUTA_DE_MATERIAS, objetivo: 'materia', texto: DEMO.pasos.materia },
    ...delGrupo('alumnos', 'grupo-lista-alumnos', DEMO.pasos.alumnos),
    { ruta: '/teacher?seccion=tareas', objetivo: 'tareas-armar', texto: DEMO.pasos.generar },
    { ruta: '/teacher?seccion=tareas', objetivo: 'tareas-guardadas', texto: DEMO.pasos.revisar },
    ...delGrupo('tareas', 'grupo-quienes', DEMO.pasos.resultados),
    ...delGrupo('alumnos', 'grupo-ficha', DEMO.pasos.ficha),
    PASO_CON_TU_MATERIA,
  ]
}
