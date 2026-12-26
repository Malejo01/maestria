'use client'

import { useEffect, useId, useRef, useSyncExternalStore, type ComponentProps, type MouseEvent } from 'react'
import { Boton } from '@/components/sistema/boton'
import { tomarToqueTemprano } from '@/lib/toque-temprano'
import { cn } from '@/lib/utils'

const sinCambios = () => () => {}

/**
 * EQC2.2 · Un botón del HTML del servidor que no pierde el toque si la página todavía no responde (lib/toque-temprano.ts).
 * Mientras tanto el navegador abre `aviso` (con `autoFocus`, así un lector de pantalla lo lee) y el botón queda marcado.
 * `popover="auto"`: un solo aviso abierto a la vez, vale el último toque. Ya activo, es un `Boton` común.
 */
export function BotonQueEspera({ aviso, onClick, className, children, ...props }: Omit<ComponentProps<typeof Boton>, 'onClick' | 'asChild'> & { aviso: string; onClick: () => void }) {
  const id = useId()
  // `false` en el servidor y mientras se hidrata (mismo dibujo); `true` en cuanto la página responde.
  const activo = useSyncExternalStore(sinCambios, () => true, () => false)
  const caja = useRef<HTMLDivElement>(null)
  const accion = useRef(onClick)
  useEffect(() => {
    accion.current = onClick
  })
  // Corre antes de que se saque el aviso (los efectos del primer dibujo van antes del redibujo). En un botón que nace
  // en el navegador no hay aviso que mirar.
  useEffect(() => {
    if (!tomarToqueTemprano(caja.current)) return
    // Safari no enfoca un botón al tocarlo: sin esto, al salir de lo que se abre no habría a quién devolverle el foco.
    ;(caja.current?.previousElementSibling as HTMLElement | null)?.focus({ preventScroll: true })
    accion.current()
  }, [])

  return (
    <>
      <Boton
        {...props}
        {...(activo ? {} : { popoverTarget: id, popoverTargetAction: 'show' as const })}
        className={cn('[&:has(+:popover-open)]:outline-2 [&:has(+:popover-open)]:outline-offset-2 [&:has(+:popover-open)]:outline-foco', className)}
        onClick={(e: MouseEvent<HTMLButtonElement>) => {
          // Si React atiende el toque mientras todavía activa, que el navegador no abra además el aviso: se abriría dos veces.
          e.preventDefault()
          onClick()
        }}
      >
        {children}
      </Boton>
      {!activo && (
        <div
          ref={caja}
          id={id}
          popover="auto"
          autoFocus
          tabIndex={-1}
          className="cuerpo-s inset-x-4 top-auto bottom-24 m-auto hidden max-w-sm rounded-lg border border-accion bg-superficie-tarjeta p-4 text-center font-semibold text-texto [&:popover-open]:block"
        >
          {aviso}
        </div>
      )}
    </>
  )
}
