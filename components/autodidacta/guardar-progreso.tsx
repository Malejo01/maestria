'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { Boton } from '@/components/sistema/boton'
import { EntrarPorEmail, GoogleNoAbre, useIngresoEnApp } from '@/components/entrada/ingreso-en-app'
import { linkAlIngreso } from '@/lib/app-de-meta'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { useEntrarConGoogle } from '@/hooks/use-entrar-con-google'
import { guardarRolElegido } from '@/lib/rol-elegido'
import { INGRESO, PORTAL, PORTAL_MATERIA as T } from '@/lib/textos'

const VUELTA_POR_DEFECTO = '/aulas'
/** CX5 · Solo la portada de un instituto: `/i/<slug>`, una ruta del mismo origen (sin esquema, sin `//`, sin `..`). */
const PORTADA_VALIDA = /^\/i\/[a-z0-9-]+$/

/** CX5 · A dónde vuelve de Google: la portada si `volverA` es una ruta válida; si no, `/aulas`. Nunca un redirect abierto. */
export function rutaDeVuelta(volverA?: string): string {
  return typeof volverA === 'string' && PORTADA_VALIDA.test(volverA) ? volverA : VUELTA_POR_DEFECTO
}

/**
 * L19-b (C405) · El hook de Google no se cancela, pero su `antes` corre justo antes de `signIn` y dentro de su `try`: si lo que se
 * tocó ya se cerró o se desmontó, `exigir` lanza y no se va a Google. `cancelar` es para el cierre que deja el componente montado.
 */
export function useSoloSiSigue(vigente = true) {
  const sigue = useRef(false)
  useEffect(() => {
    sigue.current = vigente
    return () => {
      sigue.current = false
    }
  }, [vigente])
  const exigir = useCallback(() => {
    if (!sigue.current) throw new Error('entrada con Google cancelada')
  }, [])
  const cancelar = useCallback(() => {
    sigue.current = false
  }, [])
  return { exigir, cancelar }
}

/**
 * BV5 · «Guardá tu progreso con Google»: se muestra al invitado del portal después de su primera práctica terminada. Se puede cerrar
 * (solo en esta visita). Entra con Google como el aviso de invitado del caparazón: el traspaso (`/api/student/guest/claim`) sale
 * cuando llega a `/aulas`, y las materias del invitado pasan a la cuenta.
 */
export function GuardarProgreso({ volverA }: { volverA?: string } = {}) {
  const [cerrado, setCerrado] = useState(false)
  const ingresoEnApp = useIngresoEnApp()
  const { exigir, cancelar } = useSoloSiSigue()
  const google = useEntrarConGoogle(rutaDeVuelta(volverA), () => {
    exigir()
    guardarRolElegido('alumno')
  })
  if (cerrado) return null
  return (
    <section aria-label={T.guardarRegion} className="relative space-y-2 rounded-lg border border-borde bg-accion-tenue p-4" data-guardar-progreso="">
      <h2 className="titulo-m pr-12 text-texto">{T.guardarTitulo}</h2>
      <p className="cuerpo-s text-texto">{T.guardarDetalle}</p>
      {ingresoEnApp && <GoogleNoAbre conEmail={ingresoEnApp === 'con-email'} />}
      {ingresoEnApp === 'con-email' ? (
        <EntrarPorEmail href={linkAlIngreso(rutaDeVuelta(volverA))} />
      ) : (
        <Boton disabled={google.abriendo} onClick={google.entrar}>
          {google.abriendo ? INGRESO.abriendoGoogle : T.guardarBoton}
        </Boton>
      )}
      {google.sinRed && <p role="alert" className="cuerpo-s text-flojo">{PORTAL.errores.sinRed}</p>}
      <button
        type="button"
        onClick={() => {
          cancelar()
          setCerrado(true)
          // L70-3: el botón apretado desaparece: el foco va al título de la página.
          const h1 = document.querySelector<HTMLElement>('h1')
          h1?.setAttribute('tabindex', '-1')
          h1?.focus()
        }}
        aria-label={T.guardarCerrar}
        className="absolute right-1 top-1 inline-flex size-11 items-center justify-center rounded-md text-texto-suave hover:text-texto"
      >
        <X className="size-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
      </button>
    </section>
  )
}

/**
 * CD6 · En el resultado del invitado: el avance vive solo en el navegador. Mismo traspaso que `GuardarProgreso` (BV5):
 * entra con Google y el claim pasa las materias del invitado a la cuenta al llegar a `/aulas`.
 */
export function AvisoDeAvanceEnElNavegador({ volverA }: { volverA?: string } = {}) {
  const sinMovimiento = useReducedMotion()
  const ingresoEnApp = useIngresoEnApp()
  const { exigir } = useSoloSiSigue()
  const google = useEntrarConGoogle(rutaDeVuelta(volverA), () => {
    exigir()
    guardarRolElegido('alumno')
  })
  return (
    <motion.section initial={sinMovimiento ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: sinMovimiento ? 0 : 0.2 }} aria-label={T.guardarRegion} className="flex flex-col gap-3 rounded-lg border border-borde bg-accion-tenue p-4 sm:flex-row sm:items-center sm:justify-between" data-avance-en-el-navegador="">
      <p className="cuerpo-s text-texto">{T.avanceSoloEnElNavegador}</p>
      <div className="flex shrink-0 flex-col gap-2">
        {ingresoEnApp && <GoogleNoAbre conEmail={ingresoEnApp === 'con-email'} className="max-w-56" />}
        {ingresoEnApp === 'con-email' ? (
          <EntrarPorEmail variante="secundario" href={linkAlIngreso(rutaDeVuelta(volverA))} />
        ) : (
          <Boton variante="secundario" disabled={google.abriendo} onClick={google.entrar}>
            {google.abriendo ? INGRESO.abriendoGoogle : T.guardarBoton}
          </Boton>
        )}
        {google.sinRed && <p role="alert" className="cuerpo-s max-w-56 text-flojo [overflow-wrap:anywhere]">{PORTAL.errores.sinRed}</p>}
      </div>
    </motion.section>
  )
}
