'use client'

import { useState } from 'react'
import { signIn } from 'next-auth/react'
import { X } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { guardarRolElegido } from '@/lib/rol-elegido'
import { PORTAL_MATERIA as T } from '@/lib/textos'

/**
 * BV5 · «Guardá tu progreso con Google»: se muestra al invitado del portal después de su primera práctica terminada. Se puede cerrar
 * (solo en esta visita). Entra con Google como el aviso de invitado del caparazón: el traspaso (`/api/student/guest/claim`) sale
 * cuando llega a `/aulas`, y las materias del invitado pasan a la cuenta.
 */
export function GuardarProgreso() {
  const [cerrado, setCerrado] = useState(false)
  if (cerrado) return null
  return (
    <section aria-label={T.guardarRegion} className="relative space-y-2 rounded-lg border border-borde bg-accion-tenue p-4" data-guardar-progreso="">
      <h2 className="titulo-m pr-12 text-texto">{T.guardarTitulo}</h2>
      <p className="cuerpo-s text-texto">{T.guardarDetalle}</p>
      <Boton
        onClick={() => {
          guardarRolElegido('alumno')
          void signIn('google', { callbackUrl: '/aulas' })
        }}
      >
        {T.guardarBoton}
      </Boton>
      <button
        type="button"
        onClick={() => setCerrado(true)}
        aria-label={T.guardarCerrar}
        className="absolute right-1 top-1 inline-flex size-11 items-center justify-center rounded-md text-texto-suave hover:text-texto"
      >
        <X className="size-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
      </button>
    </section>
  )
}
