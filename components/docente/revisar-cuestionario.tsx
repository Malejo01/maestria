'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Pencil, RefreshCw, Trash2, Undo2 } from 'lucide-react'
import { useBarraDeAccion } from '@/hooks/use-barra-de-accion'
import { Boton } from '@/components/sistema/boton'
import { Esqueleto, ZonaDeCarga } from '@/components/sistema/esqueleto'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { EditorDePregunta, VistaDePregunta } from '@/components/teacher-quiz-review'
import { puedeCompletar, type EstadoDeLaRevision } from '@/lib/borrador-docente'
import { GuardarEnMiBanco } from '@/components/docente/guardar-en-mi-banco'
import { REVISAR_CUESTIONARIO as T } from '@/lib/textos'
import type { Question } from '@/lib/types'

/** Cuánto se espera sin preguntas nuevas para anunciar cuántas llegaron. */
export const ESPERA_DEL_ANUNCIO_MS = 1500

export interface PreguntaEnRevision {
  /** Estable: con él funcionan editar y rehacer antes de guardar. */
  id: string
  /** Posición (1, 2, 3…) dentro del cuestionario. */
  indice: number
  pregunta: Question
}

export interface RevisarCuestionarioProps {
  titulo: string
  total: number
  estado: EstadoDeLaRevision
  preguntas: PreguntaEnRevision[]
  onEditar: (id: string, pregunta: Question) => void
  onRehacer: (id: string) => void
  onBorrar: (id: string) => void
  onAgregar: () => void
  onCompletarFaltantes: () => void
  onGuardar: () => void
  guardando: boolean
  /** Sólo después de guardar: recién ahí aparecen asignar, compartir y probar. */
  /** Las preguntas que se están rehaciendo (su botón queda ocupado). */
  rehaciendo?: string[]
  /** «+ Agregar otra pregunta» en curso. */
  agregando?: boolean
  /** Avisos que acompañan (tipos que no salieron, guardado sin borrador…). */
  avisos?: string[]
  /** El borrador no se pudo crear: se ofrece «Probar de nuevo». */
  onReintentarBorrador?: () => void
  /** Las preguntas «borradas» que todavía se pueden deshacer (se borran de verdad al vencer el plazo). */
  borrandoIds?: string[]
  onDeshacerBorrar?: (id: string) => void
  /** A dónde va el foco tras rehacer, borrar o agregar (`id` null: el título). `clave` cambia en cada pedido. */
  foco?: { id: string | null; clave: number } | null
  /** Lo que se lee en voz alta tras una acción («Pregunta 2 rehecha»). */
  anuncio?: string
  /** AP3: la materia del cuestionario, para «Guardar en mi banco» (se resuelve al tocar). */
  bancoMateria?: () => Promise<number | null>
  despuesDeGuardar?: { onAsignar: () => void; onCompartir: () => void; onProbar: () => void }
}

/**
 * AM5 · «Primero revisar, después guardar». La pantalla de revisión de un
 * cuestionario recién generado. Es presentacional: no sabe de la red; el
 * contenedor (parte 2) la conecta con la generación en vivo y con la API de
 * borradores. Cada pregunta se ve apenas llega, las que faltan son esqueletos
 * y se puede editar una mientras llegan las demás.
 */
export function RevisarCuestionario({
  titulo,
  total,
  estado,
  preguntas,
  onEditar,
  onRehacer,
  onBorrar,
  onAgregar,
  onCompletarFaltantes,
  onGuardar,
  guardando,
  rehaciendo = [],
  agregando = false,
  avisos = [],
  onReintentarBorrador,
  borrandoIds = [],
  onDeshacerBorrar,
  foco = null,
  anuncio: anuncioDeAccion = '',
  despuesDeGuardar,
  bancoMateria,
}: RevisarCuestionarioProps) {
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [borrador, setBorrador] = useState<Question | null>(null)
  // El pie fijo publica su alto en --alto-barra-de-accion: el círculo de feedback se apoya encima.
  const refDelPie = useBarraDeAccion()

  const llegaron = preguntas.length

  // Al abrir, el foco va al título: quien usa teclado o lector de pantalla sabe dónde está.
  const refDelTitulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    refDelTitulo.current?.focus()
  }, [])

  // El foco tras rehacer, borrar o agregar.
  const refDeLaLista = useRef<HTMLOListElement>(null)
  const porAtributo = (atributo: string, valor: string) =>
    Array.from(refDeLaLista.current?.querySelectorAll<HTMLElement>(`[${atributo}]`) ?? []).find((el) => el.getAttribute(atributo) === valor) ?? null
  useEffect(() => {
    if (!foco) return
    const el = foco.id ? porAtributo('data-titulo-de', foco.id) : refDelTitulo.current
    ;(el ?? refDelTitulo.current)?.focus()
    // Sólo cuando llega un pedido nuevo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foco?.clave])

  // Al borrar, el foco se queda donde está la persona: en «Deshacer».
  const vistasBorrandose = useRef<Set<string>>(new Set())
  useEffect(() => {
    for (const id of borrandoIds) {
      if (vistasBorrandose.current.has(id)) continue
      vistasBorrandose.current.add(id)
      porAtributo('data-deshacer', id)?.focus()
    }
    for (const id of [...vistasBorrandose.current]) if (!borrandoIds.includes(id)) vistasBorrandose.current.delete(id)
  }, [borrandoIds])

  // Lo que se anuncia: «Llegaron N de M» mientras se genera, agrupado (no pregunta por pregunta); después, «N preguntas».
  const [anuncio, setAnuncio] = useState('')
  useEffect(() => {
    const texto = estado === 'generando' ? T.llegaron(llegaron, total) : T.cuantas(llegaron)
    if (estado !== 'generando') {
      setAnuncio(texto)
      return
    }
    const espera = setTimeout(() => setAnuncio(texto), ESPERA_DEL_ANUNCIO_MS)
    return () => clearTimeout(espera)
  }, [llegaron, total, estado])
  const esqueletos = estado === 'generando' ? Math.max(0, total - llegaron) : 0
  const guardado = Boolean(despuesDeGuardar)
  const esperandoPreguntas = estado === 'generando' || llegaron === 0
  const enCurso = rehaciendo.length > 0 || agregando
  const noSePuedeGuardar = guardando || esperandoPreguntas || enCurso
  // Un botón apagado dice por qué.
  const motivoDeEspera = guardando ? null : esperandoPreguntas ? T.esperaLlegar : enCurso ? T.esperaEnCurso : null

  function empezarAEditar(item: PreguntaEnRevision) {
    setEditandoId(item.id)
    setBorrador(structuredClone(item.pregunta))
  }

  function cerrarEdicion() {
    setEditandoId(null)
    setBorrador(null)
  }

  return (
    <section aria-label={titulo} className="min-w-0 space-y-4 pb-28">
      <header className="space-y-1">
        <h2 ref={refDelTitulo} tabIndex={-1} className="titulo-l text-texto outline-none">
          {guardado ? T.tituloGuardado : T.titulo(total)}
        </h2>
        <p role="status" className="sr-only">
          {anuncio}
        </p>
        <p role="status" data-anuncio-de-accion className="sr-only">
          {anuncioDeAccion}
        </p>
        <p className="cuerpo-s text-texto-suave">{titulo}</p>
        {estado === 'generando' && (
          <>
            <p className="nota text-texto-suave">{T.dejaAbierta}</p>
            <p className="nota text-texto-suave">{T.armandoContador(llegaron, total)}</p>
          </>
        )}
        {estado === 'cortado' && (
          <p role="status" className="nota text-texto-suave">
            {T.cortado(llegaron, total)}
          </p>
        )}
        {avisos.map((aviso) => (
          <p key={aviso} role="status" className="nota text-texto-suave">
            {aviso}
          </p>
        ))}
        {estado === 'error' && (
          <p role="alert" className="nota text-flojo">
            {T.error}
          </p>
        )}
      </header>

      <ol ref={refDeLaLista} className="min-w-0 space-y-3">
        {preguntas.map((item) => {
          const enEdicion = editandoId === item.id && borrador !== null
          if (borrandoIds.includes(item.id)) {
            return (
              <li
                key={item.id}
                data-pregunta-id={item.id}
                className="flex min-w-0 flex-wrap items-center gap-3 rounded-lg border border-dashed border-borde-fuerte bg-superficie-tarjeta p-4"
              >
                <p className="cuerpo-s text-texto-suave">
                  {item.indice}. {T.borrada}
                </p>
                <Boton variante="secundario" data-deshacer={item.id} onClick={() => onDeshacerBorrar?.(item.id)}>
                  <Undo2 aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
                  {T.deshacer}
                </Boton>
              </li>
            )
          }
          return (
            <li key={item.id} data-pregunta-id={item.id} className="min-w-0 space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
              <h3 data-titulo-de={item.id} tabIndex={-1} className="etiqueta text-texto-suave outline-none">
                {T.pregunta(item.indice)}
              </h3>
              {enEdicion ? (
                <>
                  <EditorDePregunta
                    question={borrador}
                    onChange={(cambios) => setBorrador({ ...borrador, ...cambios } as Question)}
                  />
                  <div className="flex flex-wrap gap-2">
                    <Boton
                      onClick={() => {
                        onEditar(item.id, { ...borrador, origin: 'editada' } as Question)
                        cerrarEdicion()
                      }}
                    >
                      {T.aplicar}
                    </Boton>
                    <Boton variante="secundario" onClick={cerrarEdicion}>
                      {T.cancelar}
                    </Boton>
                  </div>
                </>
              ) : (
                <>
                  <div className="max-w-prose">
                    <VistaDePregunta question={item.pregunta} />
                  </div>
                  {!guardado && (
                    <div className="flex flex-wrap gap-2">
                      <Boton variante="secundario" aria-label={T.aria.editar(item.indice)} onClick={() => empezarAEditar(item)}>
                        <Pencil aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
                        {T.editar}
                      </Boton>
                      <Boton
                        variante="secundario"
                        aria-label={T.aria.rehacer(item.indice)}
                        disabled={rehaciendo.includes(item.id)}
                        onClick={() => onRehacer(item.id)}
                      >
                        <RefreshCw aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
                        {rehaciendo.includes(item.id) ? T.rehaciendo : T.rehacer}
                      </Boton>
                      <Boton
                        variante="secundario"
                        className="border-flojo text-flojo hover:border-flojo hover:text-flojo"
                        aria-label={T.aria.borrar(item.indice)}
                        onClick={() => onBorrar(item.id)}
                      >
                        <Trash2 aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
                        {T.borrar}
                      </Boton>
                    </div>
                  )}
                  <GuardarEnMiBanco pregunta={item.pregunta} numero={item.indice} resolverMateria={bancoMateria} />
                </>
              )}
            </li>
          )
        })}

        {esqueletos > 0 && (
          <li className="list-none">
            <ZonaDeCarga etiqueta={T.armandoTodo} className="space-y-3">
              {Array.from({ length: esqueletos }, (_, i) => (
                <div key={i} data-esqueleto className="min-w-0 space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
                  <p aria-hidden="true" className="cuerpo-s text-texto-suave">
                    {T.armando(llegaron + i + 1, total)}
                  </p>
                  <Esqueleto className="h-4 w-4/5" />
                  <Esqueleto className="h-4 w-3/5" />
                </div>
              ))}
            </ZonaDeCarga>
          </li>
        )}
      </ol>

      {!guardado && estado !== 'generando' && (
        <Boton variante="secundario" disabled={agregando} onClick={onAgregar}>
          {agregando ? T.agregando : T.agregar}
        </Boton>
      )}

      {onReintentarBorrador && (
        <Boton variante="secundario" onClick={onReintentarBorrador}>
          {T.probarDeNuevo}
        </Boton>
      )}

      {puedeCompletar(estado, total, llegaron) && (
        <Boton variante="secundario" onClick={onCompletarFaltantes}>{T.completarFaltantes}</Boton>
      )}

      {guardado ? (
        <div className="space-y-3" aria-live="polite">
          <p className="cuerpo text-texto">{T.guardado}</p>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Boton onClick={despuesDeGuardar!.onAsignar}>{T.despues.asignar}</Boton>
            <Boton variante="secundario" onClick={despuesDeGuardar!.onCompartir}>
              {T.despues.compartir}
            </Boton>
            <Boton variante="secundario" onClick={despuesDeGuardar!.onProbar}>
              {T.despues.probar}
            </Boton>
          </div>
        </div>
      ) : (
        // En el <body>: un ancestro con `transform` (una animación de entrada) haría que `fixed` se ancle a él y no a la pantalla.
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={refDelPie}
            data-pie-de-revision
            className="fixed inset-x-0 bottom-[calc(var(--alto-barra-inferior,0px)+env(safe-area-inset-bottom))] z-30 border-t border-borde bg-superficie-tarjeta p-4"
          >
            <div className="mx-auto max-w-3xl">
              <Boton ancho disabled={noSePuedeGuardar} onClick={onGuardar}>
                {guardando ? T.guardando : T.guardar}
              </Boton>
              {motivoDeEspera && (
                <p data-motivo-de-espera className="nota mt-2 text-center text-texto-suave">
                  {motivoDeEspera}
                </p>
              )}
            </div>
          </div>,
          document.body,
        )
      )}
    </section>
  )
}
