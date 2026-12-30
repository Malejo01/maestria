'use client'

import Link from 'next/link'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useUltimo } from '@/hooks/use-ultimo'
import { contenidoDePregunta, useAprobadasLocales } from '@/hooks/use-borrador-local'
import { clavesDePreguntas, textoDelContador } from '@/lib/revisa-y-aproba'
import { createPortal } from 'react-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { Check, CircleAlert, Pencil, RefreshCw, Trash2, TriangleAlert, Undo2, WifiOff } from 'lucide-react'
import { useBarraDeAccion } from '@/hooks/use-barra-de-accion'
import { Boton } from '@/components/sistema/boton'
import { Anuncio } from '@/components/sistema/anuncio'
import { Campo } from '@/components/sistema/campo'
import { Esqueleto, Latido, ZonaDeCarga } from '@/components/sistema/esqueleto'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { EditorDePregunta, VistaDePregunta, enfocarFaltante } from '@/components/teacher-quiz-review'
import { faltanteDe } from '@/lib/pregunta-completa'
import { stableStringify } from '@/lib/stable-json'
import { faltantes, principalEsReintentar, puedeCompletar, situacionDeLaRevision, type EstadoDeLaRevision } from '@/lib/borrador-docente'
import { AvisoDeClave, enfocarEditor } from '@/components/docente/aviso-de-clave'
import { GuardarEnMiBanco } from '@/components/docente/guardar-en-mi-banco'
import { HREF_DEL_BANCO } from '@/lib/ia-no-disponible-error'
import { REVISA_Y_APROBA, REVISAR_CUESTIONARIO as T, MIS_TAREAS } from '@/lib/textos'
import type { Question } from '@/lib/types'

/** Cuánto se espera sin preguntas nuevas para anunciar cuántas llegaron. */
export const ESPERA_DEL_ANUNCIO_MS = 1500

export interface PreguntaEnRevision {
  /** Estable: con él funcionan editar y rehacer antes de guardar. */
  id: string
  /** Posición (1, 2, 3…) dentro del cuestionario. */
  indice: number
  pregunta: Question
  /** AS0b: el verificador de claves no llegó a mirarla: se avisa para que la docente revise la respuesta correcta. */
  sinVerificar?: boolean
}

export interface RevisarCuestionarioProps {
  titulo: string
  total: number
  estado: EstadoDeLaRevision
  preguntas: PreguntaEnRevision[]
  onEditar: (id: string, pregunta: Question) => void
  onRehacer: (id: string) => void
  onBorrar: (id: string) => void
  /** Sin él (L14-a: no hay tema que pedir) no se ofrece «+ Agregar otra pregunta». */
  onAgregar?: () => void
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
  /** BA3 · No llegó ninguna pregunta porque la IA no responde (los dos proveedores): se ofrece el banco. */
  iaNoDisponible?: boolean
  /** Las preguntas «borradas» que todavía se pueden deshacer (se borran de verdad al vencer el plazo). */
  borrandoIds?: string[]
  onDeshacerBorrar?: (id: string) => void
  /** A dónde va el foco tras rehacer, borrar o agregar (`id` null: el título). `clave` cambia en cada pedido. */
  foco?: { id: string | null; clave: number } | null
  /** Lo que se lee en voz alta tras una acción («Pregunta 2 rehecha»). */
  anuncio?: string
  /** AP3: la materia del cuestionario, para «Guardar en mi banco» (se resuelve al tocar). */
  bancoMateria?: () => Promise<number | null>
  /** AS1: vuelve a pedir la generación con los mismos parámetros (sin preguntas es el botón principal). */
  onReintentar?: () => void
  /** L47 (C588): lo que explicó el servidor; sin él, se habla de la conexión. */
  mensajeDelServidor?: string | null
  /** L47 (C588): antes de este momento (429) no se ofrece volver a pedir. */
  reintentarDesde?: number | null
  /** AS5: «Mandar la tarea» (principal) y «Probarlo yo». */
  despuesDeGuardar?: { onMandar: () => void; onProbar: () => void; /** ux79: el botón principal dice «Imprimir o exportar». */ soloImprimir?: boolean }
  /** BM2f · El nombre de la tarea (opcional): con el sugerido de placeholder; vacío = se usa el sugerido. */
  nombreDeLaTarea?: { valor: string; sugerido: string; onCambiar: (valor: string) => void }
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
  onReintentar,
  mensajeDelServidor = null,
  reintentarDesde = null,
  bancoMateria,
  iaNoDisponible = false,
  nombreDeLaTarea,
}: RevisarCuestionarioProps) {
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [borrador, setBorrador] = useState<Question | null>(null)
  // L47 · C587: cuántas veces se quiso aplicar sin terminar (0: todavía ninguna).
  const [intento, setIntento] = useState(0)
  // C613: cuántas veces se quiso guardar con el editor cambiado y sin aplicar.
  const [frenos, setFrenos] = useState(0)
  const idSinAplicar = useId()
  // El pie fijo publica su alto en --alto-barra-de-accion: el círculo de feedback se apoya encima.
  const refDelPie = useBarraDeAccion()

  const llegaron = preguntas.length
  const guardado = Boolean(despuesDeGuardar)

  // EQB15.1 · Aprobar, como en la revisión desde Mis tareas. La clave es el id del ítem: el de la pregunta se puede repetir.
  const enRevision = preguntas.map((p) => p.pregunta)
  const claves = clavesDePreguntas(preguntas)
  const { aprobadas, setAprobadas, alternar, desaprobar, soltar, olvidar } = useAprobadasLocales(enRevision, claves)
  const revisadas = claves.filter((c) => aprobadas.has(c)).length
  // Una quitada pierde su entrada. Una rehecha, además, la aprobación: recién cuando llega la nueva (si falla, no cambia nada).
  const vistas = useRef(new Map<string, Question>())
  useEffect(() => {
    // Sin ninguna no se compara: al salir o reiniciar la generación la lista se vacía y no se quitó nada.
    if (enRevision.length === 0) return
    const ahora = new Map(claves.map((c, n) => [c, enRevision[n]]))
    for (const [clave, anterior] of vistas.current) {
      const actual = ahora.get(clave)
      if (actual && (actual === anterior || contenidoDePregunta(actual) === contenidoDePregunta(anterior))) continue
      // Editada a mano sigue aprobada.
      if (actual?.origin === 'editada') continue
      desaprobar(clave)
      soltar(anterior, enRevision)
    }
    vistas.current = ahora
  })

  // Al abrir, el foco va al título: quien usa teclado o lector de pantalla sabe dónde está.
  const refDelTitulo = useRef<HTMLHeadingElement>(null)
  const abrioGuardado = useRef(Boolean(despuesDeGuardar))
  useEffect(() => {
    // (Si ya se abre guardado, el foco es del botón principal.)
    if (!abrioGuardado.current) refDelTitulo.current?.focus()
  }, [])

  // El foco tras rehacer, borrar o agregar.
  const refDeLaLista = useRef<HTMLOListElement>(null)
  const porAtributo = useCallback(
    (atributo: string, valor: string) =>
      Array.from(refDeLaLista.current?.querySelectorAll<HTMLElement>(`[${atributo}]`) ?? []).find((el) => el.getAttribute(atributo) === valor) ?? null,
    [],
  )
  // Sólo cuando llega un pedido nuevo (cambia la clave): el pedido se lee en ese momento.
  const pedidoDeFoco = useUltimo(foco)
  const claveDeFoco = foco?.clave
  useEffect(() => {
    const pedido = pedidoDeFoco.current
    if (!pedido) return
    const el = pedido.id ? porAtributo('data-titulo-de', pedido.id) : refDelTitulo.current
    ;(el ?? refDelTitulo.current)?.focus()
  }, [claveDeFoco, pedidoDeFoco, porAtributo])

  // Al borrar, el foco se queda donde está la persona: en «Deshacer».
  const vistasBorrandose = useRef<Set<string>>(new Set())
  useEffect(() => {
    for (const id of borrandoIds) {
      if (vistasBorrandose.current.has(id)) continue
      vistasBorrandose.current.add(id)
      porAtributo('data-deshacer', id)?.focus()
    }
    for (const id of [...vistasBorrandose.current]) if (!borrandoIds.includes(id)) vistasBorrandose.current.delete(id)
  }, [borrandoIds, porAtributo])

  // Lo que se anuncia: «Llegaron N de M» mientras se genera, agrupado (no pregunta por pregunta); después, «N preguntas».
  const [anuncio, setAnuncio] = useState('')
  useEffect(() => {
    // AS8: sin ninguna pregunta no se anuncia «0 preguntas» (la tarjeta de aviso ya lo dice); guardado, se anuncia que se guardó.
    const texto = guardado ? T.tituloGuardado : estado === 'generando' ? T.llegaron(llegaron, total) : llegaron === 0 ? '' : T.cuantas(llegaron)
    if (estado !== 'generando') {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- el anuncio mantiene lo último que se leyó hasta que vence la espera de `generando`; derivarlo del render cambiaría qué lee el lector de pantalla y cuándo
      setAnuncio(texto)
      return
    }
    const espera = setTimeout(() => setAnuncio(texto), ESPERA_DEL_ANUNCIO_MS)
    return () => clearTimeout(espera)
  }, [llegaron, total, estado, guardado])
  const esqueletos = estado === 'generando' ? Math.max(0, total - llegaron) : 0
  const reducirMovimiento = useReducedMotion()
  // AS5: al guardar, el foco va al botón principal de lo que sigue (y el pie fijo ya está a la vista).
  const refDeLasAcciones = useRef<HTMLDivElement>(null)
  const sinMovimientoRef = useRef(reducirMovimiento)
  // Se actualiza en un efecto (no al renderizar) y antes del de abajo, que la lee.
  useLayoutEffect(() => {
    sinMovimientoRef.current = reducirMovimiento
  }, [reducirMovimiento])
  useLayoutEffect(() => {
    if (!guardado) return
    // AS8: el foco queda en «Mandar la tarea» sin mover la pantalla, y el scroll lleva al título para que se note que se guardó.
    refDeLasAcciones.current?.querySelector('button')?.focus({ preventScroll: true })
    refDelTitulo.current?.scrollIntoView?.({ behavior: sinMovimientoRef.current ? 'auto' : 'smooth', block: 'start' })
  }, [guardado])
  const esperandoPreguntas = estado === 'generando' || llegaron === 0
  const enCurso = rehaciendo.length > 0 || agregando
  const situacion = situacionDeLaRevision(estado, total, llegaron)
  const sinNinguna = situacion === 'fallo-sin-preguntas'
  // AS8: falló a mitad: dos botones en el pie, «Pedir las que faltan» (principal) y «Guardar las que llegaron».
  const aMitad = puedeCompletar(estado, total, llegaron)
  const faltan = faltantes(total, llegaron)
  // AS1: sin preguntas y sin generación en curso, el principal es «Reintentar» (si hay cómo pedirlo de nuevo).
  // L47 (C588): con 429, ni «Reintentar» ni «Pedir las que faltan» hasta que pase el plazo.
  const [plazoVencido, setPlazoVencido] = useState<number | null>(null)
  useEffect(() => {
    if (!reintentarDesde) return
    const espera = setTimeout(() => setPlazoVencido(reintentarDesde), Math.max(0, reintentarDesde - Date.now()))
    return () => clearTimeout(espera)
  }, [reintentarDesde])
  const enEspera = estado === 'error' && Boolean(reintentarDesde) && plazoVencido !== reintentarDesde
  const reintentable = !enEspera && Boolean(onReintentar) && principalEsReintentar(estado, llegaron)
  // L47 (C591): el botón de volver a pedir desaparece con el foco: va al título (el de la revisión o el del aviso).
  const focoTrasReintentar = useRef(false)
  useEffect(() => {
    if (!focoTrasReintentar.current) return
    if (estado !== 'generando') focoTrasReintentar.current = false
    const activo = document.activeElement
    if (!activo || activo === document.body || activo === refDelTitulo.current) refDelTitulo.current?.focus()
  }, [estado, sinNinguna])
  const volverAPedir = (pedir: () => void) => () => {
    focoTrasReintentar.current = true
    pedir()
  }
  // Un botón apagado dice por qué.
  const motivoDeEspera = guardando || reintentable || enEspera ? null : esperandoPreguntas ? T.esperaLlegar : enCurso ? T.esperaEnCurso : null

  // CL6a + L47 (C590): al abrir el editor el foco va al enunciado (desde «Editar» o desde el aviso).
  useEffect(() => {
    if (!editandoId) return
    enfocarEditor(porAtributo('data-editor-de', editandoId))
  }, [editandoId, porAtributo])

  useEffect(() => {
    if (intento > 0 && editandoId) enfocarFaltante(porAtributo('data-editor-de', editandoId))
    // Al escribir no cambia ninguna de las tres: el foco solo se mueve con cada intento (al abrir, `intento` es 0).
  }, [intento, editandoId, porAtributo])

  // C613: el editor abierto con algo distinto de la pregunta (si se está borrando, no cuenta).
  const abierta = preguntas.find((p) => p.id === editandoId && !borrandoIds.includes(p.id))
  const sinAplicar = abierta && borrador !== null && stableStringify(borrador) !== stableStringify(abierta.pregunta) ? abierta : null
  useEffect(() => {
    if (frenos > 0 && editandoId) porAtributo('data-aplicar', editandoId)?.focus()
  }, [frenos, editandoId, porAtributo])

  function empezarAEditar(item: PreguntaEnRevision) {
    setFrenos(0)
    setIntento(0)
    setEditandoId(item.id)
    setBorrador(structuredClone(item.pregunta))
  }

  // L47 · C587: con una sin terminar no se manda a guardar (el server la rechaza): se abre su editor en el campo.
  function guardarSiEstanCompletas() {
    // C613: guardar (o abrir otro editor) perdería lo que está sin aplicar.
    if (sinAplicar) return setFrenos((n) => n + 1)
    const incompleta = preguntas.find((p) => !borrandoIds.includes(p.id) && faltanteDe(p.pregunta))
    if (!incompleta) return onGuardar()
    if (editandoId !== incompleta.id) empezarAEditar(incompleta)
    setIntento((n) => n + 1)
  }

  function cerrarEdicion() {
    setFrenos(0)
    setEditandoId(null)
    setBorrador(null)
  }

  return (
    <section aria-label={titulo} className="min-w-0 space-y-4 pb-28">
      <header className="space-y-1">
        {sinNinguna ? (
          // AS8: sin ninguna pregunta no hay nada que revisar: el título es el del aviso, sin «(5)» ni «0 preguntas».
          <div role={estado === 'error' ? 'alert' : 'status'} className="flex items-start gap-3 rounded-lg border border-flojo bg-flojo-fondo p-4">
            <WifiOff aria-hidden="true" className="mt-1 size-5 shrink-0 text-flojo" strokeWidth={TRAZO_ICONO} />
            <div className="min-w-0 space-y-1">
              <h2 ref={refDelTitulo} tabIndex={-1} className="titulo-m text-texto outline-none">
                {iaNoDisponible ? T.sinPreguntas.iaNoDisponible.titulo : T.sinPreguntas.titulo}
              </h2>
              <p className="cuerpo-s text-texto">{iaNoDisponible ? T.sinPreguntas.iaNoDisponible.cuerpo : (mensajeDelServidor ?? T.sinPreguntas.cuerpo)}</p>
              {iaNoDisponible && (
                <Boton variante="secundario" asChild>
                  <Link href={HREF_DEL_BANCO}>{T.sinPreguntas.iaNoDisponible.banco}</Link>
                </Boton>
              )}
            </div>
          </div>
        ) : (
          <h2 ref={refDelTitulo} tabIndex={-1} className="titulo-l text-texto outline-none">
            {guardado ? T.tituloGuardado : aMitad ? T.tituloParcial(llegaron, total) : T.titulo(total)}
          </h2>
        )}
        <p role="status" aria-live="polite" className="sr-only">
          {anuncio}
        </p>
        <p role="status" data-anuncio-de-accion className="sr-only">
          {anuncioDeAccion}
        </p>
        <p className="cuerpo-s text-texto-suave">{titulo}</p>
        {guardado && (
          // EQB19.3 · La pregunta va en el flujo: en el pie fijo quedan solo las dos acciones, en una fila.
          <div data-que-sigue className="space-y-2 pt-2">
            <p className="cuerpo-s text-texto">{T.despues.queSigue}</p>
          </div>
        )}
        {nombreDeLaTarea && !guardado && !sinNinguna && (
          <Campo autoComplete="off"
            id="nombre-de-la-tarea"
            etiqueta={T.nombreDeLaTarea}
            ayuda={T.nombreDeLaTareaAyuda}
            value={nombreDeLaTarea.valor}
            placeholder={nombreDeLaTarea.sugerido}
            maxLength={120}
            onChange={(e) => nombreDeLaTarea.onCambiar(e.target.value)}
            className="max-w-xl pt-2"
          />
        )}
        {estado === 'generando' && (
          <>
            <p className="nota text-texto-suave">{T.dejaAbierta}</p>
            <p className="nota text-texto-suave">{T.armandoContador(llegaron, total)}</p>
          </>
        )}
        <Anuncio texto={avisos.join(' ')} />
        {avisos.map((aviso) => (
          <p key={aviso} aria-hidden="true" className="nota text-texto-suave">
            {aviso}
          </p>
        ))}
        {aMitad && (
          // AS8: el aviso arriba de la lista, con ícono y a tamaño de lectura.
          <div role={estado === 'error' ? 'alert' : 'status'} className="flex items-start gap-3 rounded-lg border border-flojo bg-flojo-fondo p-3">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-flojo" strokeWidth={TRAZO_ICONO} />
            <p className="cuerpo-s text-texto">{estado !== 'error' ? T.cortado(llegaron, total) : mensajeDelServidor ? T.errorDelServidorConFaltantes(mensajeDelServidor, faltan) : T.errorConFaltantes(faltan)}</p>
          </div>
        )}
        {aMitad && !guardado && !reintentable && (
          <Boton variante="secundario" disabled={esperandoPreguntas || enCurso} aria-disabled={guardando || undefined} className="aria-disabled:border-borde aria-disabled:bg-superficie-base aria-disabled:text-texto-suave" onClick={() => !guardando && guardarSiEstanCompletas()}>
            {guardando ? T.guardando : T.guardarLasQueLlegaron(llegaron)}
          </Boton>
        )}
      </header>

      <ol role="list" ref={refDeLaLista} className="min-w-0 space-y-3">
        {preguntas.map((item, posicion) => {
          const clave = claves[posicion]
          const aprobada = aprobadas.has(clave)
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
            <li key={item.id} data-pregunta-id={item.id} className={`min-w-0 space-y-3 rounded-lg border bg-superficie-tarjeta p-4 ${aprobada && !guardado && !enEdicion ? 'border-logrado' : 'border-borde'}`}>
              <h3 data-titulo-de={item.id} tabIndex={-1} className="etiqueta text-texto-suave outline-none">
                {T.pregunta(item.indice)}
              </h3>
              {enEdicion ? (
                <>
                  {/* CL6a: el aviso sigue a la vista mientras se edita y se recalcula con el borrador. */}
                  {/* L49 (C598): no mientras algo bloquea: «podés guardar igual» sería mentira. */}
                  {!faltanteDe(borrador) && <AvisoDeClave pregunta={borrador} numero={item.indice} />}
                  <div data-editor-de={item.id} tabIndex={-1} className="outline-none">
                    <EditorDePregunta
                      question={borrador}
                      onChange={(cambios) => setBorrador({ ...borrador, ...cambios } as Question)}
                      faltante={intento > 0 ? faltanteDe(borrador) : null}
                    />
                  </div>
                  {frenos > 0 && sinAplicar?.id === item.id && (
                    <p id={idSinAplicar} role="alert" className="nota font-semibold text-flojo">
                      {T.sinAplicar(item.indice)}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Boton
                      data-aplicar={item.id}
                      aria-describedby={frenos > 0 && sinAplicar?.id === item.id ? idSinAplicar : undefined}
                      onClick={() => {
                        // L47 · C587
                        if (faltanteDe(borrador)) return setIntento((n) => n + 1)
                        onEditar(item.id, { ...borrador, origin: 'editada' } as Question)
                        setAprobadas((antes) => new Set([...antes, clave]))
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
                  {item.sinVerificar && !guardado && (
                    <div className="space-y-1">
                      <span className="etiqueta inline-flex items-center gap-1.5 rounded-sm border border-flojo bg-flojo-fondo px-2 py-1 text-texto">
                        <TriangleAlert aria-hidden="true" className="size-4 shrink-0 text-flojo" strokeWidth={TRAZO_ICONO} />
                        {T.sinVerificarInsignia}
                      </span>
                      <p className="nota text-texto-suave">{T.sinVerificarDetalle}</p>
                    </div>
                  )}
                  {!guardado && <AvisoDeClave pregunta={item.pregunta} numero={item.indice} onEditar={() => empezarAEditar(item)} />}
                  <div className="max-w-prose">
                    <VistaDePregunta question={item.pregunta} />
                  </div>
                  {!guardado && (
                    <div className="flex flex-wrap gap-2">
                      <Boton
                        variante={aprobada ? 'principal' : 'secundario'}
                        aria-pressed={aprobada}
                        title={aprobada ? REVISA_Y_APROBA.desaprobar : REVISA_Y_APROBA.aprobarTitulo}
                        aria-label={REVISA_Y_APROBA.aprobarEtiqueta(item.indice, aprobada)}
                        onClick={() => alternar(item.pregunta, clave)}
                      >
                        <Check aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
                        {aprobada ? REVISA_Y_APROBA.aprobada : REVISA_Y_APROBA.aprobar}
                      </Boton>
                      <Boton variante="secundario" aria-label={T.aria.editar(item.indice)} onClick={() => empezarAEditar(item)}>
                        <Pencil aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
                        {T.editar}
                      </Boton>
                      <Boton
                        variante="secundario"
                        // Mientras rehace, el botón dice «Rehaciendo…»: ese texto visible es su nombre (WCAG 2.5.3).
                        aria-label={rehaciendo.includes(item.id) ? undefined : T.aria.rehacer(item.indice)}
                        // L47 (C591): con `disabled` el navegador le saca el foco.
                        aria-disabled={rehaciendo.includes(item.id) || undefined}
                        className="aria-disabled:border-borde aria-disabled:bg-superficie-base aria-disabled:text-texto-suave"
                        onClick={() => !rehaciendo.includes(item.id) && onRehacer(item.id)}
                      >
                        <RefreshCw aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
                        {rehaciendo.includes(item.id) ? T.rehaciendo : T.rehacer}
                      </Boton>
                      <Boton
                        variante="destructivo"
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
            <ZonaDeCarga etiqueta={T.armandoTodo} sinLatido className="space-y-3">
              {Array.from({ length: esqueletos }, (_, i) => (
                <div key={i} data-esqueleto className="min-w-0 space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
                  <p aria-hidden="true" className="cuerpo-s text-texto-suave">
                    {T.armando(llegaron + i + 1, total)}
                  </p>
                  {/* L47 (C593): late lo gris; el texto queda quieto para no perder contraste. */}
                  <Latido className="space-y-3">
                    <Esqueleto className="h-4 w-4/5" />
                    <Esqueleto className="h-4 w-3/5" />
                  </Latido>
                </div>
              ))}
            </ZonaDeCarga>
          </li>
        )}
      </ol>

      {onAgregar && !guardado && estado !== 'generando' && !sinNinguna && (
        // L49 (C599): con `disabled` el navegador le saca el foco.
        <Boton
          variante="secundario"
          aria-disabled={agregando || undefined}
          className="aria-disabled:border-borde aria-disabled:bg-superficie-base aria-disabled:text-texto-suave"
          onClick={() => !agregando && onAgregar()}
        >
          {agregando ? T.agregando : T.agregar}
        </Boton>
      )}

      {onReintentarBorrador && (
        <Boton variante="secundario" onClick={onReintentarBorrador}>
          {T.probarDeNuevo}
        </Boton>
      )}

      {/* BD12: el título ya dice «Tu tarea está guardada» y se anuncia por la zona viva de arriba: sin una tercera línea igual. */}
      {
        // En el <body>: un ancestro con `transform` (una animación de entrada) haría que `fixed` se ancle a él y no a la pantalla.
        typeof document !== 'undefined' &&
          // L47 (C588): con 429 y sin ninguna pregunta no hay nada que ofrecer ni que contar: sin pie.
          !(enEspera && llegaron === 0) &&
          createPortal(
            <div
              ref={refDelPie}
              data-pie-de-revision
              // L47 (C593): va en el <body>, fuera de <main>: con nombre, es un landmark (axe «region»).
              role="region"
              aria-label={T.pieEtiqueta}
              className="fixed inset-x-0 bottom-[calc(var(--alto-barra-inferior,0px)+env(safe-area-inset-bottom))] z-30 border-t border-borde bg-superficie-tarjeta p-4"
            >
              {guardado ? (
                // AS5: lo que sigue queda a la vista en el pie fijo, y el foco va al botón principal.
                <motion.div
                  ref={refDeLasAcciones}
                  data-despues-de-guardar
                  className="mx-auto flex max-w-3xl flex-wrap gap-2"
                  initial={reducirMovimiento ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={reducirMovimiento ? { duration: 0 } : { duration: 0.2 }}
                >
                  <Boton
                    className="grow"
                    onClick={() => {
                      olvidar(enRevision)
                      despuesDeGuardar!.onMandar()
                    }}
                  >
                    {despuesDeGuardar!.soloImprimir ? MIS_TAREAS.imprimirOExportar : T.despues.mandar}
                  </Boton>
                  <Boton variante="secundario" aria-describedby="detalle-probar" onClick={despuesDeGuardar!.onProbar}>
                    {T.despues.probar}
                  </Boton>
                  <p id="detalle-probar" className="sr-only">
                    {T.despues.probarDetalle}
                  </p>
                </motion.div>
              ) : (
                // EQB19.3 · Una sola fila: el contador (y por qué hay que esperar) junto a la acción principal.
                <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2">
                  {(llegaron > 0 || motivoDeEspera) && (
                    <div className="min-w-0 flex-1">
                      {llegaron > 0 && (
                        <p data-contador-revisadas className="nota text-texto-suave">
                          {textoDelContador(revisadas, llegaron, true)}
                        </p>
                      )}
                      {motivoDeEspera && (
                        <p data-motivo-de-espera className="nota text-texto-suave">
                          {motivoDeEspera}
                        </p>
                      )}
                    </div>
                  )}
                  {reintentable ? (
                    <Boton className="grow" onClick={volverAPedir(() => onReintentar!())}>
                      {T.reintentar}
                    </Boton>
                  ) : aMitad ? (
                    !enEspera && <Boton className="grow" disabled={guardando || enCurso} onClick={volverAPedir(onCompletarFaltantes)}>
                      {T.pedirFaltan(faltan)}
                    </Boton>
                  ) : (
                    !enEspera && <Boton className="grow aria-disabled:border aria-disabled:border-borde aria-disabled:bg-superficie-base aria-disabled:text-texto-suave aria-disabled:hover:bg-superficie-base" disabled={esperandoPreguntas || enCurso} aria-disabled={guardando || undefined} onClick={() => !guardando && guardarSiEstanCompletas()}>
                      {guardando ? T.guardando : T.guardar}
                    </Boton>
                  )}
                </div>
              )}
            </div>,
            document.body,
          )
      }
    </section>
  )
}
