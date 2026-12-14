import { NAVEGACION } from '@/lib/textos'

/**
 * AG · «Saltar al contenido»: el primer elemento enfocable de cada marco (caparazón, entrada, /admin y hojas de `(focus)`), oculto
 * hasta recibir el foco y entonces a la vista arriba a la izquierda. Apunta al `#contenido` del marco (LS406). LS418 · Un solo
 * componente para los cuatro marcos: el texto sale de `NAVEGACION.saltar`.
 */
export function SaltarAlContenido() {
  return (
    <a
      href="#contenido"
      className="cuerpo-s sr-only rounded-md bg-accion px-4 py-2 font-bold text-texto-sobre-accion focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 print:hidden"
    >
      {NAVEGACION.saltar}
    </a>
  )
}
