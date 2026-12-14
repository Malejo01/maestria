'use client'

import { useEffect, useState } from 'react'
import { Aviso } from '@/components/sistema/aviso'
import { Boton } from '@/components/sistema/boton'
import { destinoParaVolverAEntrar, EVENTO_SESION_VENCIDA, instalarAvisoDeSesionVencida } from '@/lib/sesion-vencida'
import { SESION_VENCIDA as T } from '@/lib/textos'

/**
 * BJ5: la franja «Tu sesión venció». Se monta una vez en el marco de la app y
 * aparece cuando `pedirJson` ve un 401 `sesion_vencida`. «Volver a entrar» lleva
 * al ingreso con la ruta actual de vuelta; el invitado, a donde entra con su nombre.
 */
export function AvisoSesionVencida({ esInvitado }: { esInvitado: boolean }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    // BK6: los `fetch` que no pasan por pedirJson también disparan el aviso.
    instalarAvisoDeSesionVencida()
    const abrir = () => setVisible(true)
    window.addEventListener(EVENTO_SESION_VENCIDA, abrir)
    return () => window.removeEventListener(EVENTO_SESION_VENCIDA, abrir)
  }, [])

  // La ruta actual se lee al hacer clic: la persona pudo navegar desde que apareció el aviso.
  const volver = () => {
    window.location.assign(destinoParaVolverAEntrar(esInvitado, window.location.pathname + window.location.search))
  }

  return (
    <Aviso visible={visible} urgente etiqueta={T.etiqueta} accion={<Boton onClick={volver}>{esInvitado ? T.accionInvitado : T.accion}</Boton>}>
      <span className="cuerpo-s block font-bold text-texto">{esInvitado ? T.tituloInvitado : T.titulo}</span>
      <span className="nota block text-texto-suave">{esInvitado ? T.detalleInvitado : T.detalle}</span>
    </Aviso>
  )
}
