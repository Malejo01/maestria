'use client'

import { useState } from 'react'
import { Cargando } from '@/components/sistema/cargando'
import { Boton } from '@/components/sistema/boton'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useRefrescarSesion } from '@/hooks/use-refrescar-sesion'
import { inicioDe } from '@/lib/navegacion'
import { CUENTA } from '@/lib/textos'
import type { UserRole } from '@/lib/types'

/**
 * «Cambiar mi cuenta a…»: el cambio real de rol, con confirmación explícita y un texto que dice qué va a pasar.
 * Vive en el menú de la cuenta (para el alumno) y en «Mi cuenta» (para el docente), con la misma lógica.
 *
 * El rol viaja cacheado en el JWT: primero se guarda en la base y recién después se refresca la sesión, si no el
 * proxy sigue viendo el viejo (E1). Una carga completa a propósito: cambia el caparazón entero y el store.
 */
export function destinoDelCambio(rol: UserRole): UserRole {
  return rol === 'DOCENTE' ? 'ALUMNO' : 'DOCENTE'
}

export function textosDelCambio(rol: UserRole) {
  return destinoDelCambio(rol) === 'ALUMNO' ? CUENTA.cambiar.aAlumno : CUENTA.cambiar.aDocente
}

export function DialogoCambiarDeVista({
  rol,
  abierto,
  alCambiar,
  alVolverElFoco,
}: {
  /** El rol actual: el destino es el otro. */
  rol: UserRole
  abierto: boolean
  alCambiar: (abierto: boolean) => void
  /** El ítem que abrió el diálogo ya no existe al cerrarse: quien llama dice a dónde vuelve el foco. */
  alVolverElFoco?: () => void
}) {
  const actualizarSesion = useRefrescarSesion()
  const [cambiando, setCambiando] = useState(false)
  const [fallo, setFallo] = useState(false)
  const destino = destinoDelCambio(rol)
  const textos = textosDelCambio(rol)

  async function cambiarDeRol() {
    setCambiando(true)
    setFallo(false)
    try {
      const res = await fetch('/api/user/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: destino }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      // El rol viaja cacheado en el JWT: sin esto el proxy sigue viendo el viejo.
      await actualizarSesion()
      window.location.assign(inicioDe({ rol: destino, esInvitado: false }) ?? '/')
    } catch {
      setFallo(true)
      setCambiando(false)
    }
  }

  return (
    <AlertDialog open={abierto} onOpenChange={(valor) => !cambiando && alCambiar(valor)}>
      <AlertDialogContent
        className="rounded-lg border-borde"
        onCloseAutoFocus={(evento) => {
          if (!alVolverElFoco) return
          evento.preventDefault()
          alVolverElFoco()
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="titulo-m text-texto">{textos.titulo}</AlertDialogTitle>
          <AlertDialogDescription className="cuerpo-s text-texto-suave">{textos.detalle}</AlertDialogDescription>
        </AlertDialogHeader>
        {fallo && (
          <p className="nota text-flojo" role="alert">
            {CUENTA.cambiar.fallo}
          </p>
        )}
        <AlertDialogFooter>
          <Boton variante="secundario" disabled={cambiando} onClick={() => alCambiar(false)}>
            {CUENTA.cambiar.cancelar}
          </Boton>
          <Boton disabled={cambiando} onClick={cambiarDeRol}>
            {cambiando && <Cargando />}
            {cambiando ? CUENTA.cambiar.cambiando : CUENTA.cambiar.confirmar}
          </Boton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
