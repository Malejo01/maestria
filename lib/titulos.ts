/**
 * BD11 · Títulos de pestaña. Puro y sin dependencias de servidor.
 *
 * Regla de privacidad: un nombre de alumno o de grupo solo entra en el título
 * de una página que exige sesión de docente dueño (la ficha, el grupo). Las
 * públicas (/aula, /informe, /probar, la ayuda…) usan un título estático.
 */
import { ADMIN, TITULOS, TITULOS_PESTANAS_DEL_GRUPO } from '@/lib/textos'
import type { PestanaDelGrupo } from '@/lib/grupo-del-docente'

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

/** BD15 · «Lengua · Tareas»: el grupo y la pestaña que se mira (la marca la agrega el template del layout). */
export function tituloDelGrupo(nombre: string | null | undefined, pestana: PestanaDelGrupo): string {
  return `${tituloConNombre(nombre, TITULOS.grupo)} · ${TITULOS_PESTANAS_DEL_GRUPO[pestana]}`
}

/** LS403 · El cuestionario de muestra de un nivel: su título cambia al elegir el nivel, así el lector de pantalla anuncia el cambio. */
export function tituloDeMuestra(nivel: string): string {
  return `${TITULOS.probar} · ${nivel}`
}

/** LS364 · «Embudo · Administración»: cada página de /admin lleva el nombre de su sección (la marca la agrega el template). */
export function tituloDeAdmin(pagina: string): string {
  return `${pagina} · ${TITULOS.admin}`
}

/** LS364 · Los nombres de las secciones del panel, para `tituloDeAdmin(SECCION_ADMIN.embudo)`. */
export const SECCION_ADMIN = ADMIN.secciones
