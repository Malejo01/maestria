'use client'

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Boton } from '@/components/sistema/boton'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { useViewerId } from '@/hooks/use-viewer-id'
import { useFondoInerte } from '@/hooks/use-fondo-inerte'
import { useFocoDentro } from '@/hooks/use-foco-dentro'
import { almacenDelNavegador, cargarBorrador, evaluarBorrador, moverBorradorViejoDeMateria } from '@/lib/borrador-cuestionario'
import {
  descartarBorradorDelTP,
  estadoDelBorradorDelTP,
  fechaHastaLaQueSeGuardaElTP,
  limpiarSalidaDelTP,
  resumenDelTP,
  salioDelTP,
  type BorradorDelTP,
} from '@/lib/borrador-del-trabajo-practico'
import { TRABAJO_PRACTICO } from '@/lib/textos'

/**
 * CM1 · Al entrar a la materia de «Me preparo solo», si quedó un trabajo práctico empezado en este dispositivo (y su firma sigue
 * vigente), se ofrece seguirlo. Seguir no llama a la IA ni cuenta otra práctica. Es la misma capa que la de CL1 y no empuja nada:
 * es fija. Si también hay un cuestionario empezado de la materia, se ofrece primero ese; el trabajo queda guardado para la próxima.
 *
 * CQ7a · Si la alumna acaba de volver con «Volver a la materia» (marca en `sessionStorage`), no se le tapa la pantalla: se muestra una
 * tarjeta en la materia. La capa queda para cuando entra desde cero. Capa y tarjeta dicen hasta qué fecha se guarda. Si el borrador
 * venció (más de 7 días), se avisa una vez, en una región viva que ya existía.
 */
const sinSuscripcion = () => () => {}

export function BorradorDelTrabajoPractico({
  materiaId,
  materiaNombre,
  alSeguir,
}: {
  materiaId: number
  materiaNombre?: string
  alSeguir: (borrador: BorradorDelTP) => void
}) {
  // Nada del navegador (almacenamiento, quién mira) se lee hasta estar montado: el primer render del cliente es el del servidor (sin tarjeta, sin capa, sin aviso).
  const montado = useSyncExternalStore(sinSuscripcion, () => true, () => false)
  const viewerIdCrudo = useViewerId()
  const viewerId = montado ? viewerIdCrudo : null
  const [cerrado, setCerrado] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const T = TRABAJO_PRACTICO.empezado

  // Se decide una vez, al saber quién mira: lo que pase después en la página no la abre ni la cierra sola.
  const { borrador, vencido, salio } = useMemo(() => {
    if (!viewerId) return { borrador: null, vencido: false, salio: false }
    const almacen = almacenDelNavegador()
    // Un cuestionario empezado de esta materia va primero (CL1): el trabajo espera a la próxima vez. Misma lectura que `BorradorDePractica`.
    moverBorradorViejoDeMateria(almacen, viewerId, `materia-${materiaId}`)
    const cuestionario = cargarBorrador(almacen, viewerId, `materia-${materiaId}`)
    const salio = salioDelTP(window.sessionStorage, viewerId, materiaId)
    const { borrador, vencido } = estadoDelBorradorDelTP(almacen, viewerId, materiaId)
    if (cuestionario && evaluarBorrador(cuestionario, { ahora: new Date() }).valido) return { borrador: null, vencido, salio }
    return { borrador, vencido, salio }
  }, [viewerId, materiaId])

  // La marca vale para esta entrada a la materia y se consume; el borrador vencido se borra recién ahora (la lectura de arriba no escribe).
  useEffect(() => {
    if (!viewerId) return
    limpiarSalidaDelTP(window.sessionStorage, viewerId, materiaId)
    if (vencido) descartarBorradorDelTP(almacenDelNavegador(), viewerId, materiaId)
  }, [viewerId, materiaId, vencido])

  const conTarjeta = salio
  const visible = Boolean(borrador && viewerId && !cerrado && !conTarjeta)

  // Modal de verdad: el foco entra, el fondo queda inerte y, al cerrarse, el foco vuelve a la página.
  const capa = useRef<HTMLDivElement>(null)
  const previo = useRef<HTMLElement | null>(null)
  const seguido = useRef(false)
  const idDelDetalle = useId()
  const idDeLaTarjeta = useId()
  useFondoInerte(capa, visible)
  useFocoDentro(capa, visible)
  useEffect(() => {
    if (!visible) return
    seguido.current = false
    previo.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
    capa.current?.focus({ preventScroll: true })
    return () => {
      // CV2: al seguir, el trabajo práctico lleva el foco a su campo; acá no se lo mueve a la página.
      if (seguido.current) return
      const destino = previo.current?.isConnected ? previo.current : document.querySelector<HTMLElement>('h1')
      if (!destino) return
      if (!destino.hasAttribute('tabindex') && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(destino.tagName)) destino.setAttribute('tabindex', '-1')
      destino.focus({ preventScroll: true })
    }
  }, [visible])

  const mostrar = borrador && viewerId && !cerrado ? borrador : null
  const { conRespuesta, total } = mostrar ? resumenDelTP(mostrar) : { conRespuesta: 0, total: 0 }

  const seguir = (b: BorradorDelTP) => {
    seguido.current = true
    setCerrado(true)
    alSeguir(b)
  }
  const botonEmpezarDeNuevo = useRef<HTMLButtonElement>(null)
  const dialogoDeConfirmacion = mostrar && viewerId && (
    <ConfirmarAccion
      abierto={confirmando}
      titulo={T.confirmar.titulo(materiaNombre)}
      detalle={T.confirmar.detalle}
      textoConfirmar={T.confirmar.si}
      textoCancelar={T.confirmar.no}
      alConfirmar={() => {
        setConfirmando(false)
        descartarBorradorDelTP(almacenDelNavegador(), viewerId, materiaId)
        setCerrado(true)
      }}
      alCancelar={() => setConfirmando(false)}
      alCerrarFoco={(e) => {
        // CU5 (P1-2): sin esto, al cerrar el foco caía en <body>; vuelve al botón que abrió la confirmación.
        e.preventDefault()
        botonEmpezarDeNuevo.current?.focus()
      }}
    />
  )

  return (
    <>
      {/* CQ7a (P2-1): siempre montada y vacía hasta que se sabe quién mira: el aviso entra a una región que ya existía. `empty:sr-only` no ocupa lugar. */}
      <div role="status" className="empty:sr-only" data-aviso-tp-vencido>
        {vencido && <p className="cuerpo-s text-texto">{T.vencido}</p>}
      </div>
      {mostrar && conTarjeta && (
        <section aria-labelledby={idDeLaTarjeta} className="space-y-2 rounded-lg border border-borde bg-superficie-suave p-4" data-testid="tarjeta-trabajo-practico">
          <h2 id={idDeLaTarjeta} className="titulo-m text-texto">{T.tarjetaTitulo}</h2>
          <p className="cuerpo font-semibold text-texto">{T.progreso(conRespuesta, total)}</p>
          <p className="cuerpo-s text-texto">{T.guardadoHasta(fechaHastaLaQueSeGuardaElTP(mostrar.emitidoEn))}</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Boton onClick={() => seguir(mostrar)} className="min-h-12 h-auto whitespace-normal">
              {T.seguir}
            </Boton>
            <Boton ref={botonEmpezarDeNuevo} variante="secundario" onClick={() => setConfirmando(true)} className="min-h-12 h-auto whitespace-normal">
              {T.empezarDeNuevo}
            </Boton>
          </div>
          {dialogoDeConfirmacion}
        </section>
      )}
      {/* CM6b · En `document.body` para tapar toda la pantalla (sólo se dibuja con `viewerId`, o sea, en el cliente). */}
      {mostrar && !conTarjeta &&
        createPortal(
          <div ref={capa} role="dialog" aria-modal="true" aria-label={T.titulo} aria-describedby={idDelDetalle} tabIndex={-1} className="fixed inset-0 z-40 overflow-y-auto bg-superficie-base outline-none" data-testid="retomar-trabajo-practico">
            <div className="mx-auto flex min-h-[60vh] max-w-md flex-col justify-center gap-4 px-4">
              <h1 className="titulo-l text-texto">{T.titulo}</h1>
              {materiaNombre && <p className="cuerpo font-semibold text-texto">{materiaNombre}</p>}
              <p className="titulo-m text-texto">{T.progreso(conRespuesta, total)}</p>
              <p id={idDelDetalle} className="cuerpo text-texto-suave">
                {T.detalle} {T.guardadoHasta(fechaHastaLaQueSeGuardaElTP(mostrar.emitidoEn))}
              </p>
              <div className="flex flex-col gap-2">
                <Boton onClick={() => seguir(mostrar)} className="min-h-14 h-auto whitespace-normal text-base">
                  {T.seguir}
                </Boton>
                <Boton ref={botonEmpezarDeNuevo} variante="secundario" onClick={() => setConfirmando(true)} className="min-h-12 h-auto whitespace-normal">
                  {T.empezarDeNuevo}
                </Boton>
              </div>
            </div>
            {dialogoDeConfirmacion}
          </div>,
          document.body,
        )}
    </>
  )
}
