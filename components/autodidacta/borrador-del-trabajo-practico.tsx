'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Boton } from '@/components/sistema/boton'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { useViewerId } from '@/hooks/use-viewer-id'
import { useFondoInerte } from '@/hooks/use-fondo-inerte'
import { almacenDelNavegador, cargarBorrador, evaluarBorrador, moverBorradorViejoDeMateria } from '@/lib/borrador-cuestionario'
import { cargarBorradorDelTP, descartarBorradorDelTP, resumenDelTP, type BorradorDelTP } from '@/lib/borrador-del-trabajo-practico'
import { TRABAJO_PRACTICO } from '@/lib/textos'

/**
 * CM1 · Al entrar a la materia de «Me preparo solo», si quedó un trabajo práctico empezado en este dispositivo (y su firma sigue
 * vigente), se ofrece seguirlo. Seguir no llama a la IA ni cuenta otra práctica. Es la misma capa que la de CL1 y no empuja nada:
 * es fija. Si también hay un cuestionario empezado de la materia, se ofrece primero ese; el trabajo queda guardado para la próxima.
 */
export function BorradorDelTrabajoPractico({
  materiaId,
  materiaNombre,
  alSeguir,
}: {
  materiaId: number
  materiaNombre?: string
  alSeguir: (borrador: BorradorDelTP) => void
}) {
  const viewerId = useViewerId()
  const [cerrado, setCerrado] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const T = TRABAJO_PRACTICO.empezado

  // Se decide una vez, al saber quién mira: lo que pase después en la página no la abre ni la cierra sola.
  const borrador = useMemo(() => {
    if (!viewerId) return null
    const almacen = almacenDelNavegador()
    // Un cuestionario empezado de esta materia va primero (CL1): el trabajo espera a la próxima vez. Misma lectura que `BorradorDePractica`.
    moverBorradorViejoDeMateria(almacen, viewerId, `materia-${materiaId}`)
    const cuestionario = cargarBorrador(almacen, viewerId, `materia-${materiaId}`)
    if (cuestionario && evaluarBorrador(cuestionario, { ahora: new Date() }).valido) return null
    return cargarBorradorDelTP(almacen, viewerId, materiaId)
  }, [viewerId, materiaId])

  const visible = Boolean(borrador && viewerId && !cerrado)

  // Modal de verdad: el foco entra, el fondo queda inerte y, al cerrarse, el foco vuelve a la página.
  const capa = useRef<HTMLDivElement>(null)
  const previo = useRef<HTMLElement | null>(null)
  const idDelDetalle = useId()
  useFondoInerte(capa, visible)
  useEffect(() => {
    if (!visible) return
    previo.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
    capa.current?.focus({ preventScroll: true })
    return () => {
      const destino = previo.current?.isConnected ? previo.current : document.querySelector<HTMLElement>('h1')
      if (!destino) return
      if (!destino.hasAttribute('tabindex') && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(destino.tagName)) destino.setAttribute('tabindex', '-1')
      destino.focus({ preventScroll: true })
    }
  }, [visible])

  if (!borrador || !viewerId || cerrado) return null
  const { conRespuesta, total } = resumenDelTP(borrador)

  // CM6b · En `document.body` para tapar toda la pantalla (sólo se dibuja con `viewerId`, o sea, en el cliente).
  return createPortal(
    <div ref={capa} role="dialog" aria-modal="true" aria-label={T.titulo} aria-describedby={idDelDetalle} tabIndex={-1} className="fixed inset-0 z-30 overflow-y-auto bg-superficie-base outline-none" data-testid="retomar-trabajo-practico">
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col justify-center gap-4 px-4">
        <h1 className="titulo-l text-texto">{T.titulo}</h1>
        {materiaNombre && <p className="cuerpo font-semibold text-texto">{materiaNombre}</p>}
        <p className="titulo-m text-texto">{T.progreso(conRespuesta, total)}</p>
        <p id={idDelDetalle} className="cuerpo text-texto-suave">{T.detalle}</p>
        <div className="flex flex-col gap-2">
          <Boton
            onClick={() => {
              setCerrado(true)
              alSeguir(borrador)
            }}
            className="min-h-14 h-auto whitespace-normal text-base"
          >
            {T.seguir}
          </Boton>
          <Boton variante="secundario" onClick={() => setConfirmando(true)} className="min-h-12 h-auto whitespace-normal">
            {T.empezarDeNuevo}
          </Boton>
        </div>
      </div>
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
      />
    </div>,
    document.body,
  )
}
