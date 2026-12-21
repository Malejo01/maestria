'use client'

import Link from 'next/link'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { ArrowLeft } from 'lucide-react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { ProgresoTrasPractica } from '@/components/autodidacta/mensaje-de-progreso'
import { Cargando } from '@/components/sistema/cargando'
import { Insignia } from '@/components/sistema/insignia'
import { EssayInput } from '@/components/quiz-answer-inputs/essay-input'
import { NavegacionDeConsignas } from '@/components/autodidacta/navegacion-de-consignas'
import { almacenDelNavegador } from '@/lib/almacen-local'
import { armarBorrador, claveDelBorrador, contarPalabras, estadoDeConsigna, leerBorrador, MINIMO_PALABRAS } from '@/lib/borrador-tp'
import { pedirJson } from '@/lib/pedir-json'
import { useEsperaLarga } from '@/hooks/use-espera-larga'
import { CARGANDO, TRABAJO_PRACTICO as T } from '@/lib/textos'

const P = T
import { MINIMO_RESPUESTA, type Consigna, type CorreccionDeConsigna, type TipoDeTrabajo } from '@/lib/trabajo-practico'
import type { EssayQuestion } from '@/lib/types'
import { errorParaMostrar } from '@/lib/sesion-vencida'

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
}

type Etapa = 'armando' | 'respondiendo' | 'corrigiendo' | 'devolucion' | 'error'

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
  const [estado, setEstado] = useState({ ocupado: true, hayTexto: false })
  const [confirmando, setConfirmando] = useState(false)
  // Salir descarta lo escrito: con texto en las respuestas se pide confirmación; sin él, se sale directo.
  // Salir sin entregar: el borrador queda en el navegador (el aviso lo dice).
  function salir() {
    if (estado.hayTexto) setConfirmando(true)
    else props.alTerminar()
  }
  return (
    <div className="mx-auto max-w-xl space-y-6 py-6" data-trabajo-practico>
      <Boton variante="secundario" disabled={estado.ocupado} onClick={salir}>
        <ArrowLeft className="size-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} /> {T.volverALaMateria}
      </Boton>
      <TrabajoPracticoContenido {...props} alCambiar={setEstado} />
      <ConfirmarAccion
        abierto={confirmando}
        titulo={T.salirTitulo(props.materia.nombre)}
        detalle={T.salirDetalle}
        textoConfirmar={T.salirConfirmar}
        textoCancelar={T.salirCancelar}
        alConfirmar={() => {
          setConfirmando(false)
          props.alTerminar()
        }}
        alCancelar={() => setConfirmando(false)}
      />
    </div>
  )
}

function TrabajoPracticoContenido({ materia, temas, tipoDeTrabajo, elegirOtra, alTerminar, alCambiar }: TrabajoPracticoProps & { alCambiar: (e: { ocupado: boolean; hayTexto: boolean }) => void }) {
  const [etapa, setEtapa] = useState<Etapa>('armando')
  const [consignas, setConsignas] = useState<Consigna[]>([])
  const [textos, setTextos] = useState<Record<string, string>>({})
  const [firmadas, setFirmadas] = useState<{ firma: string; emitidoEn: number } | null>(null)
  const [correcciones, setCorrecciones] = useState<CorreccionDeConsigna[]>([])
  const [error, setError] = useState<string | null>(null)
  // BW5: la consigna que se ve, las que faltaron al intentar entregar, el borrador y el foco pendiente.
  const [actual, setActual] = useState(0)
  const [marcadas, setMarcadas] = useState<ReadonlySet<number>>(new Set())
  const [guardadoEn, setGuardadoEn] = useState<number | null>(null)
  const [ahora, setAhora] = useState(0)
  const [recuperado, setRecuperado] = useState(false)
  const enfocar = useRef<number | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const clave = claveDelBorrador(materia.id, tipoDeTrabajo, temas)
  // LS118c · «Armando…» se escribe recién cuando la región viva ya está montada (vacía en el primer dibujo). Es de mejor esfuerzo: la región y el texto llegan casi en el mismo
  // momento y no hay garantía de que se anuncie; naciendo ya con su texto, seguro no se anunciaría. No se agrega ningún retraso.
  const [montado, setMontado] = useState(false)
  // Abrir el trabajo gasta una práctica: una sola vez, aunque React monte dos veces.
  // LS368: «puede tardar un momento» solo si la corrección ya lleva unos segundos (el hook va antes de los `return` tempranos).
  const esperaLarga = useEsperaLarga(etapa === 'corrigiendo')
  const pedido = useRef(false)
  const encabezado = useRef<HTMLHeadingElement>(null)
  const aviso = useRef<HTMLParagraphElement>(null)

  const url = `/api/autodidacta/${materia.id}/trabajo-practico`
  const post = (cuerpo: object) => pedirJson<{ consignas?: Consigna[]; firma?: string; emitidoEn?: number; correcciones?: CorreccionDeConsigna[] }>(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- marca «ya se montó» para que el aviso de «armando» entre a una región que ya existía
    setMontado(true)
  }, [])

  useEffect(() => {
    if (pedido.current) return
    pedido.current = true
    // BW5: con un borrador vigente se sigue donde estaba, sin armar consignas nuevas (no gasta otra práctica).
    const borrador = leerBorrador(almacenDelNavegador(), clave, Date.now())
    if (borrador) {
      // Se aplica en la microtarea siguiente (el borrador se leyó del almacenamiento del navegador, que el servidor no tiene).
      void Promise.resolve().then(() => {
        setConsignas(borrador.consignas)
        setTextos(borrador.textos)
        setFirmadas({ firma: borrador.firma, emitidoEn: borrador.emitidoEn })
        setRecuperado(true)
        setEtapa('respondiendo')
      })
      return
    }
    void post({ accion: 'generar', temas, ...(tipoDeTrabajo && tipoDeTrabajo !== 'variado' ? { tipoDeTrabajo } : {}) }).then((res) => {
      if ('error' in res || !res.data.consignas) {
        // '' = la sesión venció: lo dice la franja global y acá no se pinta un segundo alerta.
        setError('error' in res ? (errorParaMostrar(res) ?? '') : T.noSePudoArmar)
        setEtapa('error')
        return
      }
      setConsignas(res.data.consignas)
      setFirmadas({ firma: String(res.data.firma ?? ''), emitidoEn: Number(res.data.emitidoEn ?? 0) })
      setEtapa('respondiendo')
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intencional: el pedido de «generar» sale una sola vez al montar (lo guarda `pedido`); `post`, `temas` y `tipoDeTrabajo` son los de ese primer dibujo
  }, [])

  // El foco acompaña el cambio de pantalla: a la devolución, o al error si falló.
  useEffect(() => {
    if (etapa === 'devolucion') encabezado.current?.focus()
  }, [etapa])
  useEffect(() => {
    if (error) aviso.current?.focus()
  }, [error])

  // Quien envuelve necesita saber si se está generando o corrigiendo (no se puede salir) y si hay texto escrito (se pide confirmar).
  const hayTexto = etapa === 'respondiendo' && Object.values(textos).some((t) => t.trim() !== '')
  const ocupado = etapa === 'armando' || etapa === 'corrigiendo'
  useEffect(() => {
    alCambiar({ ocupado, hayTexto })
  }, [alCambiar, ocupado, hayTexto])

  const estados = consignas.map((c) => estadoDeConsigna(textos[c.id] ?? '', MINIMO_RESPUESTA))
  const faltan = estados.flatMap((e, i) => (e === 'lista' ? [] : [i]))

  // BW5 · El borrador va al navegador: a mano con «Guardar borrador» y solo, un momento después de dejar de escribir.
  const guardar = useCallback(
    (mostrar: boolean) => {
      if (!firmadas || consignas.length === 0) return
      const t = Date.now()
      try {
        almacenDelNavegador()?.setItem(clave, JSON.stringify(armarBorrador({ consignas, textos, firma: firmadas.firma, emitidoEn: firmadas.emitidoEn, ahora: t })))
        if (mostrar) {
          setGuardadoEn(t)
          setAhora(t)
        }
      } catch {
        /* sin almacenamiento o sin lugar: el trabajo sigue en pantalla */
      }
    },
    [clave, consignas, firmadas, textos],
  )
  useEffect(() => {
    if (etapa !== 'respondiendo') return
    const id = window.setTimeout(() => guardar(false), 800)
    return () => window.clearTimeout(id)
  }, [etapa, guardar])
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
    if ('error' in res || !res.data.correcciones) {
      // Las respuestas se conservan: puede reintentar.
      setError('error' in res ? errorParaMostrar(res) : T.noSePudoCorregir)
      setEtapa('respondiendo')
      return
    }
    try {
      almacenDelNavegador()?.removeItem?.(clave)
    } catch {
      /* nada que borrar */
    }
    setCorrecciones(res.data.correcciones)
    setEtapa('devolucion')
  }

  if (etapa === 'armando') {
    return (
      <div role="status" data-aviso-armando>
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
        {/* error === '' es la marca de «la sesión venció»: la franja global ya lo dice y acá no va un segundo alerta (null = sin error). */}
        {error !== '' && <p ref={aviso} tabIndex={-1} role="alert" className="cuerpo text-texto">{error ?? T.noSePudoArmar}</p>}
        <Boton variante="secundario" onClick={alTerminar}>{T.volver}</Boton>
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
          <h2 id="tp-devolucion" ref={encabezado} tabIndex={-1} className="titulo-m text-texto">{T.devolucionTitulo}</h2>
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
    <section className="space-y-4" aria-labelledby="tp-titulo">
      <div>
        <h2 id="tp-titulo" className="titulo-m text-texto">{T.titulo}</h2>
        <p className="nota text-texto-suave">{T.intro(consignas.length)}</p>
      </div>
      {recuperado && <p className="nota text-texto-suave" data-borrador-recuperado>{P.borradorRecuperado}</p>}
      <NavegacionDeConsignas estados={estados} actual={actual} marcadas={marcadas} alIr={setActual} />
      <div ref={panel}>
        {consignas.map((c, i) => (
          <div key={c.id} className="space-y-2" hidden={i !== actual} data-consigna-campo={i}>
            <p className="nota text-texto-suave">{T.consigna(i + 1, consignas.length)} · {T.tema(c.tema)}</p>
            <p className="cuerpo text-texto">{c.enunciado}</p>
            <EssayInput question={comoPregunta(c)} value={textos[c.id] ?? ''} submitted={false} disabled={corrigiendo} etiqueta={`${T.consigna(i + 1, consignas.length)}: ${T.tuRespuesta}`} onChange={(v) => setTextos((t) => ({ ...t, [c.id]: v }))} />
            <p className="nota text-texto-suave" data-minimo>{P.minimo(MINIMO_PALABRAS, contarPalabras(textos[c.id] ?? ''))}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Boton variante="secundario" disabled={actual === 0 || corrigiendo} onClick={() => setActual(actual - 1)}>{P.anterior}</Boton>
        <Boton variante="secundario" disabled={actual >= consignas.length - 1 || corrigiendo} onClick={() => setActual(actual + 1)}>{P.siguiente}</Boton>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Boton variante="secundario" disabled={corrigiendo} onClick={() => guardar(true)}>{P.guardarBorrador}</Boton>
        <p role="status" className="nota text-texto-suave" data-guardado>
          {guardadoEn !== null && (ahora - guardadoEn < 60_000 ? P.guardadoRecien : P.guardadoHace(Math.floor((ahora - guardadoEn) / 60_000)))}
        </p>
      </div>
      {error && <p ref={aviso} tabIndex={-1} role="alert" className="cuerpo-s text-texto">{error}</p>}
      {/* LS118c · La región viva está siempre montada y «Corrigiendo…» entra adentro: una región que nace con su texto no se anuncia.
          `empty:sr-only` la saca del flujo mientras no tiene texto: en un `space-y` un hijo vacío sumaría su margen y correría lo de abajo. */}
      <div role="status" className="empty:sr-only" data-aviso-corrigiendo>
        {corrigiendo && (
          <p className="cuerpo flex items-center gap-2 text-texto">
            <Cargando /> {esperaLarga ? T.corrigiendo : CARGANDO.corrigiendoTrabajo}
          </p>
        )}
      </div>
      {!corrigiendo && (
        <div className="space-y-2">
          <Boton onClick={intentarEntrega}>{T.entregar}</Boton>
          {marcadas.size > 0 && faltan.some((i) => marcadas.has(i)) && (
            <p role="alert" className="nota text-texto" data-faltan>{P.faltanConsignas(faltan.filter((i) => marcadas.has(i)).map((i) => i + 1))}</p>
          )}
        </div>
      )}
    </section>
  )
}
