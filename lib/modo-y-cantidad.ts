import { MODO_Y_CANTIDAD } from '@/lib/textos'

export type ModoDeCuestionario = 'teorico' | 'practico' | 'mixto'

export const MODOS: readonly ModoDeCuestionario[] = ['teorico', 'practico', 'mixto']
export const ATAJOS_DE_CANTIDAD = [5, 10, 15] as const
export const CLAVE_ULTIMO_MODO = 'maestria:ultimo-modo'
/** Cuántas preguntas lleva una tarea: el rango que acepta el diálogo de «Generar». Lo comparten Armar y el Banco (BO5b). */
export const MIN_PREGUNTAS_POR_TAREA = 5
export const MAX_PREGUNTAS_POR_TAREA = 50

export function esModo(valor: unknown): valor is ModoDeCuestionario {
  return typeof valor === 'string' && (MODOS as readonly string[]).includes(valor)
}

/** Los atajos que caben en el rango permitido. */
export function atajosEnRango(min: number, max: number): number[] {
  return ATAJOS_DE_CANTIDAD.filter((n) => n >= min && n <= max)
}

/** La cantidad escrita, si es un entero dentro del rango; si no, null. */
export function cantidadValida(valor: string, min: number, max: number): number | null {
  if (valor.trim() === '') return null
  const n = Number(valor)
  return Number.isInteger(n) && n >= min && n <= max ? n : null
}

export function textoDelBoton(modo: ModoDeCuestionario, cantidad: number | null): string {
  return MODO_Y_CANTIDAD.boton(cantidad, modo)
}

/** Por qué «Generar» está deshabilitado, o null si se puede generar. */
export function motivoDeshabilitado(
  modo: ModoDeCuestionario | null,
  cantidadOk: boolean,
  min: number,
  max: number,
): string | null {
  if (!modo) return MODO_Y_CANTIDAD.motivoSinModo
  if (!cantidadOk) return MODO_Y_CANTIDAD.motivoCantidad(min, max)
  return null
}

/** El modo vecino al que van las flechas (circular). Sin modo marcado, la primera cae en el primero o el último. */
export function modoVecino(actual: ModoDeCuestionario | null, paso: 1 | -1): ModoDeCuestionario {
  if (!actual) return paso === 1 ? MODOS[0] : MODOS[MODOS.length - 1]
  const i = MODOS.indexOf(actual)
  return MODOS[(i + paso + MODOS.length) % MODOS.length]
}

type Almacen = Pick<Storage, 'getItem' | 'setItem'>

function almacenDelNavegador(): Almacen | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

/** El último modo que usó el alumno; ninguno si no hay o si el almacenamiento falla. */
export function leerUltimoModo(almacen: Almacen | null = almacenDelNavegador()): ModoDeCuestionario | null {
  try {
    const valor = almacen?.getItem(CLAVE_ULTIMO_MODO)
    return esModo(valor) ? valor : null
  } catch {
    return null
  }
}

export function guardarUltimoModo(modo: ModoDeCuestionario, almacen: Almacen | null = almacenDelNavegador()): void {
  try {
    almacen?.setItem(CLAVE_ULTIMO_MODO, modo)
  } catch {
    // Sin almacenamiento, la próxima vez no viene nada marcado.
  }
}
