import type { Nivel } from '@/lib/types'
import { canonicalGrado, extractGradoNumber, GRADOS_POR_NIVEL } from '@/lib/grado'
import { esFechaDeExamenRazonable, esFechaValida, LARGO_MAXIMO_OTRO, leerPreparacion, type Preparacion } from '@/lib/preparacion'
import { LARGO_MAXIMO_NOMBRE_DE_MATERIA, leerMateriaPendiente, NIVELES_DE_MATERIA } from '@/lib/materia-pendiente'
import { AGREGAR_ALUMNO, anioDeCursada, FICHA_PREPARACION } from '@/lib/textos'
import { tieneControles } from '@/lib/texto-de-campo'

/**
 * AE2 · «Agregar alumno»: la parte pura. El orden de las materias según el
 * nivel y el año elegidos, la preselección y la validación del alta. La usan el
 * modal (para mostrar errores junto a cada campo) y la ruta (para no confiar en
 * el cliente).
 */

export const LARGO_MAXIMO_NOMBRE_DE_ALUMNO = 80

/** Cómo se lee un año en el modal: «3.º año». Lo que no se puede leer, tal cual. */
export function etiquetaDeGrado(grado: string): string {
  const numero = extractGradoNumber(grado)
  return numero === null ? grado : anioDeCursada(numero)
}

export type MateriaDelDocente = { id: number; nombre: string; nivel: Nivel | null; grado: string | null }

export type EleccionDeMateria = { tipo: 'existente'; id: number } | { tipo: 'nueva'; nombre: string } | null

export type FormularioDeAlta = {
  nombre: string
  nivel: Nivel | null
  grado: string | null
  materia: EleccionDeMateria
  preparacion: Preparacion
}

export type CampoDelAlta = 'nombre' | 'nivel' | 'grado' | 'materia' | 'curso' | 'preparacion' | 'fecha'

export type DatosDeAlta = {
  nombre: string
  /** De la materia existente, o lo elegido para la nueva. */
  nivel: Nivel | null
  grado: string | null
  materia: { tipo: 'existente'; id: number } | { tipo: 'nueva'; nombre: string; nivel: Nivel; grado: string }
  /** null si no hay nada que guardar (o sin la 051). */
  preparacion: Preparacion | null
}

const E = AGREGAR_ALUMNO.errores

const clave = (texto: string) => texto.trim().toLowerCase()

/**
 * Primero las del nivel y año elegidos, después las del mismo nivel, después el
 * resto. Dentro de cada grupo, alfabético sin distinguir mayúsculas. No muta.
 */
export function ordenarMaterias(
  materias: readonly MateriaDelDocente[],
  nivel: Nivel | null,
  grado: string | null,
): MateriaDelDocente[] {
  const peso = (m: MateriaDelDocente) => {
    if (nivel && m.nivel === nivel) return grado && m.grado === grado ? 0 : 1
    return 2
  }
  return [...materias].sort(
    (a, b) => peso(a) - peso(b) || clave(a.nombre).localeCompare(clave(b.nombre), 'es') || a.id - b.id,
  )
}

/** El id si hay exactamente una materia; con más o ninguna, null (nada preseleccionado). */
export function materiaInicial(materias: readonly MateriaDelDocente[]): number | null {
  return materias.length === 1 ? materias[0].id : null
}

/** EQB28.1 · Un curso abierto de la docente, para elegir a cuál se suma el alumno. */
export type CursoAbierto = { id: number; nombre: string; materiaId: number }

/**
 * EQB28.1 · El curso al que va el alumno, entre los abiertos de la materia elegida. Con dos o más hay que elegirlo; uno que no
 * está entre ellos (ajeno o cerrado) no vale. `id` null: no hay nada que elegir.
 */
export function revisarCurso(deLaMateria: readonly { id: number }[], elegido: number | null): { ok: true; id: number | null } | { ok: false; error: string } {
  if (elegido !== null) return deLaMateria.some((c) => c.id === elegido) ? { ok: true, id: elegido } : { ok: false, error: E.cursoNoDisponible }
  return deLaMateria.length >= 2 ? { ok: false, error: E.curso } : { ok: true, id: null }
}

export function validarAlta(
  form: FormularioDeAlta,
  opciones: { materias: readonly MateriaDelDocente[]; hayLa051: boolean },
): { ok: true; datos: DatosDeAlta } | { ok: false; errores: Partial<Record<CampoDelAlta, string>> } {
  const errores: Partial<Record<CampoDelAlta, string>> = {}

  // LS404: los caracteres de control se miran antes de juntar los espacios (un salto de línea no es un espacio de un nombre).
  const nombre = (form.nombre ?? '').trim().replace(/\s+/g, ' ')
  if (!nombre || nombre.length > LARGO_MAXIMO_NOMBRE_DE_ALUMNO || tieneControles((form.nombre ?? '').trim())) errores.nombre = E.nombre

  let materia: DatosDeAlta['materia'] | null = null
  let nivel: Nivel | null = form.nivel
  let grado: string | null = form.grado
  const eleccion = form.materia
  if (eleccion?.tipo === 'existente') {
    const encontrada = opciones.materias.find((m) => m.id === eleccion.id)
    if (encontrada) {
      materia = { tipo: 'existente', id: encontrada.id }
      nivel = encontrada.nivel
      grado = encontrada.grado
    } else errores.materia = E.materia
  } else if (eleccion?.tipo === 'nueva' && opciones.hayLa051) {
    // Los tres motivos juntos: el modal marca cada campo que falta.
    const nivelValido = NIVELES_DE_MATERIA.find((n) => n === form.nivel) ?? null
    const gradoValido = nivelValido
      ? (GRADOS_POR_NIVEL[nivelValido] as readonly string[]).includes(canonicalGrado(form.grado ?? ''))
      : Boolean(form.grado?.trim())
    if (!eleccion.nombre?.trim() || tieneControles(eleccion.nombre.trim())) errores.materia = E.materiaNombre
    // LS413: más largo que el tope se avisa; antes `leerMateriaPendiente` lo cortaba sin decirlo.
    else if (eleccion.nombre.trim().replace(/\s+/g, ' ').length > LARGO_MAXIMO_NOMBRE_DE_MATERIA) errores.materia = E.materiaNombreLargo(LARGO_MAXIMO_NOMBRE_DE_MATERIA)
    if (!nivelValido) errores.nivel = E.nivel
    if (!gradoValido) errores.grado = E.grado
    const leida = leerMateriaPendiente({ nombre: eleccion.nombre, nivel: form.nivel, grado: form.grado })
    if (leida.ok) materia = { tipo: 'nueva', ...leida.datos }
  } else {
    errores.materia = E.materia
  }

  let preparacion: Preparacion | null = null
  if (opciones.hayLa051) {
    const cruda = form.preparacion
    if (cruda?.fecha && !esFechaValida(cruda.fecha)) errores.fecha = E.fecha
    else if (cruda?.fecha && !esFechaDeExamenRazonable(cruda.fecha)) errores.fecha = FICHA_PREPARACION.errores.fechaFueraDeRango
    if (cruda?.tipo === 'otro' && (!(cruda.otro ?? '').trim() || (cruda.otro ?? '').trim().length > LARGO_MAXIMO_OTRO || tieneControles((cruda.otro ?? '').trim()))) errores.preparacion = E.preparacionOtro
    const leida = leerPreparacion(cruda)
    preparacion = leida.tipo || leida.fecha ? leida : null
  }

  if (Object.keys(errores).length > 0 || !materia) return { ok: false, errores }
  return { ok: true, datos: { nombre, nivel, grado, materia, preparacion } }
}
