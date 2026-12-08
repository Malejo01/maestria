/**
 * BD11 · Títulos de pestaña. Puro y sin dependencias de servidor.
 *
 * Regla de privacidad: un nombre de alumno o de grupo solo entra en el título
 * de una página que exige sesión de docente dueño (la ficha, el grupo). Las
 * públicas (/aula, /informe, /probar, la ayuda…) usan un título estático.
 */
import { TITULOS } from '@/lib/textos'

/** El nombre si hay uno usable; si no, el título genérico. */
export function tituloConNombre(nombre: string | null | undefined, generico: string): string {
  const limpio = (nombre ?? '').replace(/\s+/g, ' ').trim()
  return limpio || generico
}

/** El título del panel del docente según `?seccion=` y `?vista=` (las mismas de lib/navegacion.ts). */
export function tituloDelPanel(seccion: string | null | undefined, vista?: string | null): string {
  if (seccion === 'alumnos') return vista === 'grupos' ? TITULOS.cursos : TITULOS.alumnos
  if (seccion === 'materias') return TITULOS.materias
  if (seccion === 'tareas') return TITULOS.tareas
  return TITULOS.hoy
}
