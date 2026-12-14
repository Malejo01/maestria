import { useState } from 'react'

/**
 * LS9 · Cuántas veces se abrió algo (un diálogo). Sirve de `key` del contenido que tiene estado propio:
 * cada apertura monta el contenido de cero, sin un efecto que reinicie el estado a mano.
 *
 * Sube cuando `open` pasa de falso a verdadero y NO al cerrarse: el diálogo conserva su contenido mientras se
 * anima el cierre. Se ajusta durante el render (el patrón de React para estado derivado de una prop), no en un efecto.
 */
export function useAperturas(open: boolean): number {
  const [anterior, setAnterior] = useState(open)
  const [aperturas, setAperturas] = useState(0)
  if (open !== anterior) {
    setAnterior(open)
    if (open) setAperturas((n) => n + 1)
  }
  return aperturas
}
