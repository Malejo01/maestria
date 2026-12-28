import { borrarBorradoresDelNavegador } from '@/lib/borrador-tp'
import { borrarTodosDe } from '@/lib/borrador-local'
import { descartarPendientesDe } from '@/lib/guardado-pendiente'

/** Lo que este navegador guarda de quien usa la app, sin id en la clave. El tema y el aviso de cookies son del aparato: quedan. */
const CLAVES_SIN_DUENIO = [
  'maestria-storage',
  'maestria:plan-visto',
  'maestria-modalidad-elegida',
  'maestria-rol-elegido',
  'maestria:primeros-pasos-abiertos',
  'maestria-primeros-pasos',
  'maestria-recorrido',
  'maestria:inicio',
  'maestria:alumnos:filtro',
  'maestria:demo',
  'maestria:demo-oferta',
]

/**
 * EQE2.2 · Se borró la cuenta: fuera del navegador sus resultados sin mandar y sus borradores (los de otras personas de una
 * compu compartida quedan), y lo que no lleva id.
 */
export function limpiarLoDeLaPersona(userId: string): void {
  try {
    descartarPendientesDe(window.localStorage, userId)
    borrarTodosDe(window.localStorage, userId)
    for (const clave of CLAVES_SIN_DUENIO) window.localStorage.removeItem(clave)
    window.sessionStorage.clear()
  } catch {
    // Sin almacén no hay nada que limpiar.
  }
  borrarBorradoresDelNavegador()
}
