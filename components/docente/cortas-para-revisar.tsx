'use client'

import { ContadorDeCaracteres } from '@/components/sistema/contador-de-caracteres'
import { useEffect, useId, useRef, useState } from 'react'
import { VolverALaFicha } from '@/components/docente/filtro-de-revision'
import { claveDelPendiente, useContarALaVista, useCuentasDeCorrecciones, useInformarPendientes, usePendientesDelAlumno } from '@/components/docente/pendientes-del-alumno'
import { ChevronDown } from 'lucide-react'
import { useReducedMotion } from 'framer-motion'
import { Boton } from '@/components/sistema/boton'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { CUENTA_EN_LA_NOTA as CUENTA } from '@/lib/textos'
import { PUNTAJE_PARCIAL, PUNTAJES_PARCIALES, esPuntajeParcial } from '@/lib/answer-grading'
import { CODIGO_ALUMNO_QUITADO, LARGO_NOTA, agruparPorPregunta, confirmablesDelGrupo, esperaRevision, valeComoAcierto, valoracionDeLaIa, valoracionInicial, type Valoracion } from '@/lib/cortas-revisadas'
import type { CortaParaRevisar } from '@/lib/cortas-revisadas-server'
import { notaEnPantalla } from '@/lib/nota'
import { pedirJson } from '@/lib/pedir-json'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { avisarQueCambioLoPendiente } from '@/lib/para-corregir'
import { CORTAS_REVISADAS as T, ENSAYO } from '@/lib/textos'
import { cn } from '@/lib/utils'
import { MARGEN_LATERAL_DEL_REPORTE_CELULAR } from '@/lib/reserva-del-reporte'

const CAMPO = 'w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 py-2 cuerpo-s text-texto'
const OPCIONES: Valoracion[] = ['bien', 'parcial', 'mal']


/**
 * Lo que dijo la IA, y solo eso: el veredicto sale de lo que la IA dejó guardado (`ia`), nunca de la nota de hoy, que puede
 * ser la que puso la docente. Sin ese dato (respuestas de antes de BO3) no se le atribuye ningún veredicto.
 */
function QueDijoLaIa({ corta }: { corta: CortaParaRevisar }) {
  const { ia } = corta
  if (ia) {
    return (
      <div className="flex flex-col gap-1">
        <p className="cuerpo-s font-semibold text-texto">{ia.parcial ? T.iaDijo.parcial : ia.isCorrect ? T.iaDijo.bien : T.iaDijo.mal}</p>
        <p className="cuerpo-s whitespace-pre-line text-texto-suave">{ia.feedback ?? T.sinMotivo}</p>
      </div>
    )
  }
  // Sin corrección guardada: la IA no llegó a corregirla (sin calificar) o es de antes de que se guardara.
  return <p className="cuerpo-s text-texto">{corta.estado === 'sin-calificar' ? T.sinCorreccionDeLaIa : T.sinDatoDeLaIa}</p>
}

type AlGuardar = (c: CortaParaRevisar, v: Valoracion, nota: string | null, puntaje: number | undefined, mensaje: string) => void
/** EQB40.2 · La respuesta es de alguien que ya no está: su tarjeta sale de la lista (`enElLote`: sin mover el foco todavía). */
type AlQuitar = (c: CortaParaRevisar, mensaje: string, enElLote?: boolean) => void
/** CP3 · Una respuesta del lote que volvió bien (`nota` es la del intento recalculado). */
type AlConfirmarVarias = (r: { corta: CortaParaRevisar; valoracion: Valoracion; nota: number; ultima: boolean; total: number }) => void

function TarjetaDeCorta({ corta, alGuardar, alQuitar, alCambiar, tarjetaRef, bloqueada = false }: { corta: CortaParaRevisar; alGuardar: AlGuardar; alQuitar: AlQuitar; alCambiar: () => void; tarjetaRef: (el: HTMLElement | null) => void; bloqueada?: boolean }) {
  const [valoracion, setValoracion] = useState<Valoracion | null>(() => valoracionInicial(corta))
  const [nota, setNota] = useState(corta.marca?.nota ?? '')
  // EQE2.1 · Una «Parcial» de antes suma entera, y así se queda si la docente no elige otra cosa.
  const parcialEntera = corta.marca?.valoracion === 'parcial' && corta.puntaje === undefined
  // Cuánto vale «Parcial»: lo ya guardado o la mitad.
  const [parte, setParte] = useState<number>(() => (parcialEntera ? 1 : esPuntajeParcial(corta.puntaje) ? corta.puntaje : PUNTAJE_PARCIAL))
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const opciones = useRef<HTMLFieldSetElement>(null)
  // C564 · El botón se deshabilita mientras guarda y el navegador le saca el foco: si falla, vuelve a él.
  const volverA = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const boton = volverA.current
    if (guardando || !boton) return
    volverA.current = null
    // Si mientras tanto se fue a otro lado, no se le saca.
    if (document.activeElement === document.body) boton.focus()
  }, [guardando])
  const idDelNombre = useId()
  const idDelAvisoDeAcuerdo = useId()
  const pendiente = esperaRevision(corta)
  // CE3 · Lo que ya propuso la corrección: solo si hay dato guardado de la IA.
  const propuestaDeLaIa = pendiente ? valoracionDeLaIa(corta.ia) : null

  /** Un solo camino al servidor: «Guardar revisión» y «Estoy de acuerdo con la IA» mandan el mismo cuerpo. */
  async function enviar(v: Valoracion, boton: HTMLElement, enviado: number = parte) {
    setGuardando(true)
    setError('')
    const r = await pedirJson<{ nota: number }>('/api/teacher/correcciones/cortas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ respuestaId: corta.respuestaId, valoracion: v, nota, ...(v === 'parcial' ? { puntaje: enviado } : {}) }),
    })
    setGuardando(false)
    if ('error' in r) {
      if (r.codigo !== CODIGO_ALUMNO_QUITADO) {
        volverA.current = boton
        // C567 · Con la sesión vencida ya habla el aviso global.
        return setError(errorParaMostrar(r, T.noSePudo) === null ? '' : T.noSePudo)
      }
      avisarQueCambioLoPendiente()
      return alQuitar(corta, r.error)
    }
    // CE7a · La pestaña «Corregir respuestas (N)» vuelve a contar.
    avisarQueCambioLoPendiente()
    alGuardar(corta, v, nota.trim() || null, v === 'parcial' && enviado !== 1 ? enviado : undefined, T.guardada(corta.alumno, notaEnPantalla(r.data.nota)))
  }

  function guardar(boton: HTMLElement) {
    if (!valoracion) {
      setError(T.elegiUna)
      // El error habla de las opciones: el foco va a ellas.
      opciones.current?.querySelector<HTMLInputElement>('input[type="radio"]')?.focus()
      return
    }
    void enviar(valoracion, boton)
  }

  const cambiarValoracion = (v: Valoracion) => {
    setValoracion(v)
    alCambiar()
  }

  // CE3 · Marcó un veredicto distinto del que propuso la IA: «de acuerdo» guardaría otra cosa que lo que ve en pantalla.
  const otraOpcion = propuestaDeLaIa !== null && (valoracion !== propuestaDeLaIa || (valoracion === 'parcial' && parte !== PUNTAJE_PARCIAL))
  const revisada = corta.marca ? T.yaRevisada(T.valoraciones[corta.marca.valoracion]) : null
  const nombreDelGrupo = `corta-${corta.respuestaId}`

  return (
    <article ref={tarjetaRef} aria-labelledby={idDelNombre} className="flex min-w-0 flex-col gap-4 rounded-lg border border-borde bg-superficie-tarjeta p-4 [overflow-wrap:anywhere]" data-corta={corta.respuestaId} data-estado={corta.estado}>
      <header className="flex flex-col gap-0.5">
        <h4 id={idDelNombre} className="cuerpo-l text-texto">
          {corta.alumno}
        </h4>
        <p className="nota text-texto-suave">{corta.grupo}</p>
        {revisada && <p className="nota font-semibold text-texto">{revisada}</p>}
        {/* EQE2.1 · Una «Parcial» de antes (sin `puntaje`) sigue sumando entera: se dice. */}
        {corta.marca?.valoracion === 'parcial' && <p className="nota text-texto-suave" data-suma-hoy="">{T.sumaHoy(corta.puntaje ?? 1)}</p>}
      </header>

      <section className="flex flex-col gap-1">
        <h5 className="nota font-semibold text-texto">{T.respuestaDelAlumno}</h5>
        <p className="cuerpo-s whitespace-pre-line rounded-md border border-borde bg-superficie-suave p-3 text-texto">{corta.respuesta || '—'}</p>
      </section>
      <section className="flex flex-col gap-1">
        <h5 className="nota font-semibold text-texto">{T.laIa}</h5>
        <QueDijoLaIa corta={corta} />
      </section>

      <fieldset ref={opciones} className="flex min-w-0 flex-col gap-2">
        <legend className="nota font-semibold text-texto">{T.tuCorreccion}</legend>
        <div className="flex flex-wrap gap-2">
          {OPCIONES.map((v) => (
            <label key={v} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-borde-control px-3 cuerpo-s text-texto has-[:checked]:border-accion has-[:checked]:bg-superficie-suave">
              <input type="radio" name={nombreDelGrupo} value={v} checked={valoracion === v} disabled={bloqueada} onChange={() => cambiarValoracion(v)} />
              {T.opciones[v]}
            </label>
          ))}
        </div>
      </fieldset>
      {valoracion === 'parcial' && (
        <fieldset className="flex flex-col gap-2" data-cuanto-suma="">
          <legend className="nota font-semibold text-texto">{T.cuantoSuma}</legend>
          <div className="flex flex-wrap gap-2">
            {(parcialEntera ? [...PUNTAJES_PARCIALES, 1] : PUNTAJES_PARCIALES).map((p) => (
              <label key={p} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-borde-control px-3 cuerpo-s text-texto has-[:checked]:border-accion has-[:checked]:bg-superficie-suave">
                <input type="radio" name={`${nombreDelGrupo}-parte`} value={p} checked={parte === p} disabled={bloqueada} onChange={() => {
                  setParte(p)
                  alCambiar()
                }} />
                {T.partes[p]}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {/* EQD7.2 · Antes de guardar: cuánto suma en la nota. */}
      <p role="status" className="cuerpo-s text-texto empty:sr-only" data-cuenta-como>
        {valoracion ? CUENTA.suma(valoracion === 'parcial' ? parte : valeComoAcierto(valoracion) ? 1 : 0) : null}
      </p>

      <label className="flex flex-col gap-1">
        <span className="nota font-semibold text-texto">{T.nota}</span>
        <textarea autoComplete="off" className={CAMPO} rows={2} maxLength={LARGO_NOTA} value={nota} disabled={bloqueada} onChange={(e) => {
          setNota(e.target.value)
          alCambiar()
        }} aria-describedby={`${nombreDelGrupo}-ayuda`} />
        <ContadorDeCaracteres largo={nota.length} max={LARGO_NOTA} />
        <span id={`${nombreDelGrupo}-ayuda`} className="nota text-texto-suave">
          {T.notaAyuda}
        </span>
      </label>

      <div className="flex flex-wrap gap-2">
        {propuestaDeLaIa && (
          <Boton
            onClick={(e) => void enviar(propuestaDeLaIa, e.currentTarget, PUNTAJE_PARCIAL)}
            disabled={guardando || otraOpcion || bloqueada}
            aria-label={T.deAcuerdoDe(corta.alumno)}
            aria-describedby={otraOpcion ? idDelAvisoDeAcuerdo : undefined}
            data-de-acuerdo-con-la-ia=""
          >
            {T.deAcuerdo}
          </Boton>
        )}
        <Boton variante={propuestaDeLaIa ? 'secundario' : 'principal'} onClick={(e) => guardar(e.currentTarget)} disabled={guardando || bloqueada} aria-label={T.guardarDe(corta.alumno)} data-guardar-revision="">
          {guardando ? T.guardando : T.guardar}
        </Boton>
      </div>
      {otraOpcion && (
        <p id={idDelAvisoDeAcuerdo} className="nota text-texto-suave">
          {T.deAcuerdoOtraOpcion}
        </p>
      )}
      {/* Siempre montada: una región que nace con su texto no se anuncia. Vacía no ocupa lugar (`empty:sr-only`). */}
      <p role="alert" className="nota text-texto empty:sr-only">
        {error}
      </p>
    </article>
  )
}

/** Una sección por pregunta: la pregunta una vez, y debajo la respuesta de cada alumno. */
function GrupoDePregunta({ grupo, alGuardar, alQuitar, alTerminarConQuitadas, alCambiar, referenciar, alConfirmarVarias, enBloque = false, enLote = false, alEmpezarLote, alTerminarLote }: { grupo: ReturnType<typeof agruparPorPregunta<CortaParaRevisar>>[number]; alGuardar: AlGuardar; alQuitar: AlQuitar; alTerminarConQuitadas?: (confirmadas: number) => void; alCambiar: () => void; referenciar: (id: number) => (el: HTMLElement | null) => void; alConfirmarVarias?: AlConfirmarVarias; enBloque?: boolean; enLote?: boolean; alEmpezarLote?: () => void; alTerminarLote?: () => void }) {
  const idDelTitulo = useId()
  const [tocadas, setTocadas] = useState<ReadonlySet<number>>(new Set())
  const [dialogo, setDialogo] = useState(false)
  const [progreso, setProgreso] = useState<{ x: number; n: number } | null>(null)
  const [aviso, setAviso] = useState('')
  const botonRef = useRef<HTMLButtonElement>(null)
  const avisoRef = useRef<HTMLParagraphElement>(null)
  const loteEnCurso = useRef(false)
  // Foco al aviso tras un error: un efecto, porque se pide después de un `await`.
  const [pedirFocoAviso, setPedirFocoAviso] = useState(0)
  useEffect(() => {
    if (pedirFocoAviso > 0) avisoRef.current?.focus()
  }, [pedirFocoAviso])
  // Las tocadas, leídas por el `for` del lote (el cierre de `confirmar` tiene la foto del clic).
  const tocadasRef = useRef<ReadonlySet<number>>(tocadas)
  useEffect(() => {
    tocadasRef.current = tocadas
  }, [tocadas])
  // CP3 · Una que la docente ya tocó (otra opción o una nota sin guardar) no entra: «de acuerdo» guardaría otra cosa que lo que ve.
  const { items, conteo } = confirmablesDelGrupo(grupo.respuestas.filter((c) => !tocadas.has(c.respuestaId)))
  const n = items.length

  const marcarTocada = (id: number) => {
    alCambiar()
    setTocadas((prev) => (prev.has(id) ? prev : new Set(prev).add(id)))
  }

  async function confirmar() {
    setDialogo(false)
    setAviso('')
    const lote = items
    let hechas = 0
    let quitadas = 0
    loteEnCurso.current = true
    alEmpezarLote?.()
    // El botón se deshabilita: el foco va al aviso de estado, que sigue visible.
    avisoRef.current?.focus()
    for (const [k, { respuesta, valoracion }] of lote.entries()) {
      // Si la docente tocó una durante el lote, no se pisa.
      if (tocadasRef.current.has(respuesta.respuestaId)) continue
      setProgreso({ x: hechas + 1, n: lote.length })
      // En serie, el mismo pedido de hoy, uno por uno («parcial» sin puntaje: la mitad).
      const r = await pedirJson<{ nota: number }>('/api/teacher/correcciones/cortas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ respuestaId: respuesta.respuestaId, valoracion, nota: '' }),
      })
      // EQB40.2: la de quien ya no está sale de la lista y el lote sigue.
      if ('error' in r && r.codigo === CODIGO_ALUMNO_QUITADO) {
        quitadas += 1
        alQuitar(respuesta, r.error, true)
        continue
      }
      if ('error' in r) {
        // Se corta en el primer error: las otras siguen para revisar.
        setProgreso(null)
        loteEnCurso.current = false
        if (hechas + quitadas > 0) avisarQueCambioLoPendiente()
        // C567 · Con la sesión vencida el motivo lo dice el aviso global; lo que sí se confirmó, acá.
        const motivo = errorParaMostrar(r, T.noSePudoConfirmar) === null ? '' : r.error || T.noSePudoConfirmar
        setAviso(hechas === 0 ? motivo : `${T.confirmadasEnParte(hechas, lote.length)}${motivo && r.error ? ` ${r.error}` : ''}`)
        alTerminarLote?.()
        setPedirFocoAviso((k) => k + 1)
        return
      }
      hechas += 1
      alConfirmarVarias?.({ corta: respuesta, valoracion, nota: r.data.nota, ultima: lote.slice(k + 1).every((l) => tocadasRef.current.has(l.respuesta.respuestaId)), total: hechas })
    }
    setProgreso(null)
    loteEnCurso.current = false
    alTerminarLote?.()
    if (quitadas > 0) alTerminarConQuitadas?.(hechas)
    // La pestaña «Corregir respuestas (N)» se vuelve a contar una sola vez.
    if (hechas + quitadas > 0) avisarQueCambioLoPendiente()
  }

  return (
    <section aria-labelledby={idDelTitulo} className="flex min-w-0 flex-col gap-3 [overflow-wrap:anywhere]" data-pregunta="">
      <header className="flex flex-col gap-0.5">
        <h3 id={idDelTitulo} className="cuerpo-l whitespace-pre-line text-texto">
          {grupo.consigna}
        </h3>
        <p className="nota text-texto-suave">
          {T.tarea(grupo.tarea)} · {T.respuestasDeLaPregunta(grupo.respuestas.length)}
        </p>
        {grupo.respuestas[0].aceptadas.length > 0 && (
          <p className="nota text-texto-suave">
            {T.aceptadas}: {grupo.respuestas[0].aceptadas.join(' · ')}
          </p>
        )}
      </header>
      {enBloque && (
        <div className="flex flex-col items-start gap-2">
          {/* Solo con 2 o más: con una, su propio «Estoy de acuerdo con la IA» ya es un toque. */}
          {n >= 2 && (
            <Boton ref={botonRef} variante="secundario" className="h-auto min-h-11 max-w-full whitespace-normal py-2 text-left" disabled={progreso !== null || enLote} onClick={() => setDialogo(true)} data-de-acuerdo-en-la-pregunta="">
              {T.deAcuerdoEnLaPregunta(n)}
            </Boton>
          )}
          {/* Siempre montada: una región que nace con su texto no se anuncia. */}
          <p ref={avisoRef} tabIndex={-1} role="status" className="cuerpo-s font-semibold text-texto empty:sr-only" data-aviso-de-bloque="">
            {progreso ? T.confirmando(progreso.x, progreso.n) : aviso}
          </p>
        </div>
      )}
      {enBloque && <ConfirmarAccion
        abierto={dialogo}
        titulo={T.confirmarEnBloque.titulo(n)}
        detalle={T.confirmarEnBloque.detalle(conteo.bien, conteo.mal, conteo.parcial)}
        textoConfirmar={T.confirmarEnBloque.si(n)}
        textoCancelar={T.confirmarEnBloque.no}
        confirmarComo="secundario"
        cancelarComo="terciario"
        alConfirmar={() => void confirmar()}
        alCancelar={() => setDialogo(false)}
        alCerrarFoco={(e) => {
          e.preventDefault()
          // Con un lote en curso el botón está deshabilitado: el foco queda en el aviso de estado.
          ;(loteEnCurso.current ? avisoRef : botonRef).current?.focus()
        }}
      />}
      {grupo.respuestas.map((c) => (
        <TarjetaDeCorta key={c.respuestaId} corta={c} alGuardar={alGuardar} alQuitar={alQuitar} alCambiar={() => (enBloque ? marcarTocada(c.respuestaId) : alCambiar())} tarjetaRef={referenciar(c.respuestaId)} bloqueada={enLote} />
      ))}
    </section>
  )
}

/** BO3 · «Respuestas cortas para revisar»: la corrección de la IA con su motivo, y Bien / Mal / Parcial para cambiarla. CE3 · Agrupadas por pregunta. */
export function CortasParaRevisar({ inicial, disponible = true, tareaInicial }: { inicial: CortaParaRevisar[]; disponible?: boolean; /** EQD6.1 · La tarea con la que arranca; si no está en la lista, todas. */ tareaInicial?: string }) {
  const [cortas, setCortas] = useState(inicial)
  const [aviso, setAviso] = useState('')
  const [enLote, setEnLote] = useState(false)
  const avisoRef = useRef<HTMLParagraphElement>(null)
  const tarjetas = useRef(new Map<number, HTMLElement>())
  // EQC13.1 · Con «#cortas» el navegador busca la sección antes de que exista: se lleva al montar, si la persona no se movió.
  const seccion = useRef<HTMLElement>(null)
  const reducido = useReducedMotion()
  const yaLlevada = useRef(false)
  useEffect(() => {
    if (yaLlevada.current) return
    yaLlevada.current = true
    if (window.location.hash !== '#cortas') return
    if (window.scrollY > 0) {
      // Al recargar, el navegador restaura el desplazamiento a medias sobre el esqueleto: no es la persona. Se lleva solo si las
      // cortas quedaron más abajo de lo que se ve; si recargó en la mitad de la lista, se queda ahí.
      const recarga = (performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload'
      if (!recarga || (seccion.current?.getBoundingClientRect().top ?? 0) < window.innerHeight) return
    }
    seccion.current?.scrollIntoView?.({ block: 'start', behavior: reducido ? 'auto' : 'smooth' })
    // EQC13.3 · El teclado y el lector de pantalla siguen desde acá.
    seccion.current?.querySelector<HTMLElement>('#cortas-titulo')?.focus({ preventScroll: true })
  }, [reducido])
  // A dónde va el foco tras guardar una pendiente (su tarjeta se va a «Ya revisadas»): el botón de la siguiente pendiente, o el aviso «Listo».
  const foco = useRef<{ id: number | null } | null>(null)
  // EQD6.1 · El mismo criterio que las largas: si de lo elegido no hay nada, se ven todas.
  const [soloTarea, setSoloTarea] = useState(tareaInicial)
  const deLaTarea = cortas.filter((c) => String(c.assignmentId) === soloTarea)
  const visibles = deLaTarea.length > 0 ? deLaTarea : cortas
  const afuera = cortas.filter((c) => !visibles.includes(c))
  const pendientes = visibles.filter(esperaRevision)
  const revisadas = visibles.filter((c) => !esperaRevision(c))
  const gruposPendientes = agruparPorPregunta(pendientes)
  const gruposRevisadas = agruparPorPregunta(revisadas)
  // L17-a · Con el filtro por alumno: cuántas quedan (para el encabezado) y a dónde volver.
  const ficha = usePendientesDelAlumno()?.ficha
  useInformarPendientes('cortas', disponible ? pendientes.length : null)
  useContarALaVista('cortas', pendientes.length)
  // EQE3 · Las que esperaban al cargar y ya no: la larga del mismo alumno, al confirmarse, no las cuenta como pendientes.
  const cuentas = useCuentasDeCorrecciones()
  const anotarResueltas = cuentas?.anotarResueltas
  const [alCargar] = useState(inicial)
  useEffect(() => {
    if (!anotarResueltas) return
    const esperan = new Set(cortas.filter(esperaRevision).map((c) => c.respuestaId))
    const porAlumno = new Map<string, number>()
    for (const c of alCargar) {
      if (!esperaRevision(c) || esperan.has(c.respuestaId)) continue
      const clave = claveDelPendiente(c.alumnoId, c.assignmentId)
      porAlumno.set(clave, (porAlumno.get(clave) ?? 0) + 1)
    }
    anotarResueltas(porAlumno)
  }, [anotarResueltas, cortas, alCargar])
  // Siempre lo último: el cierre de `alConfirmarVarias` vive todo el lote.
  const cortasRef = useRef(cortas)
  useEffect(() => {
    cortasRef.current = cortas
  }, [cortas])

  useEffect(() => {
    if (!foco.current) return
    const { id } = foco.current
    foco.current = null
    // CE7a · Siempre algo visible y operable: «Estoy de acuerdo con la IA» o «Guardar revisión» de la siguiente, o el aviso «Listo».
    if (id === null) return avisoRef.current?.focus()
    const tarjeta = tarjetas.current.get(id)
    const destino = tarjeta?.querySelector<HTMLElement>('[data-de-acuerdo-con-la-ia]:not([disabled])') ?? tarjeta?.querySelector<HTMLElement>('[data-guardar-revision]')
    if (!destino) return avisoRef.current?.focus()
    destino.focus()
    // EQB40.3 · Al medio de la pantalla: el aviso «Listo», pegado arriba, no lo tapa. Sin animación.
    destino.scrollIntoView?.({ block: 'center' })
  }, [cortas])

  const referenciar = (id: number) => (el: HTMLElement | null) => {
    if (el) tarjetas.current.set(id, el)
    else tarjetas.current.delete(id)
  }

  const alGuardar: AlGuardar = (corta, valoracion, nota, puntaje, mensaje) => {
    if (esperaRevision(corta)) {
      const orden = gruposPendientes.flatMap((g) => g.respuestas)
      const k = orden.findIndex((c) => c.respuestaId === corta.respuestaId)
      const vecina = orden[k + 1] ?? orden[k - 1]
      foco.current = { id: vecina ? vecina.respuestaId : null }
    }
    const largas = cuentas?.largas.current.get(claveDelPendiente(corta.alumnoId, corta.assignmentId)) ?? 0
    setAviso(largas > 0 ? `${mensaje} ${T.faltanLargas(largas)}` : mensaje)
    setCortas((prev) =>
      prev.map((c) =>
        c.respuestaId === corta.respuestaId
          ? { ...c, estado: 'revisada' as const, correcta: valoracion !== 'mal', marca: { valoracion, nota, el: new Date().toISOString() }, puntaje }
          : c,
      ),
    )
  }
  const alCambiar = () => setAviso('')

  // EQB40.2 · La que sale porque su alumno ya no está: se dice arriba y el foco pasa a la siguiente pendiente.
  const mensajeDeQuitada = useRef('')
  const alQuitar: AlQuitar = (corta, mensaje, enElLote = false) => {
    if (enElLote) mensajeDeQuitada.current = mensaje
    else {
      const orden = gruposPendientes.flatMap((g) => g.respuestas)
      const k = orden.findIndex((c) => c.respuestaId === corta.respuestaId)
      const vecina = k < 0 ? undefined : (orden[k + 1] ?? orden[k - 1])
      foco.current = { id: vecina ? vecina.respuestaId : null }
    }
    setAviso(mensaje)
    setCortas((prev) => prev.filter((c) => c.respuestaId !== corta.respuestaId))
  }
  /** EQB40.2b · Cada lote empieza limpio: si el anterior se cortó, lo suyo no se arrastra. */
  const alEmpezarLote = () => {
    mensajeDeQuitada.current = ''
    delLote.current.clear()
    setEnLote(true)
  }
  // EQB40.2b · Si la quitada fue la última, no hubo `ultima`: cuántas se confirmaron se dice acá, junto con eso.
  const alTerminarConQuitadas = (confirmadas: number) => {
    if (confirmadas > 0) setAviso(`${T.confirmadasTodas(confirmadas)} ${mensajeDeQuitada.current}`)
    mensajeDeQuitada.current = ''
    delLote.current.clear()
    avisoRef.current?.focus()
  }

  // CP3 · Las ya confirmadas del lote en curso: el foco final no puede caer en una que ya se fue a «Ya revisadas».
  const delLote = useRef(new Set<number>())
  const alConfirmarVarias: AlConfirmarVarias = ({ corta, valoracion, ultima, total }) => {
    delLote.current.add(corta.respuestaId)
    if (ultima) {
      const actuales = agruparPorPregunta(cortasRef.current.filter((c) => esperaRevision(c) && (deLaTarea.length === 0 || String(c.assignmentId) === soloTarea)))
      const siguiente = actuales.flatMap((g) => g.respuestas).find((c) => !delLote.current.has(c.respuestaId))
      foco.current = { id: siguiente ? siguiente.respuestaId : null }
      delLote.current.clear()
      setAviso(`${T.confirmadasTodas(total)} ${mensajeDeQuitada.current}`.trim())
    }
    setCortas((prev) =>
      prev.map((c) =>
        c.respuestaId === corta.respuestaId
          ? { ...c, estado: 'revisada' as const, correcta: valoracion !== 'mal', marca: { valoracion, nota: null, el: new Date().toISOString() }, puntaje: valoracion === 'parcial' ? PUNTAJE_PARCIAL : undefined }
          : c,
      ),
    )
  }

  return (
    <section ref={seccion} id="cortas" aria-labelledby="cortas-titulo" aria-busy={enLote} className={cn('flex scroll-mt-20 flex-col gap-4', MARGEN_LATERAL_DEL_REPORTE_CELULAR)}>
      <header className="flex flex-col gap-1">
        <h2 id="cortas-titulo" tabIndex={-1} className="titulo-l text-texto">
          {T.titulo}
        </h2>
        <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
        {disponible && pendientes.length > 0 && <p className="nota font-semibold text-texto">{T.cuenta(pendientes.length)}</p>}
      </header>
      {/* Siempre montada: el aviso de «Listo» sobrevive a la tarjeta que se va a «Ya revisadas».
          EQB39.3 · Pegada bajo la barra: se ve aunque se haya guardado mucho más abajo. Sin animación. */}
      <p ref={avisoRef} tabIndex={-1} role="status" className="cuerpo-s sticky top-[var(--alto-barra,60px)] z-20 rounded-md border border-accion-tenue-borde bg-accion-tenue px-3 py-2 font-semibold text-texto empty:sr-only" data-aviso-de-revision="">
        {disponible ? aviso : ''}
      </p>
      {ficha && aviso && pendientes.length === 0 && <VolverALaFicha href={ficha.href} alumno={ficha.nombre} />}
      {disponible && afuera.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1" data-filtro-de-cortas="">
          <p className="nota text-texto-suave">
            {T.soloTarea(visibles[0].tarea)} {ENSAYO.correcciones.filtro.afuera(afuera.filter(esperaRevision).length)}
          </p>
          <Boton
            variante="secundario"
            className="min-h-11"
            onClick={() => {
              setSoloTarea(undefined)
              // El botón se va: el foco sigue en el título de la sección.
              seccion.current?.querySelector<HTMLElement>('#cortas-titulo')?.focus()
            }}
          >
            {T.verTodas}
          </Boton>
        </div>
      )}
      {!disponible ? (
        <p className="cuerpo-s text-texto-suave">{T.noDisponible}</p>
      ) : cortas.length === 0 ? (
        <EstadoVacio titulo={T.vacio.titulo} detalle={T.vacio.detalle} nivel="h3" />
      ) : (
        <>
          {pendientes.length === 0 && <p className="cuerpo-s text-texto-suave">{T.sinPendientes}</p>}
          {gruposPendientes.map((g) => (
            <GrupoDePregunta key={g.clave} grupo={g} alGuardar={alGuardar} alQuitar={alQuitar} alTerminarConQuitadas={alTerminarConQuitadas} alCambiar={alCambiar} referenciar={referenciar} alConfirmarVarias={alConfirmarVarias} enBloque enLote={enLote} alEmpezarLote={alEmpezarLote} alTerminarLote={() => setEnLote(false)} />
          ))}
          {revisadas.length > 0 && (
            <details className="group rounded-md border border-borde bg-superficie-tarjeta p-3" data-ya-revisadas="">
              <summary className="cuerpo-s flex min-h-11 cursor-pointer items-center justify-between gap-2 font-semibold text-texto">
                {T.yaRevisadas(revisadas.length)}
                <ChevronDown aria-hidden="true" className="size-5 shrink-0 motion-safe:transition-transform group-open:rotate-180" />
              </summary>
              <div className="mt-3 flex flex-col gap-6">
                {gruposRevisadas.map((g) => (
                  <GrupoDePregunta key={g.clave} grupo={g} alGuardar={alGuardar} alQuitar={alQuitar} alCambiar={alCambiar} referenciar={referenciar} enLote={enLote} />
                ))}
              </div>
            </details>
          )}
        </>
      )}
    </section>
  )
}
