import { useCallback, useEffect, useRef } from 'react'

/**
 * L57 (C684) · Mientras guarda, el botón queda deshabilitado y el navegador manda el foco al <body>. Se anota cuál fue antes de
 * guardar y, al terminar, vuelve a él (solo si el foco sigue perdido).
 */
export function useDevolverElFoco(ocupado: boolean) {
  const pedido = useRef<string | null>(null)
  useEffect(() => {
    if (ocupado || !pedido.current) return
    const boton = document.getElementById(pedido.current)
    pedido.current = null
    if (!document.activeElement || document.activeElement === document.body) boton?.focus()
  }, [ocupado])
  return useCallback((idBoton: string) => {
    pedido.current = idBoton
  }, [])
}
