'use client'

import { Boton } from '@/components/sistema/boton'
import { avisarConsentimientoAlServidor, borrarConsentimientoDelNavegador } from '@/lib/consentimiento-cookies'
import { COOKIES as T } from '@/lib/textos'

/**
 * AW3b · «Cambiar mi elección de cookies»: borra la cookie de consentimiento y
 * recarga, así el aviso vuelve a aparecer (y se puede rechazar tras aceptar).
 * Solo se muestra en la sección de Meta de /privacidad, que ya depende del píxel.
 */
export function CambiarCookies() {
  return (
    <Boton
      variante="secundario"
      onClick={() => {
        borrarConsentimientoDelNavegador()
        void avisarConsentimientoAlServidor(false)
        window.location.reload()
      }}
    >
      {T.cambiar}
    </Boton>
  )
}
