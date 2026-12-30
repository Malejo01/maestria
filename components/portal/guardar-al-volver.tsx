'use client'

import { useId, useState, useSyncExternalStore } from 'react'
import { rutaDeVuelta, useSoloSiSigue } from '@/components/autodidacta/guardar-progreso'
import { Boton } from '@/components/sistema/boton'
import { EntrarPorEmail, GoogleNoAbre } from '@/components/entrada/ingreso-en-app'
import { linkAlIngreso, type IngresoEnApp } from '@/lib/app-de-meta'
import { useEntrarConGoogle } from '@/hooks/use-entrar-con-google'
import { guardarRolElegido } from '@/lib/rol-elegido'
import { INGRESO, PORTAL, PORTAL_VUELTA as T } from '@/lib/textos'

const clave = (slug: string) => `portal-guardar-cerrado:${slug}`
const sinSuscripcion = () => () => {}

function estaCerrado(slug: string): boolean {
  try {
    return sessionStorage.getItem(clave(slug)) === '1'
  } catch {
    return false
  }
}

/** Para la persona siguiente en la misma compu («¿No sos vos?»): el «Ahora no» era de la anterior. */
export function olvidarElCierre(slug: string): void {
  try {
    sessionStorage.removeItem(clave(slug))
  } catch {
    // Sin almacenamiento no había nada guardado.
  }
}

/**
 * C337 · La invitada que vuelve con algo empezado: su avance vive solo en este navegador. Entra con Google y vuelve a la portada,
 * donde `TraspasoDelPortal` pasa lo practicado a la cuenta. «Ahora no» vale por la visita (`sessionStorage`, por instituto).
 */
export function GuardarAlVolver({ slug, ingresoEnApp = null }: { slug: string; ingresoEnApp?: IngresoEnApp }) {
  const idTitulo = useId()
  const cerradoAntes = useSyncExternalStore(sinSuscripcion, () => estaCerrado(slug), () => false)
  const [cerrado, setCerrado] = useState(false)
  const { exigir, cancelar } = useSoloSiSigue()
  const google = useEntrarConGoogle(rutaDeVuelta(`/i/${slug}`), () => {
    exigir()
    guardarRolElegido('alumno')
  })
  if (cerrado || cerradoAntes) return null

  function cerrar() {
    cancelar()
    setCerrado(true)
    try {
      sessionStorage.setItem(clave(slug), '1')
    } catch {
      // Sin almacenamiento, queda cerrado mientras la portada siga montada.
    }
    // El botón apretado desaparece: el foco va al nombre del instituto.
    const h1 = document.querySelector<HTMLElement>('h1')
    h1?.setAttribute('tabindex', '-1')
    h1?.focus()
  }

  return (
    <section aria-labelledby={idTitulo} className="flex flex-col gap-2 rounded-lg border border-borde bg-accion-tenue p-4">
      <h2 id={idTitulo} className="titulo-m text-texto">
        {T.titulo}
      </h2>
      <p className="cuerpo-s text-texto">{T.detalle}</p>
      {ingresoEnApp && <GoogleNoAbre conEmail={ingresoEnApp === 'con-email'} />}
      <div className="flex flex-wrap gap-2">
        {ingresoEnApp === 'con-email' ? (
          <EntrarPorEmail variante="secundario" href={linkAlIngreso(rutaDeVuelta(`/i/${slug}`))} />
        ) : (
          <Boton variante="secundario" disabled={google.abriendo} onClick={google.entrar}>
            {google.abriendo ? INGRESO.abriendoGoogle : T.boton}
          </Boton>
        )}
        <Boton variante="terciario" onClick={cerrar}>
          {T.cerrar}
        </Boton>
      </div>
      {google.sinRed && <p role="alert" className="cuerpo-s text-flojo">{PORTAL.errores.sinRed}</p>}
    </section>
  )
}
