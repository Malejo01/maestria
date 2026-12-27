'use client'

import { useToast } from '@/hooks/use-toast'
import { duracionDelAviso } from '@/lib/duracion-del-aviso'
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from '@/components/ui/toast'

export function Toaster() {
  const { toasts } = useToast()

  return (
    <ToastProvider>
      {toasts.map(function ({ id, title, description, action, ...props }) {
        return (
          <Toast key={id} {...props} duration={duracionDelAviso({ title, description, ...props })}>
            <div className="grid min-w-0 gap-1 [overflow-wrap:anywhere]">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && (
                <ToastDescription>{description}</ToastDescription>
              )}
            </div>
            {action}
            <ToastClose />
          </Toast>
        )
      })}
      {/* AQ2: en el celular el aviso va abajo, sobre la barra y el botón «¿Algo no anduvo?» (arriba tapaba «+ Alumno»); en escritorio, sobre ese botón. */}
      <ToastViewport className="print:hidden max-sm:bottom-[calc(var(--alto-barra-inferior,0px)+env(safe-area-inset-bottom)+3.5rem)] max-sm:top-auto sm:bottom-16" />
    </ToastProvider>
  )
}
