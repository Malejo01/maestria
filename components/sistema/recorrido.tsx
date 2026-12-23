'use client'

import { Suspense, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { motion, useReducedMotion } from 'framer-motion'
import { Boton } from '@/components/sistema/boton'
import { useDevolverElFoco } from '@/hooks/use-devolver-el-foco'
import {
  almacenDeSesion,
  avanzarRecorrido,
  cerrarRecorrido,
  elegirObjetivo,
  EVENTO_RECORRIDO,
  iniciarRecorrido,
  leerRecorrido,
  pasoParaMostrar,
  pasosHechosDelRecorrido,
  posicionDelGlobo,
  debeSeguirEsperando,
  SEGUNDOS_DE_ESPERA,
  selectorDelObjetivo,
  selectorDelVacio,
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
 * con el texto. El foco va al globo; «Siguiente» pasa al paso siguiente (y si está en otra
 * pantalla, lleva hasta ahí; «Listo» en el último termina) y Escape lo cierra. Si el elemento no aparece en unos segundos, lo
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
  const [pasosHechos, setPasosHechos] = useState<readonly string[]>([])
  const [montado, setMontado] = useState(false)

  useEffect(() => {
    const leer = () => {
      setEstado(leerRecorrido(almacenDeSesion()))
      setPasosHechos(pasosHechosDelRecorrido())
    }
    leer()
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage solo se lee en el cliente, después de hidratar
    setMontado(true)
    window.addEventListener(EVENTO_RECORRIDO, leer)
    return () => window.removeEventListener(EVENTO_RECORRIDO, leer)
  }, [])

  const paso = pasoParaMostrar(estado, camino, parametros, pasosHechos)
  if (!montado || !estado || !paso) return null
  return createPortal(
    <Globo
      key={`${estado.indice}:${paso.objetivo}`}
      paso={paso}
      siguiente={estado.pasos[estado.indice + 1] ?? null}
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

/** Cada cuánto se vuelve a mirar la pantalla: seguido mientras se busca, despacio una vez hallado. */
const ESPERA_SIN_OBJETIVO = 250
const ESPERA_CON_OBJETIVO = 1000
const MARGEN = 12
/** Lo que ocupa el encabezado de arriba: el globo no sube por debajo de él. */
const ALTO_DE_LA_BARRA = 68
const ANCHO_DEL_GLOBO = 320

function calcularLugar(caja: Caja, altoDelGlobo: number) {
  return posicionDelGlobo(caja, {
    ventana: { ancho: window.innerWidth, alto: window.innerHeight },
    // Antes de medirlo se supone un globo de tres líneas; se corrige antes de pintar.
    globo: { ancho: ANCHO_DEL_GLOBO, alto: altoDelGlobo || 160 },
    margen: MARGEN,
    barra: ALTO_DE_LA_BARRA,
  })
}

/**
 * LS407 · ¿Hay otra capa encima del globo que ya se hace cargo de Escape? Un diálogo, un menú o cualquier capa modal
 * abierta (que no sea el globo mismo): el primer Escape es de ella, no del recorrido.
 */
function hayUnaCapaPorEncima(globo: HTMLElement | null) {
  const capas = document.querySelectorAll(
    '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"][data-state="open"], [aria-modal="true"]',
  )
  return Array.from(capas).some((capa) => capa !== globo && !globo?.contains(capa))
}

function seVe(elemento: HTMLElement) {
  const r = elemento.getBoundingClientRect()
  return r.width > 0 && r.height > 0
}

function Globo({
  paso,
  siguiente,
  numero,
  total,
  segundosDeEspera,
}: {
  paso: PasoDelRecorrido
  /** El paso que sigue (null en el último): si es de otra pantalla, el botón lleva hasta ahí. */
  siguiente: PasoDelRecorrido | null
  numero: number
  total: number
  segundosDeEspera: number
}) {
  const sinMovimiento = useReducedMotion()
  // LS400 · Al cerrarse el globo (Escape, «Listo»), el foco vuelve a donde estaba antes de que el globo se lo llevara.
  useDevolverElFoco(true)
  const router = useRouter()
  const idDelTexto = useId()
  const globo = useRef<HTMLDivElement>(null)
  const [elemento, setElemento] = useState<HTMLElement | null>(null)
  const [caja, setCaja] = useState<Caja | null>(null)
  const [esperaTerminada, setEsperaTerminada] = useState(false)
  const hallado = useRef(false)
  const yaEnfocado = useRef(false)
  const yaDesplazado = useRef<HTMLElement | null>(null)
  // El objetivo cuyo desplazamiento ya se intentó: si después sigue sin lugar, la página no pudo moverse.
  const [desplazado, setDesplazado] = useState<HTMLElement | null>(null)
  // AT4: el alto REAL del globo (con su texto y sus botones), para saber si entra arriba o abajo del objetivo.
  const [altoDelGlobo, setAltoDelGlobo] = useState(0)

  // Busca el objetivo por data-recorrido y sigue su posición (scroll, giro, cambios de la pantalla).
  useEffect(() => {
    const selector = selectorDelObjetivo(paso.objetivo)
    const revisar = () => {
      const candidatos = Array.from(document.querySelectorAll<HTMLElement>(selector))
      const i = elegirObjetivo(candidatos.map((c) => ({ visible: seVe(c) })))
      const encontrado = i >= 0 ? candidatos[i] : null
      hallado.current = encontrado !== null
      setElemento((anterior) => (anterior === encontrado ? anterior : encontrado))
      if (!encontrado) {
        setCaja(null)
        if (document.querySelector(selectorDelVacio(paso.objetivo))) setEsperaTerminada(true)
        return
      }
      const r = encontrado.getBoundingClientRect()
      setCaja((anterior) =>
        anterior && anterior.top === r.top && anterior.left === r.left && anterior.width === r.width && anterior.height === r.height
          ? anterior
          : { top: r.top, left: r.left, width: r.width, height: r.height },
      )
    }
    // Mientras no aparece, mira seguido; una vez hallado, el scroll y el giro ya avisan y esto sólo cubre cambios de la pantalla.
    let vuelta: ReturnType<typeof setTimeout>
    const programar = () => {
      vuelta = setTimeout(() => {
        revisar()
        programar()
      }, hallado.current ? ESPERA_CON_OBJETIVO : ESPERA_SIN_OBJETIVO)
    }
    revisar()
    programar()
    // LS66: la espera de «No vemos ese botón» no corre mientras la pantalla esté cargando (`aria-busy`), con tope de 3 esperas.
    // Ojo: cualquier `aria-busy="true"` de la página (esqueletos, marcadores de LaTeX, un «Cargando…») alarga la espera;
    // el tope de 18 s (TOPE_DE_ESPERAS × la espera normal) evita que uno trabado deje el globo esperando para siempre.
    const esperaMs = segundosDeEspera * 1000
    const inicio = Date.now()
    let espera: ReturnType<typeof setTimeout>
    const vencer = () => {
      const hayCarga = document.querySelector('[aria-busy="true"]') !== null
      if (debeSeguirEsperando(Date.now() - inicio, hayCarga, esperaMs)) espera = setTimeout(vencer, Math.min(1000, esperaMs))
      else setEsperaTerminada(true)
    }
    espera = setTimeout(vencer, esperaMs)
    window.addEventListener('scroll', revisar, true)
    window.addEventListener('resize', revisar)
    return () => {
      clearTimeout(vuelta)
      clearTimeout(espera)
      window.removeEventListener('scroll', revisar, true)
      window.removeEventListener('resize', revisar)
    }
  }, [paso.objetivo, segundosDeEspera])

  // Al aparecer el objetivo se lo trae a la vista (una sola vez por elemento).
  useEffect(() => {
    elemento?.scrollIntoView?.({ block: 'center', behavior: sinMovimiento ? 'auto' : 'smooth' })
  }, [elemento, sinMovimiento])

  const visible = Boolean(elemento && caja)
  const faltante = !visible && esperaTerminada

  // El foco va al globo una sola vez por paso: si el objetivo reaparece, no se le vuelve a quitar a quien está escribiendo.
  useEffect(() => {
    if ((visible || faltante) && !yaEnfocado.current) {
      yaEnfocado.current = true
      globo.current?.focus({ preventScroll: true })
    }
  }, [visible, faltante])

  // Se mide cada vez que se dibuja: si cambia el alto (otro texto, otro ancho), se reubica antes de pintar.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sin dependencias a propósito: mide el globo en cada dibujo
  useLayoutEffect(() => {
    const alto = globo.current?.offsetHeight ?? 0
    if (alto > 0 && Math.abs(alto - altoDelGlobo) > 1) setAltoDelGlobo(alto)
  })

  // LS8 · En el último paso, tocar el botón señalado ya es hacer lo que el globo pedía: se cierra solo,
  // sin pasar antes por «Listo». (Con un paso siguiente, «Siguiente» sigue siendo el que avanza.)
  const esElUltimo = siguiente === null
  useEffect(() => {
    if (!elemento || !esElUltimo) return
    const alTocar = () => cerrarRecorrido()
    elemento.addEventListener('click', alTocar)
    return () => elemento.removeEventListener('click', alTocar)
  }, [elemento, esElUltimo])

  // Escape cierra aunque el foco ya no esté en el globo. LS407 · Salvo que otra capa lo haya consumido (Radix hace
  // `preventDefault` al cerrar un diálogo) o siga abierta encima: ese Escape es de ella, y el recorrido espera al siguiente.
  useEffect(() => {
    const alTeclear = (evento: KeyboardEvent) => {
      if (evento.key !== 'Escape' || evento.defaultPrevented || hayUnaCapaPorEncima(globo.current)) return
      cerrarRecorrido()
    }
    document.addEventListener('keydown', alTeclear)
    return () => document.removeEventListener('keydown', alTeclear)
  }, [])

  const desplazar = caja && typeof window !== 'undefined' ? calcularLugar(caja, altoDelGlobo).desplazar : 0
  // Si el globo no entra junto al objetivo sin tapar, se mueve la página lo justo (una vez por objetivo).
  useEffect(() => {
    if (!elemento || desplazar === 0 || altoDelGlobo === 0 || yaDesplazado.current === elemento) return
    yaDesplazado.current = elemento
    setDesplazado(elemento)
    window.scrollBy({ top: desplazar, behavior: sinMovimiento ? 'auto' : 'smooth' })
  }, [elemento, desplazar, altoDelGlobo, sinMovimiento])

  if (!visible && !faltante) return null

  function entendido() {
    const objetivo = elemento
    // AT4: un paso que abre algo (p. ej. «Ver quién la hizo») lo abre al seguir, para que el próximo lo encuentre.
    if (paso.tocarAlSeguir && objetivo && objetivo.getAttribute('aria-expanded') !== 'true') objetivo.click()
    avanzarRecorrido()
    // AN2b: si el paso siguiente está en otra pantalla, se va hacia ella; si no, el globo desaparecería.
    if (siguiente && siguiente.ruta !== paso.ruta) router.push(siguiente.ruta)
    // El foco vuelve al botón señalado, para que el siguiente toque sea ahí.
    objetivo?.focus?.({ preventScroll: true })
  }

  const entrada = sinMovimiento ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' as const }
  const animacion = sinMovimiento
    ? { initial: false as const }
    : { initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, transition: entrada }

  function irAlSiguiente() {
    avanzarRecorrido()
    if (siguiente && siguiente.ruta !== paso.ruta) router.push(siguiente.ruta)
  }

  // Sin el botón: el aviso propio del paso (qué falta) o el genérico.
  const aviso = paso.sinObjetivo
  function irAlPasoQueFalta() {
    const destino = aviso?.accion?.paso
    if (!destino) return irAlSiguiente()
    iniciarRecorrido([destino])
    router.push(destino.ruta)
  }

  let posicion: CSSProperties
  const lugar = caja && typeof window !== 'undefined' ? calcularLugar(caja, altoDelGlobo) : null
  if (caja && lugar) {
    // Si ya se movió la página y igual no hay lugar (no pudo bajar o subir más), el globo se apoya abajo y deja a la vista
    // el comienzo del objetivo (su primera franja): tapa lo menos posible en vez de quedarse sobre él.
    const atascado = lugar.lado === 'desplazar' && desplazado === elemento
    const topLibre = atascado && caja ? Math.max(lugar.top, caja.top + Math.min(caja.height, 48) + MARGEN) : lugar.top
    const hasta = typeof window === 'undefined' ? lugar.altoMaximo : window.innerHeight - MARGEN - topLibre
    posicion = {
      width: lugar.ancho,
      left: lugar.left,
      top: topLibre,
      maxHeight: atascado ? Math.max(120, Math.min(lugar.altoMaximo, hasta)) : lugar.altoMaximo,
      overflowY: 'auto',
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
        // z-[48]: encima del círculo de «¿Algo no anduvo?» (z-45) y debajo de las capas de Radix (z-50).
        className="fixed z-[48] space-y-3 rounded-lg border border-borde-fuerte bg-superficie-tarjeta p-4 outline-none"
        style={posicion}
        {...animacion}
      >
        {total > 1 && <p className="etiqueta uppercase text-texto-suave">{T.paso(numero, total)}</p>}
        <div id={idDelTexto} className="space-y-1" role={faltante ? 'status' : undefined} aria-live={faltante ? 'polite' : undefined}>
          {faltante && aviso ? (
            <p className="cuerpo text-texto">{aviso.texto}</p>
          ) : faltante ? (
            <>
              <p className="cuerpo font-semibold text-texto">{T.noEncontrado.titulo}</p>
              <p className="cuerpo-s text-texto-suave">{T.noEncontrado.detalle}</p>
            </>
          ) : (
            <p className="cuerpo text-texto">{paso.texto}</p>
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          {faltante && aviso?.accion ? (
            <>
              <Boton variante="secundario" onClick={irAlSiguiente}>
                {T.entendido}
              </Boton>
              <Boton onClick={irAlPasoQueFalta}>{aviso.accion.texto}</Boton>
            </>
          ) : (
            <Boton onClick={faltante ? irAlSiguiente : entendido}>
              {faltante ? (aviso ? T.entendido : T.noEncontrado.seguir) : siguiente ? T.siguiente : T.listo}
            </Boton>
          )}
        </div>
      </motion.div>
    </>
  )
}
