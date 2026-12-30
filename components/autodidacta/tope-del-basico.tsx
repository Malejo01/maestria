'use client'

import { useId, type ReactNode } from 'react'
import { Boton } from '@/components/sistema/boton'
import { EntrarPorEmail, GoogleNoAbre, useIngresoEnApp } from '@/components/entrada/ingreso-en-app'
import { linkAlIngreso } from '@/lib/app-de-meta'
import { useEntrarConGoogle } from '@/hooks/use-entrar-con-google'
import { guardarRolElegido } from '@/lib/rol-elegido'
import { AUTODIDACTA as T, INGRESO, PASES_DEL_INSTITUTO, PORTAL } from '@/lib/textos'
import { rutaDeVuelta } from '@/components/autodidacta/guardar-progreso'
import { cn } from '@/lib/utils'

/**
 * COM5 · Lo que ve quien llegó al tope mensual del básico gratis (apagado por defecto): el texto con el día en que se renueva y cómo seguir
 * ahora. `cajaDePases` es el punto de enganche para la caja de los pases (COM4d la reemplaza por la del instituto); sin ella, nada. El
 * invitado no puede comprar un pase: ve que se saca con la cuenta y el botón de entrar con Google (el traspaso es el de siempre).
 * `texto` va solo cuando la pantalla lo dice acá; si ya salió junto al botón apretado (el 402), no se repite.
 * C486 · En el portal (`invitado`) el motivo va siempre acá y la caja puede recibir el foco.
 */
export function TopeDelBasico({ texto, invitado, volverA, cajaDePases }: { texto?: string; invitado: boolean; volverA?: string; cajaDePases?: ReactNode }) {
  const google = useEntrarConGoogle(rutaDeVuelta(volverA), () => guardarRolElegido('alumno'))
  const idTexto = useId()
  const ingresoEnApp = useIngresoEnApp()
  return (
    <section
      aria-label={T.topeDelBasico.regionDelTope}
      aria-describedby={invitado && texto ? idTexto : undefined}
      tabIndex={invitado ? -1 : undefined}
      className={cn('space-y-3 rounded-lg border border-borde bg-superficie-suave p-4', invitado && 'scroll-mt-24 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco')}
      data-tope-del-basico=""
    >
      {texto && <p id={idTexto} className="cuerpo-s text-texto">{texto}</p>}
      {!invitado && cajaDePases}
      {invitado && (
        <>
          <p className="cuerpo-s text-texto">{PASES_DEL_INSTITUTO.caja.invitado}</p>
          {ingresoEnApp && <GoogleNoAbre conEmail={ingresoEnApp === 'con-email'} />}
          {ingresoEnApp === 'con-email' ? (
            <EntrarPorEmail href={linkAlIngreso(rutaDeVuelta(volverA))} />
          ) : (
            <Boton disabled={google.abriendo} onClick={google.entrar}>
              {google.abriendo ? INGRESO.abriendoGoogle : T.topeDelBasico.entrar}
            </Boton>
          )}
          {google.sinRed && <p role="alert" className="cuerpo-s text-flojo">{PORTAL.errores.sinRed}</p>}
        </>
      )}
    </section>
  )
}
