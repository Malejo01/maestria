'use client'

/**
 * LS22 · Cuando armar las preguntas falla (por ejemplo, por el tope de uso de
 * la IA), el aviso sale pegado al botón que se apretó. El resto de la página
 * queda donde estaba.
 */
export function ErrorDeGeneracion({ texto }: { texto: string }) {
  return (
    <p role="alert" ref={(el) => el?.scrollIntoView?.({ block: 'nearest' })} className="cuerpo-s text-flojo" data-error-de-generacion="">
      {texto}
    </p>
  )
}
