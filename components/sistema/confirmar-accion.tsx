'use client'

import { useState, type ReactNode } from 'react'
import * as AlertDialogPrimitive from '@radix-ui/react-alert-dialog'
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

const PARTE_EN_RENGLONES = 'h-auto min-h-11 min-w-0 whitespace-normal [overflow-wrap:anywhere]'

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
  confirmarComo = 'destructivo',
  cancelarComo = 'secundario',
  accionPrincipal,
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
  /** BZ5 · Un diálogo con dos caminos (quitar solo, o quitar y armar un link nuevo): el que confirma deja de ser el rojo y se ofrece como secundario neutro. */
  confirmarComo?: 'destructivo' | 'secundario' | 'principal'
  /** BZ5 · «Cancelar» sin peso (terciario) cuando hay una acción principal. L50: `principal` cuando lo recomendado es no seguir. */
  cancelarComo?: 'secundario' | 'terciario' | 'principal'
  /** BZ5 · La acción principal del diálogo, al final del pie (arriba en el celular). */
  accionPrincipal?: ReactNode
  children?: ReactNode
}) {
  // LS444b (revisor): quien la usa suele vaciar lo que se borraba al mismo tiempo que cierra; durante la animación de salida el
  // título y el detalle quedaban «¿Borrar la tarea ""?». Mientras está cerrada se muestran los últimos que se vieron abierta.
  const [visto, setVisto] = useState({ titulo, detalle })
  if (abierto && (visto.titulo !== titulo || visto.detalle !== detalle)) setVisto({ titulo, detalle })
  const mostrado = abierto ? { titulo, detalle } : visto
  // L53 (C650): `AlertDialogCancel` suma la variante outline, cuyo fondo claro tapa al principal (texto blanco sobre claro).
  const Cancelar = cancelarComo === 'principal' ? AlertDialogPrimitive.Cancel : AlertDialogCancel
  return (
    <AlertDialog open={abierto} onOpenChange={(valor) => !valor && !ocupado && alCancelar()}>
      <AlertDialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-lg border-borde sm:max-w-[460px]" onCloseAutoFocus={alCerrarFoco}>
        {/* EQC7.3 · Un nombre largo sin espacios ensanchaba el diálogo y sacaba los botones de la pantalla. */}
        <AlertDialogHeader className="min-w-0">
          <AlertDialogTitle className="min-w-0 text-texto [overflow-wrap:anywhere]">{mostrado.titulo}</AlertDialogTitle>
          {mostrado.detalle ? <AlertDialogDescription className="min-w-0 text-texto-suave [overflow-wrap:anywhere]">{mostrado.detalle}</AlertDialogDescription> : null}
        </AlertDialogHeader>
        {children}
        {error ? (
          <p role="alert" className="nota min-w-0 text-flojo [overflow-wrap:anywhere]">
            {error}
          </p>
        ) : null}
        <AlertDialogFooter className="min-w-0">
          <Cancelar asChild>
            <Boton variante={cancelarComo} className={PARTE_EN_RENGLONES} disabled={ocupado}>
              {textoCancelar}
            </Boton>
          </Cancelar>
          <Boton variante={confirmarComo} className={PARTE_EN_RENGLONES} disabled={ocupado} aria-busy={ocupado || undefined} onClick={alConfirmar}>
            {ocupado && <Cargando />}
            {ocupado && textoOcupado ? textoOcupado : textoConfirmar}
          </Boton>
          {accionPrincipal}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
