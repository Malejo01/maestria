'use client'

import { useLayoutEffect, useRef, type ComponentProps } from 'react'

/** Un salto de línea (o varios) y los espacios que lo rodean pasan a un solo espacio. */
export function sinSaltosDeLinea(texto: string): string {
  return texto.replace(/\s*[\r\n]+\s*/g, ' ')
}

type Props = Omit<ComponentProps<'textarea'>, 'onChange' | 'value' | 'rows'> & {
  value: string
  onChange: (valor: string) => void
}

/**
 * Un nombre (de unidad, de tema) que se lee ENTERO aunque sea largo: un `textarea` que crece solo con lo que
 * se escribe, pero con valor de una sola línea (Enter no agrega una línea nueva y un pegado con saltos se aplana).
 *
 * El alto lo da `field-sizing: content` (clase `field-sizing-content`); donde el navegador no lo soporta, un ajuste
 * con el alto del contenido (`scrollHeight`). Conserva `maxLength`, `aria-label`, `id` y el resto de las props.
 */
export function CampoDeUnaLinea({ value, onChange, onKeyDown, className = '', ...resto }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const soportaFieldSizing = typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('field-sizing', 'content')
    if (soportaFieldSizing) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])

  return (
    <textarea
      // Enter no hace un renglón nuevo acá (no manda nada): la tecla del teclado dice «Listo». Quien lo use puede pisarlo.
      enterKeyHint="done"
      {...resto}
      ref={ref}
      rows={1}
      value={value}
      className={`field-sizing-content resize-none overflow-hidden py-2 leading-snug ${className}`}
      onChange={(e) => onChange(sinSaltosDeLinea(e.target.value))}
      onKeyDown={(e) => {
        onKeyDown?.(e)
        // Un teclado de idiomas (japonés, chino, coreano…) usa Enter para CONFIRMAR lo compuesto: ahí no se bloquea.
        // `keyCode 229` es lo que mandan los navegadores que no marcan `isComposing` en ese keydown (Safari).
        const componiendo = e.nativeEvent.isComposing || e.keyCode === 229
        if (!e.defaultPrevented && e.key === 'Enter' && !componiendo) e.preventDefault()
      }}
    />
  )
}
