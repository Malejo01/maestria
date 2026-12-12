'use client'

import { useState, type ReactNode } from 'react'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'

/**
 * LS444 · La confirmación de lo que no se deshace (borrar, quitar, dejar de compartir). Siempre dice QUÉ se va a perder
 * (`titulo` con el nombre: «¿Borrar la tarea "Fracciones 2"?», nunca un «¿Estás seguro?»), el foco inicial queda en «Cancelar»
 * (es un `AlertDialog`: Radix lo pone ahí), Escape cancela, y el botón de confirmar es el destructivo del sistema.
 *
 * Mientras `ocupado`, no se cierra ni se puede apretar dos veces. Al terminar, quien la usa cierra (`abierto={false}`) y avisa; si
 * el botón que la abrió ya no existe, el foco pasa al encabezado de la pantalla (`FocoAlNavegar`).
 */
export function ConfirmarAccion({
  abierto,
  titulo,
  detalle,
  textoConfirmar,
  textoCancelar,
  textoOcupado,
  ocupado = false,
  error,
  alConfirmar,
  alCancelar,
  alCerrarFoco,
  children,
}: {
  abierto: boolean
  /** Con el nombre de lo que se pierde. */
  titulo: string
  detalle?: string
  textoConfirmar: string
  textoCancelar: string
  /** Lo que dice el botón mientras trabaja. Sin él, queda el de confirmar. */
  textoOcupado?: string
  ocupado?: boolean
  /** Si falló, el motivo, sin cerrar el diálogo. */
  error?: string | null
  alConfirmar: () => void
  alCancelar: () => void
  /** A dónde vuelve el foco al cerrar (por defecto, al botón que abrió el diálogo). */
  alCerrarFoco?: (evento: Event) => void
  children?: ReactNode
}) {
  // LS444b (revisor): quien la usa suele vaciar lo que se borraba al mismo tiempo que cierra; durante la animación de salida el
  // título y el detalle quedaban «¿Borrar la tarea ""?». Mientras está cerrada se muestran los últimos que se vieron abierta.
  const [visto, setVisto] = useState({ titulo, detalle })
  if (abierto && (visto.titulo !== titulo || visto.detalle !== detalle)) setVisto({ titulo, detalle })
  const mostrado = abierto ? { titulo, detalle } : visto
  return (
    <AlertDialog open={abierto} onOpenChange={(valor) => !valor && !ocupado && alCancelar()}>
      <AlertDialogContent className="rounded-lg border-borde sm:max-w-[460px]" onCloseAutoFocus={alCerrarFoco}>
        <AlertDialogHeader>
          <AlertDialogTitle className="text-texto">{mostrado.titulo}</AlertDialogTitle>
          {mostrado.detalle ? <AlertDialogDescription className="text-texto-suave">{mostrado.detalle}</AlertDialogDescription> : null}
        </AlertDialogHeader>
        {children}
        {error ? (
          <p role="alert" className="nota text-flojo">
            {error}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel asChild>
            <Boton variante="secundario" disabled={ocupado}>
              {textoCancelar}
            </Boton>
          </AlertDialogCancel>
          <Boton variante="destructivo" disabled={ocupado} aria-busy={ocupado || undefined} onClick={alConfirmar}>
            {ocupado && <Cargando />}
            {ocupado && textoOcupado ? textoOcupado : textoConfirmar}
          </Boton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
