'use client'

import { useEffect, useState } from 'react'
import { Aviso } from '@/components/sistema/aviso'
import { Boton } from '@/components/sistema/boton'
import { destinoParaVolverAEntrar, EVENTO_SESION_VENCIDA, instalarAvisoDeSesionVencida, recordarQueHayAlguien } from '@/lib/sesion-vencida'
import { SESION_VENCIDA as T } from '@/lib/textos'

/**
 * BJ5: la franja «Tu sesión venció». Se monta una vez en el marco de la app y
 * aparece cuando `pedirJson` ve un 401 `sesion_vencida`. «Volver a entrar» lleva
 * al ingreso con la ruta actual de vuelta. El invitado no tiene botón: con su nombre entraría como otra persona (EQD4.4).
 */
export function AvisoSesionVencida({ esInvitado, esAlumno = false }: { esInvitado: boolean; esAlumno?: boolean }) {
  const [visible, setVisible] = useState(false)
  // EQD4.4 · La invitada del portal se reconoce por dónde está («Me preparo solo»). Sin ningún grupo no se sabe quién es.
  const [delPortal, setDelPortal] = useState(false)
  const [sinGrupo, setSinGrupo] = useState(false)

  useEffect(() => {
    // BK6: los `fetch` que no pasan por pedirJson también disparan el aviso.
    instalarAvisoDeSesionVencida()
    if (esInvitado || esAlumno) recordarQueHayAlguien()
    const abrir = () => {
      setDelPortal(/^\/autodidacta(\/|$)/.test(window.location.pathname))
      setSinGrupo(document.documentElement.dataset.invitadoSinGrupo !== undefined)
      setVisible(true)
    }
    window.addEventListener(EVENTO_SESION_VENCIDA, abrir)
    return () => window.removeEventListener(EVENTO_SESION_VENCIDA, abrir)
  }, [esInvitado, esAlumno])

  // La ruta actual se lee al hacer clic: la persona pudo navegar desde que apareció el aviso.
  const volver = () => {
    window.location.assign(destinoParaVolverAEntrar(window.location.pathname + window.location.search))
  }

  return (
    <>
    <Aviso visible={visible} urgente etiqueta={T.etiqueta} accion={
        esInvitado ? (
          <Boton
            variante="secundario"
            onClick={() => {
              document.getElementById('contenido')?.focus({ preventScroll: true })
              setVisible(false)
            }}
          >
            {T.cerrar}
          </Boton>
        ) : (
          <Boton onClick={volver}>{T.accion}</Boton>
        )
      }
    >
      <span className="cuerpo-s block font-bold text-texto">{esInvitado ? T.tituloInvitado : T.titulo}</span>
      <span className="nota block text-texto-suave">{esInvitado ? (delPortal ? T.detalleInvitadoDelPortal : sinGrupo ? T.detalleInvitadoSinGrupo : T.detalleInvitado) : esAlumno ? T.detalleAlumno : T.detalle}</span>
    </Aviso>
    {/* EQD6.2 · Aire hasta el título de la página. Afuera de la franja: envolverla le quitaría lo pegado. */}
    {visible && <div aria-hidden="true" data-separa-aviso="" className="h-4" />}
    </>
  )
}
