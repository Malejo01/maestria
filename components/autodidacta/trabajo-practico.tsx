'use client'

import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { useEffect, useRef, useState, type MutableRefObject } from 'react'
import { Boton } from '@/components/sistema/boton'
import { ProgresoTrasPractica } from '@/components/autodidacta/mensaje-de-progreso'
import { Cargando } from '@/components/sistema/cargando'
import { Insignia } from '@/components/sistema/insignia'
import { EssayInput } from '@/components/quiz-answer-inputs/essay-input'
import { NavegacionDeConsignas } from '@/components/autodidacta/navegacion-de-consignas'
import { armarBorrador, claveDelBorrador, contarPalabras, estadoDeConsigna, leerBorrador, MINIMO_PALABRAS } from '@/lib/borrador-tp'
import { pedirJson } from '@/lib/pedir-json'
import { useEsperaLarga } from '@/hooks/use-espera-larga'
import { useViewerId } from '@/hooks/use-viewer-id'
import { almacenDelNavegador } from '@/lib/borrador-cuestionario'
import { armarBorradorDelTP, descartarBorradorDelTP, guardarBorradorDelTP, marcarSalidaDelTP, type BorradorDelTP } from '@/lib/borrador-del-trabajo-practico'
import { AUTODIDACTA, CARGANDO, ERRORES, TRABAJO_PRACTICO as T } from '@/lib/textos'
import { MINIMO_RESPUESTA, type Consigna, type CorreccionDeConsigna, type TipoDeTrabajo } from '@/lib/trabajo-practico'
import type { EssayQuestion } from '@/lib/types'
import { CODIGO_SESION_VENCIDA, errorParaMostrar } from '@/lib/sesion-vencida'

/**
 * Tanda BI · BI3 — El trabajo práctico de una materia personal.
 *
 * Arma las consignas al abrirse (eso cuenta como una práctica del pase), muestra un campo por
 * consigna, corrige al entregar y devuelve, por consigna, qué estuvo bien, qué faltó, una
 * sugerencia y el nivel. Sin nota. Al terminar llama a `alTerminar`: la página relee el progreso.
 *
 * Lo monta quien elige «Trabajo práctico» (BI1): `<TrabajoPractico materia={{id, nombre}} temas={[...]} alTerminar={...} />`.
 */
export interface TrabajoPracticoProps {
  materia: { id: number; nombre?: string }
  temas: string[]
  /** BK2: el tipo de trabajo elegido; sin él, el de siempre (variado). */
  tipoDeTrabajo?: TipoDeTrabajo
  /** BV5: en modo portal, un segundo botón al terminar para volver a elegir materia en la portada del instituto. */
  elegirOtra?: { href: string; texto: string }
  alTerminar: () => void
  /** CM1: un trabajo práctico empezado y guardado en el dispositivo. Si viene, abre directo en «respondiendo» y no pide `generar`. */
  borrador?: BorradorDelTP
}

type Etapa = 'armando' | 'respondiendo' | 'corrigiendo' | 'devolucion' | 'error'

/** C488 · Sin red se dice la misma frase que en el cuestionario. */
const enUnaSolaFrase = (error: string | null) => (error === ERRORES.sinConexion ? AUTODIDACTA.sinRed : error)

/**
 * C489 · «Probar de nuevo» solo cuando seguro que no se cobró. `pedirJson` no expone el status: sin respuesta del servidor el error
 * es el de «sin conexión», y ahí solo es seguro si el dispositivo ya estaba sin red al pedir (con el pedido en vuelo, el servidor
 * pudo terminar y contar la práctica). Si contestó, se reintenta salvo el 402 (`pase`) y el 401 (sesión vencida o nadie adentro).
 */
function sePuedeReintentarElArmado(falla: { error: string; codigo?: string }, sinRedAlPedir: boolean): boolean {
  if (falla.error === ERRORES.sinConexion) return sinRedAlPedir
  return falla.codigo !== 'pase' && falla.codigo !== CODIGO_SESION_VENCIDA && falla.error !== T.necesitasEntrar
}

const comoPregunta = (c: Consigna): EssayQuestion => ({
  id: c.id,
  type: 'essay',
  topic: c.tema,
  topicName: c.tema,
  question: c.enunciado,
  explanation: '',
  rubrica: c.criterios.map((criterio) => ({ criterio })),
})

/**
 * BV10 · El trabajo práctico va en el mismo contenedor angosto que la pantalla de la materia, con un «Volver a la materia» arriba
 * (para todos: cuenta e invitado del portal).
 */
export function TrabajoPractico(props: TrabajoPracticoProps) {
  const [estado, setEstado] = useState({ ocupado: true })
  // CQ3 (D5): salir guarda el borrador (7 días en este dispositivo) y sale sin diálogo: no se pierde nada. «Empezar de nuevo» es el que descarta.
  const guardarAhoraRef = useRef<(() => void) | null>(null)
  function salir() {
    guardarAhoraRef.current?.()
    props.alTerminar()
  }
  return (
    <div className="mx-auto max-w-xl space-y-6 py-6" data-trabajo-practico>
      <Boton variante="secundario" disabled={estado.ocupado} onClick={salir}>
        <ArrowLeft className="size-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} /> {T.volverALaMateria}
      </Boton>
      <TrabajoPracticoContenido {...props} alCambiar={setEstado} guardarAhoraRef={guardarAhoraRef} />
    </div>
  )
}

function TrabajoPracticoContenido({ materia, temas, tipoDeTrabajo, elegirOtra, alTerminar, borrador, alCambiar, guardarAhoraRef }: TrabajoPracticoProps & { alCambiar: (e: { ocupado: boolean }) => void; guardarAhoraRef: MutableRefObject<(() => void) | null> }) {
  const [etapa, setEtapa] = useState<Etapa>(borrador ? 'respondiendo' : 'armando')
  const [consignas, setConsignas] = useState<Consigna[]>(borrador?.consignas ?? [])
  const [textos, setTextos] = useState<Record<string, string>>(borrador?.textos ?? {})
  const [firmadas, setFirmadas] = useState<{ firma: string; emitidoEn: number } | null>(borrador ? { firma: borrador.firma, emitidoEn: borrador.emitidoEn } : null)
  const viewerId = useViewerId()
  const [correcciones, setCorrecciones] = useState<CorreccionDeConsigna[]>([])
  const [error, setError] = useState<string | null>(null)
  // BW5: la consigna que se ve, las que faltaron al intentar entregar, el borrador y el foco pendiente.
  // Al seguir un trabajo empezado (CV2) se abre en la primera consigna sin terminar (o en la primera si están todas) y el foco va a su campo.
  const primeraSinTerminar = borrador ? Math.max(0, borrador.consignas.findIndex((c) => (borrador.textos[c.id] ?? '').trim().length < MINIMO_RESPUESTA)) : 0
  const [actual, setActual] = useState(primeraSinTerminar)
  const [marcadas, setMarcadas] = useState<ReadonlySet<number>>(new Set())
  const [guardadoEn, setGuardadoEn] = useState<number | null>(null)
  const [ahora, setAhora] = useState(0)
  const [recuperado, setRecuperado] = useState(Boolean(borrador))
  const enfocar = useRef<number | null>(borrador ? primeraSinTerminar : null)
  const panel = useRef<HTMLDivElement>(null)
  const clave = claveDelBorrador(materia.id, tipoDeTrabajo, temas)
  // LS118c · «Armando…» se escribe recién cuando la región viva ya está montada (vacía en el primer dibujo). Es de mejor esfuerzo: la región y el texto llegan casi en el mismo
  // momento y no hay garantía de que se anuncie; naciendo ya con su texto, seguro no se anunciaría. No se agrega ningún retraso.
  const [montado, setMontado] = useState(false)
  // Abrir el trabajo gasta una práctica: una sola vez, aunque React monte dos veces.
  // LS368: «puede tardar un momento» solo si la corrección ya lleva unos segundos (el hook va antes de los `return` tempranos).
  const esperaLarga = useEsperaLarga(etapa === 'corrigiendo')
  // CM1: con un borrador no se pide `generar`: ya se contó la práctica y ya hay consignas firmadas.
  const pedido = useRef(Boolean(borrador))
  const encabezado = useRef<HTMLHeadingElement>(null)
  const aviso = useRef<HTMLParagraphElement>(null)
  // C485: «Probar de nuevo» es solo para un armado que falló (con la firma ya entregada, volver a armar contaría otra práctica).
  const [sePuedeReintentar, setSePuedeReintentar] = useState(false)
  const reintento = useRef(false)
  const armandoAviso = useRef<HTMLDivElement>(null)

  const url = `/api/autodidacta/${materia.id}/trabajo-practico`
  const post = (cuerpo: object) => pedirJson<{ consignas?: Consigna[]; firma?: string; emitidoEn?: number; correcciones?: CorreccionDeConsigna[] }>(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })

  // La ruta cuenta la práctica recién con las consignas armadas, así que una falla que contesta el servidor no contó ninguna. No cubre
  // la respuesta perdida (contó y no llegó): ahí no se ofrece reintentar (C489).
  function armar() {
    const sinRedAlPedir = navigator.onLine === false
    void post({ accion: 'generar', temas, ...(tipoDeTrabajo && tipoDeTrabajo !== 'variado' ? { tipoDeTrabajo } : {}) }).then((res) => {
      if ('error' in res || !res.data.consignas) {
        // '' = la sesión venció: lo dice la franja global y acá no se pinta un segundo alerta.
        setError('error' in res ? (enUnaSolaFrase(errorParaMostrar(res)) ?? '') : T.noSePudoArmar)
        // Un 200 sin consignas (cuerpo cortado) ya se contó.
        setSePuedeReintentar('error' in res && sePuedeReintentarElArmado(res, sinRedAlPedir))
        setEtapa('error')
        return
      }
      setConsignas(res.data.consignas)
      setFirmadas({ firma: String(res.data.firma ?? ''), emitidoEn: Number(res.data.emitidoEn ?? 0) })
      setEtapa('respondiendo')
    })
  }

  function probarDeNuevo() {
    reintento.current = true
    setError(null)
    setSePuedeReintentar(false)
    setEtapa('armando')
    armar()
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- marca «ya se montó» para que el aviso de «armando» entre a una región que ya existía
    setMontado(true)
  }, [])

  useEffect(() => {
    if (pedido.current) return
    pedido.current = true
    // BW5: sin sesión (el borrador de CM1 va por `borrador` y por persona), un borrador vigente del navegador se sigue sin armar consignas nuevas (no gasta otra práctica).
    const delNavegador = viewerId ? null : leerBorrador(almacenDelNavegador(), clave, Date.now())
    if (delNavegador) {
      // Se aplica en la microtarea siguiente (el borrador se leyó del almacenamiento del navegador, que el servidor no tiene).
      void Promise.resolve().then(() => {
        setConsignas(delNavegador.consignas)
        setTextos(delNavegador.textos)
        setFirmadas({ firma: delNavegador.firma, emitidoEn: delNavegador.emitidoEn })
        setRecuperado(true)
        setEtapa('respondiendo')
      })
      return
    }
    armar()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intencional: el pedido de «generar» sale una sola vez al montar (lo guarda `pedido`); `armar` usa los `temas` y el `tipoDeTrabajo` de ese primer dibujo
  }, [])

  // El foco acompaña el cambio de pantalla: a la devolución, o al error si falló.
  useEffect(() => {
    if (etapa === 'devolucion') encabezado.current?.focus()
    // C485: el botón «Probar de nuevo» desaparece al tocarlo: el foco va al aviso de espera y después al trabajo.
    if (etapa === 'armando' && reintento.current) armandoAviso.current?.focus()
    if (etapa === 'respondiendo' && reintento.current) {
      reintento.current = false
      encabezado.current?.focus()
    }
  }, [etapa])
  useEffect(() => {
    if (error) aviso.current?.focus()
  }, [error])

  // Quien envuelve necesita saber si se está generando o corrigiendo (no se puede salir).
  const ocupado = etapa === 'armando' || etapa === 'corrigiendo'
  useEffect(() => {
    alCambiar({ ocupado })
  }, [alCambiar, ocupado])

  // CM1 · Se guarda en cada cambio de texto; la firma guardada es la de siempre, así que al entregar corrige igual. Con sesión va el borrador por persona
  // (CQ3, 7 días); sin ella (BW5) el del navegador, por materia, tipo y temas. `mostrar` es el «Guardar borrador» a mano: avisa que quedó guardado.
  function guardar(siguientes: Record<string, string>, mostrar = false) {
    if (!firmadas || consignas.length === 0) return
    const instante = new Date()
    const t = instante.getTime()
    if (viewerId) {
      guardarBorradorDelTP(almacenDelNavegador(), viewerId, armarBorradorDelTP({ programId: materia.id, temas: borrador?.temas ?? temas, tipoDeTrabajo: borrador?.tipoDeTrabajo ?? tipoDeTrabajo, consignas, firma: firmadas.firma, emitidoEn: firmadas.emitidoEn, textos: siguientes }, { ahora: instante }))
    } else {
      try {
        almacenDelNavegador()?.setItem(clave, JSON.stringify(armarBorrador({ consignas, textos: siguientes, firma: firmadas.firma, emitidoEn: firmadas.emitidoEn, ahora: t })))
      } catch {
        /* sin almacenamiento o sin lugar: el trabajo sigue en pantalla */
      }
    }
    if (mostrar) {
      setGuardadoEn(t)
      setAhora(t)
    }
  }
  function escribir(consignaId: string, texto: string) {
    const siguientes = { ...textos, [consignaId]: texto }
    setTextos(siguientes)
    guardar(siguientes)
  }
  // CQ3: «Volver a la materia» guarda lo que haya (también un trabajo recién armado y sin escribir: ya se contó la práctica). Solo mientras se responde.
  useEffect(() => {
    guardarAhoraRef.current = () => {
      if (etapa !== 'respondiendo') return
      guardar(textos)
      // CQ7a (P1-3): la materia, al abrirse enseguida, muestra una tarjeta en lugar de la capa a pantalla completa.
      if (viewerId && firmadas) marcarSalidaDelTP(window.sessionStorage, viewerId, materia.id)
    }
    return () => {
      guardarAhoraRef.current = null
    }
  })

  const estados = consignas.map((c) => estadoDeConsigna(textos[c.id] ?? '', MINIMO_RESPUESTA))
  const faltan = estados.flatMap((e, i) => (e === 'lista' ? [] : [i]))

  useEffect(() => {
    if (guardadoEn === null) return
    const id = window.setInterval(() => setAhora(Date.now()), 30_000)
    return () => window.clearInterval(id)
  }, [guardadoEn])
  // Al marcar lo que falta, el foco va al campo de la primera (ya visible en este dibujo).
  useEffect(() => {
    if (enfocar.current === null) return
    panel.current?.querySelector<HTMLTextAreaElement>(`[data-consigna-campo="${enfocar.current}"] textarea`)?.focus()
    enfocar.current = null
  }, [actual, marcadas])

  function intentarEntrega() {
    if (faltan.length > 0) {
      setMarcadas(new Set(faltan))
      setActual(faltan[0])
      enfocar.current = faltan[0]
      return
    }
    setMarcadas(new Set())
    void entregar()
  }

  async function entregar() {
    setError(null)
    setEtapa('corrigiendo')
    const res = await post({ accion: 'corregir', consignas, respuestas: consignas.map((c) => ({ consignaId: c.id, texto: textos[c.id] ?? '' })), ...firmadas })
    // CQ3 (D5): la firma ya se entregó (otra pestaña o un doble envío): no hay nada que reintentar y el borrador ya no sirve.
    if ('error' in res && res.codigo === 'ya_entregado') {
      if (viewerId) descartarBorradorDelTP(almacenDelNavegador(), viewerId, materia.id)
      setError(T.yaEntregado)
      setEtapa('error')
      return
    }
    if ('error' in res || !res.data.correcciones) {
      // Las respuestas se conservan: puede reintentar.
      setError('error' in res ? enUnaSolaFrase(errorParaMostrar(res)) : T.noSePudoCorregir)
      setEtapa('respondiendo')
      return
    }
    // CM1: llegó la devolución: el borrador ya no hace falta (si la corrección falla, queda guardado). También el de BW5 (sin sesión).
    if (viewerId) descartarBorradorDelTP(almacenDelNavegador(), viewerId, materia.id)
    try {
      window.localStorage.removeItem(clave)
    } catch {
      /* nada que borrar */
    }
    setCorrecciones(res.data.correcciones)
    setEtapa('devolucion')
  }

  if (etapa === 'armando') {
    return (
      <div role="status" data-aviso-armando ref={armandoAviso} tabIndex={-1} className="scroll-mt-24">
        {montado && (
          <p className="cuerpo flex items-center gap-2 text-texto">
            <Cargando /> {T.armando}
          </p>
        )}
      </div>
    )
  }

  if (etapa === 'error') {
    return (
      <div className="space-y-3">
        <h1 className="titulo-m text-texto">{T.errorTitulo}</h1>
        {/* error === '' es la marca de «la sesión venció»: la franja global ya lo dice y acá no va un segundo alerta (null = sin error).
            CQ7a (P1-1): `scroll-mt-24` para que la cabecera fija no tape el aviso cuando recibe el foco. */}
        {error !== '' && <p ref={aviso} tabIndex={-1} role="alert" className="cuerpo scroll-mt-24 text-texto">{error ?? T.noSePudoArmar}</p>}
        {/* C485 · Para volver está el botón de arriba. */}
        {sePuedeReintentar && <Boton onClick={probarDeNuevo}>{T.probarDeNuevo}</Boton>}
      </div>
    )
  }

  if (etapa === 'devolucion') {
    const conteo = { logrado: 0, en_proceso: 0, inicial: 0 }
    for (const c of consignas) {
      const d = correcciones.find((x) => x.consignaId === c.id)
      if (d) conteo[d.nivel] += 1
    }
    // Sin ninguna corrección que coincida con una consigna, el texto es '' y no se dibuja un párrafo vacío.
    const resumen = T.resumen(conteo)
    return (
      <section className="space-y-4" aria-labelledby="tp-devolucion">
        <div>
          <h1 id="tp-devolucion" ref={encabezado} tabIndex={-1} className="titulo-m text-texto">{T.devolucionTitulo}</h1>
          <p className="nota text-texto-suave">{T.devolucionDetalle}</p>
          <p role="status" className="nota text-texto-suave">{T.guardado}</p>
        </div>
        {/* BK5d · Lo primero: cuántas salieron en cada nivel y qué sigue (lo que se movió y «Volver a mi plan»). */}
        {resumen && <p className="cuerpo font-semibold text-texto" data-resumen-del-tp>{resumen}</p>}
        {/* BK4: qué se movió con este trabajo y qué conviene ahora (el resultado ya se guardó al corregir). */}
        <ProgresoTrasPractica materiaId={materia.id} irA={(destino) => window.location.assign(destino) /* recarga: la materia vuelve a leerse con este trabajo ya guardado */} />
        <Boton onClick={alTerminar}>{T.volver}</Boton>
        {elegirOtra && (
          <Boton asChild variante="secundario">
            <Link href={elegirOtra.href}>{elegirOtra.texto}</Link>
          </Boton>
        )}
        {consignas.map((c, i) => {
          const d = correcciones.find((x) => x.consignaId === c.id)
          if (!d) return null
          return (
            <article key={c.id} className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-consigna={c.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="nota text-texto-suave">{T.consigna(i + 1, consignas.length)} · {T.tema(c.tema)}</p>
                <Insignia tono={d.nivel === 'logrado' ? 'accion' : 'neutro'}>{T.nivelDe(T.nivel[d.nivel])}</Insignia>
              </div>
              {c.tipo === 'comentario' && <p className="nota text-texto-suave">{T.fragmentoInventado}</p>}
              <details className="group">
                <summary className="cuerpo-s min-h-11 cursor-pointer py-2 font-semibold text-accion">{T.verLaConsigna}</summary>
                <p className="cuerpo pt-1 text-texto">{c.enunciado}</p>
              </details>
              {d.bien && <p className="cuerpo-s text-texto"><strong>{T.bien}. </strong>{d.bien}</p>}
              {d.falto && <p className="cuerpo-s text-texto"><strong>{T.falto}. </strong>{d.falto}</p>}
              {d.sugerencia && <p className="cuerpo-s text-texto"><strong>{T.sugerencia}. </strong>{d.sugerencia}</p>}
            </article>
          )
        })}
      </section>
    )
  }

  const corrigiendo = etapa === 'corrigiendo'
  return (
    <section className="space-y-4" aria-labelledby="tp-titulo" aria-busy={corrigiendo}>
      <div>
        <h1 id="tp-titulo" ref={encabezado} tabIndex={-1} className="titulo-m scroll-mt-24 text-texto">{T.titulo}</h1>
        <p className="nota text-texto-suave">{T.intro(consignas.length)}</p>
        {!corrigiendo && <p className="nota mt-2 text-texto" data-testid="tp-autoguardado">{T.autoguardado}</p>}
      </div>
      {/* LS118c · La región viva está siempre montada y «Corrigiendo…» entra adentro: una región que nace con su texto no se anuncia.
          CQ7a (P1-2): va arriba, debajo del aviso de autoguardado: abajo quedaba 900 px fuera de la vista durante una espera de hasta 20 s.
          `empty:sr-only` la saca del flujo mientras no tiene texto: en un `space-y` un hijo vacío sumaría su margen y correría lo de abajo. */}
      <div role="status" className="empty:sr-only" data-aviso-corrigiendo>
        {corrigiendo && (
          <p className="cuerpo flex items-center gap-2 text-texto">
            <Cargando /> {esperaLarga ? T.corrigiendo : CARGANDO.corrigiendoTrabajo}
          </p>
        )}
      </div>
      {recuperado && <p className="nota text-texto-suave" data-borrador-recuperado>{T.borradorRecuperado}</p>}
      <NavegacionDeConsignas estados={estados} actual={actual} marcadas={marcadas} alIr={setActual} />
      <div ref={panel}>
        {consignas.map((c, i) => (
          <div key={c.id} className="space-y-2" hidden={i !== actual} data-consigna-campo={i}>
            <p className="nota text-texto-suave">{T.consigna(i + 1, consignas.length)} · {T.tema(c.tema)}</p>
            <p className="cuerpo text-texto">{c.enunciado}</p>
            <EssayInput question={comoPregunta(c)} value={textos[c.id] ?? ''} submitted={false} disabled={corrigiendo} etiqueta={`${T.consigna(i + 1, consignas.length)}: ${T.tuRespuesta}`} onChange={(v) => escribir(c.id, v)} />
            <p className="nota text-texto-suave" data-minimo>{T.minimo(MINIMO_PALABRAS, contarPalabras(textos[c.id] ?? ''))}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Boton variante="secundario" disabled={actual === 0 || corrigiendo} onClick={() => setActual(actual - 1)}>{T.anterior}</Boton>
        <Boton variante="secundario" disabled={actual >= consignas.length - 1 || corrigiendo} onClick={() => setActual(actual + 1)}>{T.siguiente}</Boton>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Boton variante="secundario" disabled={corrigiendo} onClick={() => guardar(textos, true)}>{T.guardarBorrador}</Boton>
        <p role="status" className="nota text-texto-suave" data-guardado>
          {guardadoEn !== null && (ahora - guardadoEn < 60_000 ? T.guardadoRecien : T.guardadoHace(Math.floor((ahora - guardadoEn) / 60_000)))}
        </p>
      </div>
      {error && <p ref={aviso} tabIndex={-1} role="alert" className="cuerpo-s scroll-mt-24 text-texto">{error}</p>}
      {!corrigiendo && (
        <div className="space-y-2">
          <Boton onClick={intentarEntrega}>{T.entregar}</Boton>
          {marcadas.size > 0 && faltan.some((i) => marcadas.has(i)) && (
            <p role="alert" className="nota text-texto" data-faltan>{T.faltanConsignas(faltan.filter((i) => marcadas.has(i)).map((i) => i + 1))}</p>
          )}
        </div>
      )}
    </section>
  )
}
