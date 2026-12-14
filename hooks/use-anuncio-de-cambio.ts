'use client'

import { useState } from 'react'

/**
 * LS481 · El texto de una región viva (`role="status"`) para una pantalla que se refresca sola: se anuncia lo que CAMBIA, una vez.
 *
 * Un refresco con los mismos datos no toca el texto (no hay nada nuevo que decir), así que el lector de pantalla no repite nada.
 * Un `aria-live` que muestra «hace 3 s» o un total que se vuelve a escribir en cada pedido es ruido: acá no hay forma de caer en eso.
 *
 *  - Mientras `valor` es `null` (todavía no llegó nada) devuelve `''`.
 *  - Con el primer valor devuelve `inicial(valor)` (o `''` si no se pasa: la pantalla ya se leyó al entrar y no hay que decirlo).
 *  - Cuando el valor cambia (`igual`, por defecto `Object.is`) devuelve `cambio(anterior, nuevo)`. Si `cambio` devuelve `null`
 *    (cambió algo que no vale la pena anunciar) el texto anterior se queda como estaba.
 *
 * Se usa con `<Anuncio texto={...} />`, que está siempre montado (LS118).
 */
export function useAnuncioDeCambio<T>(
  valor: T | null,
  opciones: {
    inicial?: (valor: T) => string
    cambio: (anterior: T, nuevo: T) => string | null
    igual?: (a: T, b: T) => boolean
  },
): string {
  const [previo, setPrevio] = useState<T | null>(null)
  const [texto, setTexto] = useState('')
  // Ajuste de estado durante el render (patrón de React): sin efecto, sin un render de más con el texto viejo.
  if (valor !== null) {
    if (previo === null) {
      setPrevio(valor)
      setTexto(opciones.inicial ? opciones.inicial(valor) : '')
    } else if (!(opciones.igual ?? Object.is)(previo, valor)) {
      setPrevio(valor)
      const nuevo = opciones.cambio(previo, valor)
      if (nuevo !== null) setTexto(nuevo)
    }
  }
  return texto
}
