'use client'

import type { ReactNode } from 'react'
import { signIn } from 'next-auth/react'
import { Boton } from '@/components/sistema/boton'
import { guardarRolElegido } from '@/lib/rol-elegido'
import { AUTODIDACTA as T, PASES_DEL_INSTITUTO } from '@/lib/textos'
import { rutaDeVuelta } from '@/components/autodidacta/guardar-progreso'

/**
 * COM5 · Lo que ve quien llegó al tope mensual del básico gratis (apagado por defecto): el texto con el día en que se renueva y cómo seguir
 * ahora. `cajaDePases` es el punto de enganche para la caja de los pases (COM4d la reemplaza por la del instituto); sin ella, nada. El
 * invitado no puede comprar un pase: ve que se saca con la cuenta y el botón de entrar con Google (el traspaso es el de siempre).
 * `texto` va solo cuando la pantalla lo dice acá; si ya salió junto al botón apretado (el 402), no se repite.
 */
export function TopeDelBasico({ texto, invitado, volverA, cajaDePases }: { texto?: string; invitado: boolean; volverA?: string; cajaDePases?: ReactNode }) {
  return (
    <section aria-label={T.topeDelBasico.regionDelTope} className="space-y-3 rounded-lg border border-borde bg-superficie-suave p-4" data-tope-del-basico="">
      {texto && <p className="cuerpo-s text-texto">{texto}</p>}
      {!invitado && cajaDePases}
      {invitado && (
        <>
          <p className="cuerpo-s text-texto">{PASES_DEL_INSTITUTO.caja.invitado}</p>
          <Boton
            onClick={() => {
              guardarRolElegido('alumno')
              void signIn('google', { callbackUrl: rutaDeVuelta(volverA) })
            }}
          >
            {T.topeDelBasico.entrar}
          </Boton>
        </>
      )}
    </section>
  )
}
