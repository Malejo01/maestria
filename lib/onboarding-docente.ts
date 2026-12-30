/**
 * AM7 · «Tus primeros pasos»: cinco pasos que se tildan solos.
 *
 *   1. Cargar tu temario
 *   2. Agregar un alumno
 *   3. Generar y revisar un cuestionario
 *   4. Asignarlo a un grupo
 *   5. Ver cómo le fue a un alumno
 *
 * El progreso NO se guarda: se deduce de los datos que el docente ya creó
 * (materias, temas, miembros de sus grupos, tareas, intentos). Es una decisión,
 * no un atajo:
 *
 *  - Un campo de progreso es una columna que describe un final, y este repo ya
 *    pagó tres veces por columnas así que nadie escribe (docs/roadmap.md,
 *    "El esquema modela el ciclo completo; el código implementa sólo la mitad").
 *    Un paso deducido no se puede desincronizar de la realidad: si el docente
 *    borra su única materia, el paso se desmarca solo.
 *  - Si abandona a mitad y vuelve mañana, o entra desde otro dispositivo,
 *    retoma donde estaba.
 *  - No necesita migración.
 *
 * Reemplaza a los cuatro hitos de siempre y al arranque de tres pasos de la
 * tanda AB (la lógica del arranque sigue en lib/arranque-docente.ts sólo para
 * los mails de bienvenida).
 *
 * Este módulo es la regla, pura y testeada. Los datos los trae
 * lib/onboarding-docente-server.ts.
 */

import type { PasoDelRecorrido } from '@/lib/recorrido'
import { EMPEZAR_CON_UN_CURSO, PRIMEROS_PASOS as T, vocabularioDe } from '@/lib/textos'
import type { Almacen } from '@/lib/almacen-local'

export const PASOS =['temario', 'alumno', 'cuestionario', 'asignar', 'ficha'] as const
export type Paso = (typeof PASOS)[number]

/**
 * Dónde está el botón de cada paso. El valor de `data-recorrido` del botón es
 * el nombre del paso (`data-recorrido="alumno"`): ver lib/recorrido.ts.
 */
export const RUTA_DEL_PASO: Record<Paso, string> = {
  temario: '/teacher?seccion=materias',
  // `vista=alumnos`: un docente de curso abre en sus grupos, donde no está «+ Alumno».
  alumno: '/teacher?seccion=alumnos&vista=alumnos',
  cuestionario: '/teacher?seccion=tareas&armar=1',
  asignar: '/teacher?seccion=tareas',
  ficha: '/teacher?seccion=alumnos&vista=alumnos',
}

/** EQG4 · Sin ninguna materia: derecho al asistente, no a la lista vacía con otro «Crear materia». */
export const RUTA_CREAR_MATERIA = '/teacher?seccion=materias&crear=materia'

/** Si el botón de un paso no está, casi siempre falta hacer este otro antes. */
const PASO_QUE_FALTA: Record<Exclude<Paso, 'temario'>, Paso> = {
  alumno: 'temario',
  cuestionario: 'temario',
  asignar: 'cuestionario',
  ficha: 'asignar',
}

/**
 * AT6b · Lo que dice un paso. Con modalidad particular, «Mandáselo a tu alumno» (no hay grupo al que mandarlo);
 * en el resto, lo de siempre.
 */
export function textosDelPaso(paso: Paso, modalidad: 'particular' | 'curso' | null): { titulo: string; detalle: string; globo: string } {
  const base = T.pasos[paso]
  if (paso === 'asignar' && modalidad === 'particular') {
    const { titulo, detalle, globo } = T.pasos.asignar.particular
    return { titulo, detalle, globo }
  }
  // EQB29.2 · En curso el paso 2 es crear el curso: los alumnos entran por el link.
  if (paso === 'alumno' && modalidad === 'curso') {
    const { titulo, detalle, globo } = EMPEZAR_CON_UN_CURSO.paso
    return { titulo, detalle, globo }
  }
  // EQB27.2 · Con modalidad curso, «curso» donde los textos dicen «grupo».
  const v = vocabularioDe(modalidad)
  return { titulo: v(base.titulo), detalle: v(base.detalle), globo: v(base.globo) }
}

/**
 * El recorrido de un paso: la pantalla, el botón (`data-recorrido`), el texto
 * del globo y, si el botón no aparece, qué falta hacer antes con un botón que
 * lleva a ese paso.
 */
export function pasoDelRecorrido(paso: Paso, conAviso = true, modalidad: 'particular' | 'curso' | null = null): PasoDelRecorrido {
  // EQB29.2 · El paso 2 de curso señala «Crear curso», en la lista de cursos.
  const crearCurso = paso === 'alumno' && modalidad === 'curso'
  const base: PasoDelRecorrido = {
    ruta: crearCurso ? '/teacher?seccion=alumnos&vista=grupos' : RUTA_DEL_PASO[paso],
    objetivo: crearCurso ? 'crear-grupo' : paso,
    texto: textosDelPaso(paso, modalidad).globo,
  }
  if (!conAviso) return base
  const faltante = paso === 'temario' ? null : PASO_QUE_FALTA[paso]
  return {
    ...base,
    sinObjetivo: {
      texto: avisoSinBoton(paso, modalidad),
      ...(faltante
        ? { accion: { texto: T.irAlPaso(PASOS.indexOf(faltante) + 1), paso: pasoDelRecorrido(faltante, false, modalidad === 'curso' ? modalidad : null) } }
        : {}),
    },
  }
}

/** EQB23.2 · «Mandar a mi grupo» solo lo lee quien tiene grupo (o curso). */
function avisoSinBoton(paso: Paso, modalidad: 'particular' | 'curso' | null): string {
  if (paso === 'alumno' && modalidad === 'curso') return EMPEZAR_CON_UN_CURSO.paso.sinObjetivo
  if (paso === 'asignar' && modalidad === 'particular') return T.pasos.asignar.particular.sinObjetivo
  return vocabularioDe(modalidad)(T.pasos[paso].sinObjetivo)
}

/** Lo que hay que saber del docente para deducir en qué paso está. */
export interface DatosOnboarding {
  /** Materias propias activas (sin la de ejemplo ni la personal). */
  materias: number
  /** Temas sumados en todas sus materias: una materia sin temas todavía no tiene temario. */
  temas: number
  /** Personas activas en sus grupos más las invitadas que no entraron, sin contarlo a él. */
  alumnos: number
  /** EQB29.2 · Modalidad curso y con un curso abierto: el paso 2 es crearlo. */
  cursoCreado?: boolean
  /** Cuestionarios guardados que ya revisó y aprobó (los que esperan su OK no cuentan). */
  tareasAprobadas: number
  /** Tareas mandadas a algún grupo. */
  tareasMandadas: number
  /**
   * Intentos de sus alumnos en tareas de sus grupos. El paso 5 se deduce de
   * acá: con al menos uno ya hay «cómo le fue» para mirar en la ficha.
   */
  intentos: number
}

export interface EstadoOnboarding {
  hechos: Record<Paso, boolean>
  cantidadHechos: number
  /** El primer paso sin hacer, o null si están los cinco. */
  siguiente: Paso | null
  completo: boolean
  /** EQD7.2 · La tarea ya se mandó y todavía no hay nadie: falta que entren, no mandarla. */
  esperandoAlumnos?: true
}

export function calcularOnboarding(datos: DatosOnboarding): EstadoOnboarding {
  const mandada = datos.tareasMandadas > 0
  const hechos: Record<Paso, boolean> = {
    // Sin materia no hay temario, tenga los temas que tenga un dato huérfano.
    temario: datos.materias > 0 && datos.temas > 0,
    alumno: datos.alumnos > 0 || datos.cursoCreado === true,
    // Mandar una tarea es haberla aprobado: ya pasó por la revisión.
    cuestionario: datos.tareasAprobadas > 0 || mandada,
    // EQB23.2 (H2): sin alumno ni invitación la tarea no le llegó a nadie.
    asignar: mandada && datos.alumnos > 0,
    ficha: datos.intentos > 0,
  }
  const siguiente = PASOS.find((paso) => !hechos[paso]) ?? null
  return {
    hechos,
    cantidadHechos: PASOS.filter((paso) => hechos[paso]).length,
    siguiente,
    completo: siguiente === null,
    ...(mandada && datos.alumnos === 0 ? { esperandoAlumnos: true as const } : {}),
  }
}

/**
 * BF5 · ¿«Tus primeros pasos» arranca desplegada? Sí mientras falten pasos y la docente todavía no mandó
 * ninguna tarea: la recién registrada no la ve plegada. Si ya eligió (la marca del navegador), manda su elección.
 */
export function primerosPasosAbiertosPorDefecto(datos: { hechos: number; total: number; tareasMandadas: number }, eleccion: boolean | null = null): boolean {
  if (eleccion !== null) return eleccion
  return datos.hechos < datos.total && datos.tareasMandadas < 1
}

/** Cuenta los temas de un `teacher_programs.units` sin confiar en su forma: es JSONB escrito por varias versiones. */
export function contarTemas(units: unknown): number {
  if (!Array.isArray(units)) return 0
  return units.reduce<number>((total, unidad) => {
    const temas = (unidad as { topics?: unknown } | null)?.topics
    return total + (Array.isArray(temas) ? temas.length : 0)
  }, 0)
}

/**
 * Lo único que se guarda en el navegador (no es progreso: es lo que vio esta
 * persona). Sin almacenamiento todo queda como «no pasó nada».
 *
 *  - `cerrado`: cerró la lista; se retoma desde el menú de la cuenta.
 *  - `vistaIncompleta`: la vio con pasos por hacer. Sólo así se la felicita:
 *    una docente que ya había terminado todo antes de que existiera la lista
 *    no recibe un «¡Terminaste!» de la nada.
 *  - `felicitado`: ya se la felicitó. Una sola vez.
 */
export interface MarcasDeLaLista {
  cerrado: boolean
  vistaIncompleta: boolean
  felicitado: boolean
}

export const SIN_MARCAS: MarcasDeLaLista = { cerrado: false, vistaIncompleta: false, felicitado: false }

/** Qué se dibuja: la lista, la felicitación (una vez) o nada. */
export function queMostrar(estado: EstadoOnboarding, marcas: MarcasDeLaLista): 'lista' | 'felicitacion' | null {
  if (estado.completo) return marcas.vistaIncompleta && !marcas.felicitado ? 'felicitacion' : null
  return marcas.cerrado ? null : 'lista'
}

const CLAVE = 'maestria-primeros-pasos'

/** Evento para que el menú de la cuenta y la lista se enteren de un cambio de marcas. */
export const EVENTO_PRIMEROS_PASOS = 'maestria:primeros-pasos'


export function leerMarcas(almacen: Almacen | null): MarcasDeLaLista {
  try {
    const crudo = almacen?.getItem(CLAVE)
    if (!crudo) return SIN_MARCAS
    const dato = JSON.parse(crudo) as Partial<MarcasDeLaLista> | null
    return {
      cerrado: dato?.cerrado === true,
      vistaIncompleta: dato?.vistaIncompleta === true,
      felicitado: dato?.felicitado === true,
    }
  } catch {
    return SIN_MARCAS
  }
}

export function guardarMarcas(almacen: Almacen | null, cambio: Partial<MarcasDeLaLista>): MarcasDeLaLista {
  const nuevas = { ...leerMarcas(almacen), ...cambio }
  try {
    almacen?.setItem(CLAVE, JSON.stringify(nuevas))
  } catch {
    // Sin almacenamiento, vale por esta carga.
  }
  return nuevas
}
