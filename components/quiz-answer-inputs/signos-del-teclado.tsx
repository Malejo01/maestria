'use client'

import { useLayoutEffect, useRef, type RefObject } from 'react'
import { RESPUESTA_NUMERICA as RN } from '@/lib/textos'

const BOTON = 'flex min-h-11 min-w-11 items-center justify-center rounded-md border border-borde-control bg-superficie-tarjeta px-4 cuerpo-l font-semibold text-texto hover:border-texto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco'

/**
 * ux84 · El teclado decimal de iOS no tiene «−» ni «/»: dos botones bajo el campo que insertan en el cursor, como la barra
 * matemática. No mandan nada. El «−» escribe el guion, que es lo que lee la corrección.
 */
export function SignosDelTeclado({ campo, valor, alCambiar }: { campo: RefObject<HTMLInputElement | null>; valor: string; alCambiar: (texto: string) => void }) {
  // Dónde dejar el cursor: se aplica cuando React ya puso el texto en el campo.
  const cursorPendiente = useRef<number | null>(null)
  useLayoutEffect(() => {
    const posicion = cursorPendiente.current
    const el = campo.current
    if (posicion === null || !el) return
    cursorPendiente.current = null
    el.focus()
    el.setSelectionRange(posicion, posicion)
  }, [valor, campo])

  function insertar(signo: string) {
    const desde = campo.current?.selectionStart ?? valor.length
    const hasta = campo.current?.selectionEnd ?? valor.length
    const texto = valor.slice(0, desde) + signo + valor.slice(hasta)
    // Un signo sobre el mismo signo no cambia el texto: el efecto no corre, así que el cursor va ahora.
    if (texto === valor) {
      campo.current?.focus()
      campo.current?.setSelectionRange(desde + signo.length, desde + signo.length)
      return
    }
    cursorPendiente.current = desde + signo.length
    alCambiar(texto)
  }

  return (
    <div className="flex justify-center gap-2">
      {/* Sin robarle el foco al campo (`onMouseDown`): el cursor sigue donde estaba y el teclado del celular no se cierra. */}
      <button type="button" aria-label={RN.signoMenos} onMouseDown={(e) => e.preventDefault()} onClick={() => insertar('-')} className={BOTON}>
        −
      </button>
      <button type="button" aria-label={RN.barraDeFraccion} onMouseDown={(e) => e.preventDefault()} onClick={() => insertar('/')} className={BOTON}>
        /
      </button>
    </div>
  )
}
