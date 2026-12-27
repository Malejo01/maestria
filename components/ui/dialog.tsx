'use client'

import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { XIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

/**
 * LS17 · Cambio mínimo sobre el código generado. Radix sólo devuelve el foco a su
 * `DialogTrigger`: en un diálogo controlado, que se abre desde un botón común,
 * cancela el foco automático y no hay a quién devolverlo (cae en <body>).
 * Acá se guarda quién tenía el foco cuando `open` pasa a true (en un layout effect:
 * corre antes de que el diálogo mueva el foco adentro) y `DialogContent` se lo
 * devuelve al cerrar. Un `onCloseAutoFocus` propio que haga preventDefault manda.
 */
const ElQueAbrio = React.createContext<React.RefObject<HTMLElement | null> | null>(null)

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  const quienAbrio = React.useRef<HTMLElement | null>(null)
  const abierto = props.open
  React.useLayoutEffect(() => {
    if (!abierto) return
    const activo = document.activeElement
    quienAbrio.current = activo instanceof HTMLElement && activo !== document.body ? activo : null
  }, [abierto])
  return (
    <ElQueAbrio.Provider value={quienAbrio}>
      <DialogPrimitive.Root data-slot="dialog" {...props} />
    </ElQueAbrio.Provider>
  )
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/50 print:hidden',
        className,
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  etiquetaDeCierre = 'Cerrar',
  onCloseAutoFocus,
  onScroll,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean
  /** Nombre accesible de la X, para cuando el diálogo ya tiene otro botón «Cerrar». */
  etiquetaDeCierre?: string
}) {
  const quienAbrio = React.useContext(ElQueAbrio)
  const cerrar = React.useRef<HTMLButtonElement>(null)
  return (
    <DialogPortal data-slot="dialog-portal">
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        onCloseAutoFocus={(evento) => {
          onCloseAutoFocus?.(evento)
          if (evento.defaultPrevented) return
          const el = quienAbrio?.current
          if (el && el.isConnected) {
            evento.preventDefault()
            el.focus()
          }
        }}
        className={cn(
          // `max-h` + `overflow-y-auto` es el arreglo del 24/08/2026, y va en el
          // base porque el agujero era del base: el diálogo se centra con
          // `top-[50%] translate-y-[-50%]` y NO tenía ninguna restricción de
          // altura, así que en un viewport bajo se salía por arriba y por abajo
          // sin forma de llegar al contenido — ni el diálogo ni el body
          // scrolleaban. Medido en el diálogo de generación: 786 px de alto,
          // recortado 9 px arriba y abajo en 1366×768, y con "Examen Mixto"
          // entero fuera de pantalla en 1280×720.
          //
          // `dvh` y no `vh`: en mobile la barra del navegador hace que `100vh`
          // sea más alto que lo que realmente se ve, que es el mismo bug otra
          // vez en otra pantalla.
          //
          // Los diálogos que ya declaran su propio `max-h-[NNvh]` no cambian:
          // tailwind-merge deja ganar al de la clase pasada por prop.
          'bg-background print:hidden data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 fixed top-[50%] left-[50%] z-50 grid max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 overflow-y-auto rounded-lg border p-6 shadow-lg duration-200 sm:max-w-lg',
          className,
        )}
        {...props}
        onScroll={(evento) => {
          onScroll?.(evento)
          // EQC15.3 · La X vive dentro de lo que se desliza: se la baja lo mismo que se deslizó, sin sacarla de su lugar en
          // el DOM (mismo orden de foco) ni sumar nada que corra el contenido.
          const x = cerrar.current
          if (!x || evento.target !== evento.currentTarget) return
          const bajado = evento.currentTarget.scrollTop
          x.style.transform = bajado > 0 ? `translateY(${bajado}px)` : ''
          x.toggleAttribute('data-desplazada', bajado > 0)
        }}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            ref={cerrar}
            data-slot="dialog-close"
            className="data-[desplazada]:bg-background data-[desplazada]:opacity-100 z-30 ring-offset-background focus:ring-ring data-[state=open]:bg-accent data-[state=open]:text-muted-foreground absolute top-4 right-4 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus:ring-2 focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
          >
            <XIcon />
            <span className="sr-only">{etiquetaDeCierre}</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-header"
      className={cn('flex flex-col gap-2 text-center sm:text-left', className)}
      {...props}
    />
  )
}

function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        'flex flex-col-reverse gap-2 sm:flex-row sm:justify-end',
        className,
      )}
      {...props}
    />
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn('text-lg leading-none font-semibold', className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn('text-muted-foreground text-sm', className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
