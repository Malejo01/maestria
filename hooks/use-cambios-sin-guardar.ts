'use client'

import { useEffect, useId } from 'react'
import { registroDeCambios, type Motivo } from '@/lib/cambios-sin-guardar'

/**
 * LS446 · Un formulario con cambios sin guardar lo avisa: `useCambiosSinGuardar(sucio)`.
 *
 * Mientras `sucio` sea verdadero:
 *  - cerrar la pestaña o recargar muestra el aviso del navegador (`beforeunload` con `preventDefault`);
 *  - el formulario figura en el registro, y `AvisoDeCambiosSinGuardar` (montado una vez en el caparazón) frena el clic en un link de la
 *    app y pregunta antes de salir.
 * Al guardar (`sucio` pasa a falso) o al desmontarse el formulario, todo se apaga solo. Varios formularios a la vez no se pisan: cada
 * uno se registra con su propio id.
 */
export function useCambiosSinGuardar(sucio: boolean, motivo: Motivo = 'cambios'): void {
  const id = useId()

  useEffect(() => {
    registroDeCambios.marcar(id, sucio, motivo)
    return () => registroDeCambios.marcar(id, false)
  }, [id, sucio, motivo])

  useEffect(() => {
    if (!sucio) return
    const alIrse = (evento: BeforeUnloadEvent) => {
      evento.preventDefault()
      // Los navegadores muestran su propio texto; lo que dispara el aviso es el preventDefault (y el returnValue en los viejos).
      evento.returnValue = ''
    }
    window.addEventListener('beforeunload', alIrse)
    return () => window.removeEventListener('beforeunload', alIrse)
  }, [sucio])
}
