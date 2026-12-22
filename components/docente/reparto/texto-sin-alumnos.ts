import { createContext } from 'react'
import { REPARTO, type Vocabulario } from '@/lib/textos'

/**
 * EQB20.1 · «Los alumnos de esta práctica ya no están en…» según la modalidad. La página del grupo lo provee
 * por contexto (no pide el plan de nuevo). Va aparte para que la página no cargue el reparto entero (AL3).
 */
export const textoSinAlumnosDelReparto = (particular: boolean, v: Vocabulario) =>
  particular ? REPARTO.errores.sinAlumnosParticular : v(REPARTO.errores.sinAlumnos)

export const TextoSinAlumnosDelReparto = createContext<string>(REPARTO.errores.sinAlumnos)
