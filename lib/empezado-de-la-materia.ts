import { cargarBorrador, evaluarBorrador, PREFIJO_DE_MATERIA, resumenDeBorrador, type Almacen } from './borrador-cuestionario'
import { cargarBorradorDelTP, resumenDelTP } from './borrador-del-trabajo-practico'

/**
 * CP1 · Lo que la alumna dejó empezado en una materia de «Me preparo solo», visto desde la lista.
 *
 * Misma lectura y misma prioridad que la capa de la materia (`BorradorDelTrabajoPractico`): primero el cuestionario
 * `materia-<id>` si sirve; si no, el trabajo práctico vigente. El simulacro no se guarda y no aparece.
 *
 * Solo lee: no mueve borradores viejos ni borra los vencidos (eso lo hace la materia al abrirse). Para garantizarlo,
 * las lecturas pasan por un almacén que ignora `setItem` y `removeItem`.
 */
export type EmpezadoDeLaMateria =
  | { tipo: 'cuestionario'; respondidas: number; total: number }
  | { tipo: 'trabajo'; conRespuesta: number; total: number }

function soloLectura(almacen: Almacen): Almacen {
  return {
    getItem: (clave) => almacen.getItem(clave),
    setItem: () => undefined,
    removeItem: () => undefined,
  }
}

export function empezadoDeLaMateria(almacen: Almacen | null, viewerId: string | null, materiaId: number, ahora: Date): EmpezadoDeLaMateria | null {
  if (!almacen || !viewerId) return null
  try {
    const lectura = soloLectura(almacen)
    const cuestionario = cargarBorrador(lectura, viewerId, `${PREFIJO_DE_MATERIA}${materiaId}`)
    if (cuestionario && evaluarBorrador(cuestionario, { ahora }).valido) {
      const { respondidas, total } = resumenDeBorrador(cuestionario)
      return { tipo: 'cuestionario', respondidas, total }
    }
    const trabajo = cargarBorradorDelTP(lectura, viewerId, materiaId, ahora.getTime())
    if (trabajo) {
      const { conRespuesta, total } = resumenDelTP(trabajo)
      return { tipo: 'trabajo', conRespuesta, total }
    }
    return null
  } catch {
    return null
  }
}
