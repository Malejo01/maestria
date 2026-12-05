'use client'

import { Suspense, useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { usePathname, useSearchParams } from 'next/navigation'
import { motion, useReducedMotion } from 'framer-motion'
import { Boton } from '@/components/sistema/boton'
import {
  almacenDeSesion,
  avanzarRecorrido,
  cerrarRecorrido,
  elegirObjetivo,
  EVENTO_RECORRIDO,
  leerRecorrido,
  pasoParaMostrar,
  SEGUNDOS_DE_ESPERA,
  selectorDelObjetivo,
  type EstadoDelRecorrido,
  type PasoDelRecorrido,
} from '@/lib/recorrido'
import { RECORRIDO as T } from '@/lib/textos'

/**
 * AM7 · El recorrido guiado: ilumina el botón exacto y dice qué hacer.
 *
 * Se monta una sola vez, en el caparazón de la sesión. Quien quiere guiar a
 * alguien llama a `iniciarRecorrido(pasos)` (lib/recorrido.ts) y lo lleva a la
 * primera ruta con `router.push`; este componente lee el estado de
 * sessionStorage, así que sigue ahí aunque la pantalla cambie.
 *
 * En la pantalla del paso busca el elemento con `data-recorrido="<objetivo>"`
 * (nunca por clase ni por posición), lo marca con un contorno y abre un globo
 * con el texto. El foco va al globo; «Entendido» pasa al paso siguiente (o
 * termina) y Escape lo cierra. Si el elemento no aparece en unos segundos, lo
 * dice y ofrece seguir. Con `prefers-reduced-motion`, sin movimiento.
 *
 * Lo usan «Tus primeros pasos» (AM7), la demo guiada (AN2) y «¿Cómo hago…?» (AN5).
 */
export function Recorrido({ segundosDeEspera = SEGUNDOS_DE_ESPERA }: { segundosDeEspera?: number }) {
  // useSearchParams pide un límite de Suspense para no frenar el resto de la página.
  return (
    <Suspense fallback={null}>
      <Guia segundosDeEspera={segundosDeEspera} />
    </Suspense>
  )
}

function Guia({ segundosDeEspera }: { segundosDeEspera: number }) {
  const camino = usePathname()
  const parametros = useSearchParams()
  const [estado, setEstado] = useState<EstadoDelRecorrido | null>(null)
  const [montado, setMontado] = useState(false)

  useEffect(() => {
    const leer = () => setEstado(leerRecorrido(almacenDeSesion()))
    leer()
    setMontado(true)
    window.addEventListener(EVENTO_RECORRIDO, leer)
    return () => window.removeEventListener(EVENTO_RECORRIDO, leer)
  }, [])

  const paso = pasoParaMostrar(estado, camino, parametros)
  if (!montado || !estado || !paso) return null
  return createPortal(
    <Globo
      key={`${estado.indice}:${paso.objetivo}`}
      paso={paso}
      numero={estado.indice + 1}
      total={estado.pasos.length}
      segundosDeEspera={segundosDeEspera}
    />,
    document.body,
  )
}

interface Caja {
  top: number
  left: number
  width: number
  height: number
}

const MARGEN = 12
const ANCHO_DEL_GLOBO = 320

function seVe(elemento: HTMLElement) {
  const r = elemento.getBoundingClientRect()
  return r.width > 0 && r.height > 0
}

function Globo({
  paso,
  numero,
  total,
  segundosDeEspera,
}: {
  paso: PasoDelRecorrido
  numero: number
  total: number
  segundosDeEspera: number
}) {
  const sinMovimiento = useReducedMotion()
  const idDelTexto = useId()
  const globo = useRef<HTMLDivElement>(null)
  const [elemento, setElemento] = useState<HTMLElement | null>(null)
  const [caja, setCaja] = useState<Caja | null>(null)
  const [esperaTerminada, setEsperaTerminada] = useState(false)

  // Busca el objetivo por data-recorrido y sigue su posición (scroll, giro, cambios de la pantalla).
  useEffect(() => {
    const selector = selectorDelObjetivo(paso.objetivo)
    const revisar = () => {
      const candidatos = Array.from(document.querySelectorAll<HTMLElement>(selector))
      const i = elegirObjetivo(candidatos.map((c) => ({ visible: seVe(c) })))
      const hallado = i >= 0 ? candidatos[i] : null
      setElemento((anterior) => (anterior === hallado ? anterior : hallado))
      if (!hallado) {
        setCaja(null)
        return
      }
      const r = hallado.getBoundingClientRect()
      setCaja((anterior) =>
        anterior && anterior.top === r.top && anterior.left === r.left && anterior.width === r.width && anterior.height === r.height
          ? anterior
          : { top: r.top, left: r.left, width: r.width, height: r.height },
      )
    }
    revisar()
    const vuelta = setInterval(revisar, 250)
    const espera = setTimeout(() => setEsperaTerminada(true), segundosDeEspera * 1000)
    window.addEventListener('scroll', revisar, true)
    window.addEventListener('resize', revisar)
    return () => {
      clearInterval(vuelta)
      clearTimeout(espera)
      window.removeEventListener('scroll', revisar, true)
      window.removeEventListener('resize', revisar)
    }
  }, [paso.objetivo, segundosDeEspera])

  // Al aparecer el objetivo se lo trae a la vista (una sola vez por elemento).
  useEffect(() => {
    elemento?.scrollIntoView?.({ block: 'center', behavior: sinMovimiento ? 'auto' : 'smooth' })
  }, [elemento, sinMovimiento])

  const hallado = Boolean(elemento && caja)
  const faltante = !hallado && esperaTerminada

  // El foco va al globo en cuanto aparece (y de nuevo si pasa de «buscando» a «no está»).
  useEffect(() => {
    if (hallado || faltante) globo.current?.focus({ preventScroll: true })
  }, [hallado, faltante])

  if (!hallado && !faltante) return null

  function entendido() {
    const objetivo = elemento
    avanzarRecorrido()
    // El foco vuelve al botón señalado, para que el siguiente toque sea ahí.
    objetivo?.focus?.({ preventScroll: true })
  }

  function cerrar() {
    cerrarRecorrido()
  }

  const entrada = sinMovimiento ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' as const }
  const animacion = sinMovimiento
    ? { initial: false as const }
    : { initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, transition: entrada }

  let posicion: CSSProperties
  if (caja && typeof window !== 'undefined') {
    const ancho = Math.min(ANCHO_DEL_GLOBO, window.innerWidth - MARGEN * 2)
    const arriba = caja.top + caja.height / 2 > window.innerHeight / 2
    posicion = {
      width: ancho,
      left: Math.max(MARGEN, Math.min(caja.left, window.innerWidth - ancho - MARGEN)),
      ...(arriba ? { bottom: window.innerHeight - caja.top + MARGEN } : { top: caja.top + caja.height + MARGEN }),
    }
  } else {
    // Sin objetivo: arriba y al centro, lejos del círculo de «¿Algo no anduvo?» y de la barra de abajo.
    posicion = { top: 80, left: MARGEN, right: MARGEN, marginInline: 'auto', maxWidth: ANCHO_DEL_GLOBO }
  }

  return (
    <>
      {caja && (
        <div
          aria-hidden="true"
          data-recorrido-marca=""
          className="pointer-events-none fixed z-[47] rounded-md border-2 border-accion"
          style={{ top: caja.top - 4, left: caja.left - 4, width: caja.width + 8, height: caja.height + 8 }}
        />
      )}
      <motion.div
        ref={globo}
        role="dialog"
        aria-label={T.etiquetaDelGlobo}
        aria-describedby={idDelTexto}
        tabIndex={-1}
        data-recorrido-globo={faltante ? 'faltante' : 'hallado'}
        onKeyDown={(evento) => {
          if (evento.key === 'Escape') {
            evento.stopPropagation()
            cerrar()
          }
        }}
        // z-[48]: encima del círculo de «¿Algo no anduvo?» (z-45) y debajo de las capas de Radix (z-50).
        className="fixed z-[48] space-y-3 rounded-lg border border-borde-fuerte bg-superficie-tarjeta p-4 outline-none"
        style={posicion}
        {...animacion}
      >
        {total > 1 && <p className="etiqueta uppercase text-texto-suave">{T.paso(numero, total)}</p>}
        <div id={idDelTexto} className="space-y-1">
          {faltante ? (
            <>
              <p className="cuerpo font-semibold text-texto">{T.noEncontrado.titulo}</p>
              <p className="cuerpo-s text-texto-suave">{T.noEncontrado.detalle}</p>
            </>
          ) : (
            <p className="cuerpo text-texto">{paso.texto}</p>
          )}
        </div>
        <div className="flex justify-end">
          <Boton onClick={faltante ? () => avanzarRecorrido() : entendido}>
            {faltante ? T.noEncontrado.seguir : T.entendido}
          </Boton>
        </div>
      </motion.div>
    </>
  )
}
