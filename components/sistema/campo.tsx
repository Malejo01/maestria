import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

/**
 * Un campo del sistema: etiqueta, ayuda opcional y el mensaje de error, con el
 * control asociado a ambos (`aria-describedby`, `aria-invalid`). Sirve para una
 * línea (`<input>`) o para varias (`multilinea`, `<textarea>`).
 *
 * El control mide 44 px de alto como mínimo: el área táctil no se negocia. Con
 * `ocultarEtiqueta` la etiqueta sigue ahí para los lectores de pantalla.
 */
export const CLASES_DE_CAMPO =
  'w-full min-h-11 rounded-md border border-borde-fuerte bg-superficie-tarjeta px-3 py-2 cuerpo-s text-texto placeholder:text-texto-suave placeholder:opacity-70 disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-flojo'

type Comun = {
  /** Se usa como `id` del control: es lo que lo une a su etiqueta. */
  id: string
  etiqueta: string
  ocultarEtiqueta?: boolean
  ayuda?: string
  error?: string
  className?: string
}

type DeUnaLinea = Comun & { multilinea?: false } & Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'className'>
type DeVarias = Comun & { multilinea: true } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id' | 'className'>

export function Etiqueta({
  htmlFor,
  id,
  oculta = false,
  className,
  children,
}: {
  /** Con `htmlFor` es la etiqueta de un control; sin él, el título de un grupo (`aria-labelledby`). */
  htmlFor?: string
  id?: string
  oculta?: boolean
  className?: string
  children: ReactNode
}) {
  const clases = cn('nota block font-semibold text-texto-suave', oculta && 'sr-only', className)
  if (htmlFor) {
    return (
      <label id={id} htmlFor={htmlFor} className={clases}>
        {children}
      </label>
    )
  }
  return (
    <p id={id} className={clases}>
      {children}
    </p>
  )
}

export function Campo({ id, etiqueta, ocultarEtiqueta, ayuda, error, className, multilinea, ...resto }: DeUnaLinea | DeVarias) {
  const idAyuda = ayuda ? `${id}-ayuda` : undefined
  const idError = error ? `${id}-error` : undefined
  // Un aria-describedby pasado por props se suma al de la ayuda y el error, no los pisa.
  const { ['aria-describedby']: describedPorProps, ...sinDescribed } = resto as { 'aria-describedby'?: string }
  const asociados = {
    id,
    'aria-describedby': [idAyuda, idError, describedPorProps].filter(Boolean).join(' ') || undefined,
    'aria-invalid': error ? true : undefined,
  }

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <Etiqueta htmlFor={id} oculta={ocultarEtiqueta}>
        {etiqueta}
      </Etiqueta>
      {ayuda && (
        <p id={idAyuda} className="nota text-texto-suave">
          {ayuda}
        </p>
      )}
      {multilinea ? (
        <textarea
          className={cn(CLASES_DE_CAMPO, 'resize-y')}
          {...asociados}
          {...(sinDescribed as TextareaHTMLAttributes<HTMLTextAreaElement>)}
        />
      ) : (
        <input className={CLASES_DE_CAMPO} {...asociados} {...(sinDescribed as InputHTMLAttributes<HTMLInputElement>)} />
      )}
      {error && (
        <p id={idError} role="alert" className="nota text-flojo">
          {error}
        </p>
      )}
    </div>
  )
}
