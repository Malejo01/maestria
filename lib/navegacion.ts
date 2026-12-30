/**
 * Los cuatro contextos de la app y la navegación de cada uno.
 *
 * Una persona está siempre en un solo contexto, y el contexto decide qué barra
 * ve. Es una función pura a propósito: la regla de "quién ve qué" es la que
 * más se rompía en la versión anterior (una sola barra para todos, con un
 * desplegable que cambiaba el rol en caliente), así que vive acá, con tests, y
 * no repartida en condicionales de JSX.
 *
 *  - visitante: sin cuenta ni cookie de invitado. No tiene navegación.
 *  - invitado:  entró a un grupo con su nombre. Ve su grupo y nada más.
 *  - alumno:    Mis tareas / Practicar / Mi progreso.
 *  - docente:   Hoy / Alumnos (o Grupos, según su modalidad) / Materias / Tareas (AG2).
 *
 * El docente NO ve la navegación del alumno… salvo cuando abre a propósito la
 * vista de alumno (otra pestaña, desde el menú de su cuenta). Ahí ve la barra
 * de alumno con un aviso encima, y su rol no cambia: `vistaPrevia` lo marca.
 */
import { NAVEGACION } from '@/lib/textos'
import type { Modalidad } from '@/lib/modalidad'
import { perfilEfectivo, vistaPorDefecto, type PerfilDeInicio } from '@/lib/perfil-de-inicio'
import { tieneMateriasPropias, type ContextoAlumno } from '@/lib/contexto-alumno'
import type { UserRole } from '@/lib/types'

export type Contexto = 'visitante' | 'invitado' | 'alumno' | 'docente'

export interface QuienMira {
  rol: UserRole | null
  esInvitado: boolean
  /** AG2 · Cómo da clases el docente: decide si el destino se llama «Alumnos» o «Grupos». */
  modalidad?: Modalidad | null
  /** AN1 · La preferencia de vista guardada (null: la que sale de la modalidad). No toca el cupo. */
  inicio?: PerfilDeInicio | null
  /** BJ3 · Qué tiene el alumno (grupos / sólo materias para el examen / nada). Sin dato, la barra de siempre. */
  contextoAlumno?: ContextoAlumno | null
  /** L62 (ux74-2) · Docente con cursos del instituto y ninguna materia propia: su pestaña son esos cursos. Sin dato, la de siempre. */
  soloCursosDelInstituto?: boolean
  /** L63 (ux75-1) · Coordinación que no da clases (ni cursos ni materias propias): sin «Cursos» ni «Alumnos». */
  soloCoordina?: boolean
}

export type IconoNav = 'inicio' | 'personas' | 'libro' | 'tarea' | 'lapiz' | 'avance'

export interface EntradaNav {
  id: string
  etiqueta: string
  href: string
  icono: IconoNav
}

/** AG2 · «hoy» es `/teacher` sin sección; «alumnos» es Alumnos o Grupos, según la modalidad. */
export type SeccionDocente = 'hoy' | 'alumnos' | 'materias' | 'tareas'

export const SECCION_DOCENTE_POR_DEFECTO: SeccionDocente = 'hoy'

const RUTA_CURSOS_DEL_INSTITUTO = '/teacher/institucion/cursos'

/**
 * BJ3 · La barra del alumno. La primera entrada es «Mis tareas» (/aulas), salvo para quien no tiene grupos y sí
 * materias para el examen: ahí es «Mis materias» (/autodidacta). Con grupos (tenga o no materias), sin nada o
 * sin dato, «Mis tareas» como siempre.
 *
 * L58 (C687) · «Practicar», con materias de «Me preparo solo», va a ellas (`?practicar=1`: con una sola, a la materia). Sin materias
 * propias, a `/practicar` como siempre.
 */
export function navDelAlumno(contexto?: ContextoAlumno | null, conMaterias: boolean = tieneMateriasPropias(contexto)): EntradaNav[] {
  const primera: EntradaNav =
    contexto === 'materias'
      ? { id: 'materias', etiqueta: NAVEGACION.alumno.materias, href: '/autodidacta', icono: 'libro' }
      : { id: 'tareas', etiqueta: NAVEGACION.alumno.tareas, href: '/aulas', icono: 'tarea' }
  return [
    primera,
    { id: 'practicar', etiqueta: NAVEGACION.alumno.practicar, href: conMaterias ? '/autodidacta?practicar=1' : '/practicar', icono: 'lapiz' },
    { id: 'progreso', etiqueta: NAVEGACION.alumno.progreso, href: '/history', icono: 'avance' },
  ]
}

/**
 * AG2/AN1 · La barra del docente: cuatro destinos. El de los alumnos depende del
 * perfil de inicio (preferencia de vista, no la modalidad: ésa decide el cupo):
 * «Alumnos» (perfil alumnos), «Cursos» (perfil cursos) o las dos entradas
 * (perfil ambos). Sin preferencia, el perfil sale de la modalidad.
 */
export function navDelDocente(modalidad: Modalidad | null | undefined, inicio?: PerfilDeInicio | null, soloCursosDelInstituto = false, soloCoordina = false): EntradaNav[] {
  const perfil = perfilEfectivo(modalidad, inicio)
  const alumnos: EntradaNav = {
    id: 'alumnos',
    etiqueta: NAVEGACION.docente.alumnos,
    href: '/teacher?seccion=alumnos&vista=alumnos',
    icono: 'personas',
  }
  const cursos: EntradaNav = {
    id: perfil === 'ambos' ? 'cursos' : 'alumnos',
    etiqueta: NAVEGACION.docente.grupos,
    href: '/teacher?seccion=alumnos&vista=grupos',
    icono: 'personas',
  }
  const propios = perfil === 'ambos' ? [alumnos, cursos] : perfil === 'cursos' ? [cursos] : [alumnos]
  // Sin materias no hay grupos propios: el listado estaría vacío aunque sus cursos tengan alumnos.
  const destinos = soloCoordina ? [] : soloCursosDelInstituto ? [{ ...cursos, id: 'alumnos', href: RUTA_CURSOS_DEL_INSTITUTO }] : propios
  return [
    { id: 'hoy', etiqueta: NAVEGACION.docente.hoy, href: '/teacher', icono: 'inicio' },
    ...destinos,
    { id: 'materias', etiqueta: NAVEGACION.docente.materias, href: '/teacher?seccion=materias', icono: 'libro' },
    { id: 'tareas', etiqueta: NAVEGACION.docente.tareas, href: '/teacher?seccion=tareas', icono: 'tarea' },
  ]
}

/** «Cómo das clases» (se abre desde el panel). Vive acá, y no en el componente de cliente, para que también la lea el servidor. */
export const RUTA_COMO_DAS_CLASES = '/teacher?comoDasClases=1'

/**
 * EQE3 · Quien todavía no tiene nada y ya está en «Me preparo solo» ve «Mis materias» desde el principio: antes la barra
 * cambiaba de nombre justo al crear la primera, y parecía otro lugar.
 */
function contextoEnLaRuta(contexto: ContextoAlumno | null | undefined, pathname: string): ContextoAlumno | null | undefined {
  return contexto === 'nada' && esDeMePreparoSolo(pathname) ? 'materias' : contexto
}

/** ux84-8: /preparar («¿Cuándo rendís?») es el primer paso de «Me preparo solo». */
function esDeMePreparoSolo(pathname: string): boolean {
  return ['/autodidacta', '/preparar'].some((ruta) => pathname === ruta || pathname.startsWith(ruta + '/'))
}

function esRutaDocente(pathname: string): boolean {
  return pathname === '/teacher' || pathname.startsWith('/teacher/')
}

/**
 * Las pantallas legales las ve cualquiera y no pertenecen a ningún rol; /cuenta/avisos es del docente pero no es una pantalla de alumno (AI1).
 * AT1: lo mismo vale para «Mi cuenta» (/cuenta), la página a la que lleva el menú de la cuenta.
 * EQE2.2: el alumno con cuenta también tiene la suya (y /cuenta/borrar), con su propia barra.
 */
function esRutaNeutral(pathname: string): boolean {
  if (pathname === '/terminos' || pathname === '/privacidad' || pathname === '/cuenta' || pathname === '/cuenta/avisos' || pathname === '/cuenta/borrar') return true
  // AG2: la ayuda, las novedades y los precios los usa cualquiera y llevan la barra de quien mira.
  return ['/ayuda', '/novedades', '/precios'].some((ruta) => pathname === ruta || pathname.startsWith(ruta + '/'))
}

export function esSeccionDocente(valor: string | null | undefined): valor is SeccionDocente {
  return valor === 'hoy' || valor === 'alumnos' || valor === 'materias' || valor === 'tareas'
}

/** EQB7.1b · La pestaña del panel del docente según la URL: la usan el servidor (qué leer) y el cliente (qué dibujar). */
export function seccionDocenteDeLaUrl(seccion: string | null | undefined, vista: string | null | undefined, agregar: string | null | undefined): SeccionDocente {
  if (esSeccionDocente(seccion)) return seccion
  return vista === 'grupos' || vista === 'alumnos' || agregar === '1' ? 'alumnos' : SECCION_DOCENTE_POR_DEFECTO
}

/**
 * P3: qué campanita va en la barra. El docente, la suya (sus grupos); el
 * alumno y el invitado, la suya (sus tareas). Ninguna para el visitante ni en
 * la vista previa: el docente no tiene avisos de alumno y mostrarle los de
 * otro sería peor que nada.
 */
export type Campanita = 'docente' | 'alumno' | null

export interface Caparazon {
  contexto: Contexto
  entradas: EntradaNav[]
  /** Un docente mirando las pantallas de alumno. Su rol sigue siendo DOCENTE. */
  vistaPrevia: boolean
  campanita: Campanita
}

export function resolverCaparazon(quien: QuienMira | null, pathname: string): Caparazon {
  if (!quien) return { contexto: 'visitante', entradas: [], vistaPrevia: false, campanita: null }
  if (quien.esInvitado) return { contexto: 'invitado', entradas: [], vistaPrevia: false, campanita: 'alumno' }

  if (quien.rol === 'DOCENTE') {
    if (esRutaDocente(pathname) || esRutaNeutral(pathname)) {
      return { contexto: 'docente', entradas: navDelDocente(quien.modalidad, quien.inicio, quien.soloCursosDelInstituto, quien.soloCoordina), vistaPrevia: false, campanita: 'docente' }
    }
    return { contexto: 'alumno', entradas: navDelAlumno(), vistaPrevia: true, campanita: null }
  }

  // ALUMNO, o una cuenta que todavía no eligió rol: mientras no elija, la
  // pantalla de bienvenida tapa todo, así que esta barra no llega a verse.
  // C687: «Practicar» mira lo que de verdad tiene, no el nombre que la primera pestaña toma en /autodidacta.
  return { contexto: 'alumno', entradas: navDelAlumno(contextoEnLaRuta(quien.contextoAlumno, pathname), tieneMateriasPropias(quien.contextoAlumno)), vistaPrevia: false, campanita: 'alumno' }
}

/** BV6b · La coordinación del instituto y su vista de ejemplo: no son de ninguna pestaña ni piden la acción primaria de la barra. */
export function esPantallaDeInstitucion(pathname: string): boolean {
  return pathname === '/teacher/institucion' || pathname.startsWith('/teacher/institucion/')
}

/**
 * BV (C12) · El cartel «Estás como invitado. Creá tu cuenta…» no va en «Me preparo solo»: el único
 * invitado que llega ahí es el del portal de un instituto, que no tiene que ver pedidos de cuenta;
 * su «Guardá tu progreso» aparece recién después de la primera práctica y se puede cerrar.
 */
export function muestraAvisoDeInvitado(pathname: string): boolean {
  return !(pathname === '/autodidacta' || pathname.startsWith('/autodidacta/'))
}

/** Qué entrada de la barra corresponde a la URL actual, o null si ninguna. */
export function entradaActiva(
  contexto: Contexto,
  pathname: string,
  seccion: string | null | undefined,
  /** AG2 · Pistas de la URL que mandan a Alumnos/Grupos aun sin `?seccion=` (`?vista=` y `?agregar=1`). */
  pistas: {
    vista?: string | null
    agregar?: boolean
    /** AN1: con «los dos», para distinguir Alumnos de Cursos. */
    ambos?: { modalidad: Modalidad | null | undefined }
    /** BJ3: con «Mis materias» en la barra, /autodidacta (y /aulas, su vacío) la marcan a ella. */
    contextoAlumno?: ContextoAlumno | null
    /** L62 (ux74-2) · Con su pestaña en los cursos del instituto, esa pantalla la marca. */
    soloCursosDelInstituto?: boolean
  } = {},
): string | null {
  if (contexto === 'docente') {
    if (pistas.soloCursosDelInstituto && pathname === RUTA_CURSOS_DEL_INSTITUTO) return 'alumnos'
    if (!esRutaDocente(pathname) || esPantallaDeInstitucion(pathname)) return null
    // W1: el banco y la revisión de una tarea cuelgan de "Tareas".
    if (pathname === '/teacher/banco' || pathname.startsWith('/teacher/banco/') || pathname === '/teacher/importar' || pathname === '/teacher/correcciones' || pathname.startsWith('/teacher/tareas/')) return 'tareas'
    // Grupos, fichas y diagnósticos cuelgan de Alumnos/Cursos; con «los dos», los grupos cuelgan de Cursos.
    if (pathname !== '/teacher') return pistas.ambos && pathname.startsWith('/teacher/grupos') ? 'cursos' : 'alumnos'
    const destino = (): string => {
      if (!pistas.ambos) return 'alumnos'
      const vista = pistas.vista === 'grupos' || pistas.vista === 'alumnos' ? pistas.vista : vistaPorDefecto('ambos', pistas.ambos.modalidad)
      return vista === 'grupos' ? 'cursos' : 'alumnos'
    }
    if (seccion === 'alumnos') return destino()
    if (esSeccionDocente(seccion)) return seccion
    // Los links de siempre (`/teacher?vista=grupos`, `/teacher?agregar=1`) siguen yendo a Alumnos/Cursos.
    if (pistas.vista === 'grupos' || pistas.vista === 'alumnos' || pistas.agregar) return destino()
    return SECCION_DOCENTE_POR_DEFECTO
  }

  if (contexto === 'alumno') {
    if (contextoEnLaRuta(pistas.contextoAlumno, pathname) === 'materias' && (pathname === '/aulas' || pathname.startsWith('/aulas/') || esDeMePreparoSolo(pathname))) return 'materias'
    if (pathname === '/aulas' || pathname.startsWith('/aulas/')) return 'tareas'
    if (pathname === '/practicar' || pathname.startsWith('/practicar/') || pathname === '/autodidacta' || pathname.startsWith('/autodidacta/')) return 'practicar'
    if (pathname === '/history' || pathname === '/tips') return 'progreso'
  }

  return null
}

/** A dónde va cada quien cuando entra a la raíz del sitio. Null = se queda en la entrada. */
export function inicioDe(quien: QuienMira | null): string | null {
  if (!quien) return null
  if (quien.esInvitado) return '/aulas'
  if (quien.rol === 'DOCENTE') return '/teacher'
  if (quien.rol === 'ALUMNO') return '/aulas'
  return null
}
