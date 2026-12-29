'use client'

import Link from 'next/link'
import { Check, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { TextoConFormulas } from '@/components/docente/texto-con-formulas'
import { Boton } from '@/components/sistema/boton'
import { urlDeArmarConClaves } from '@/lib/banco-a-tarea'
import { pedirJson } from '@/lib/pedir-json'
import { erradasPorLaMitad } from '@/lib/resumen-de-tarea'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { rutaDeRevision } from '@/lib/tarea-docente'
import type { PreguntaMasErrada } from '@/lib/preguntas-de-la-tarea'
import { ETIQUETAS_ACCESIBLES, PAGINA_DEL_GRUPO, vocabularioDe, type Vocabulario } from '@/lib/textos'

const T = PAGINA_DEL_GRUPO.tareas.masErradas

/**
 * CL3 · «Las que más erraron»: hasta 5 preguntas de la tarea, con cuántos del grupo las erraron en el primer intento.
 * Llega bajo la tabla: mientras carga no ocupa lugar, así que lo ya dibujado no salta. Sin nombres.
 */
export function PreguntasDeLaTarea({
  grupoId,
  tareaId,
  particular = false,
  vocabulario: v = vocabularioDe(null),
  tituloH3 = false,
  alCargar,
}: {
  /** EQD6.1 · Para el resumen de arriba: cuántas se erraron mucho y la dirección del repaso (si se puede armar). */
  alCargar?: (datos: { erradas: number; repaso: string | null }) => void
  /** EQB25.1 · Bajo un panel titulado con h2, este título es h3 (se ve igual). */
  tituloH3?: boolean
  grupoId: number
  tareaId: number
  /** EQB19.1 · Docente particular: «la materia» o «tus alumnos» en lugar de «grupo». */
  particular?: boolean
  /** EQB19.1 · En curso, «curso» donde el resto dice «grupo». */
  vocabulario?: Vocabulario
}) {
  const [preguntas, setPreguntas] = useState<PreguntaMasErrada[] | null>(null)
  const [repaso, setRepaso] = useState<{ materiaId: number } | null>(null)
  const [porLaMitad, setPorLaMitad] = useState<number | null>(null)
  const [error, setError] = useState(false)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vigente = true
    void pedirJson<{ preguntas?: PreguntaMasErrada[]; porLaMitad?: number; repaso?: { materiaId?: number } | null }>(`/api/teacher/classrooms/${grupoId}/assignments/${tareaId}/preguntas`).then((respuesta) => {
      if (!vigente) return
      if ('error' in respuesta) {
        // Una sesión vencida ya la avisa la franja global.
        setError(errorParaMostrar(respuesta) !== null)
      } else {
        setError(false)
        setPorLaMitad(typeof respuesta.data.porLaMitad === 'number' ? respuesta.data.porLaMitad : null)
        setPreguntas(Array.isArray(respuesta.data.preguntas) ? respuesta.data.preguntas : [])
        const materiaId = respuesta.data.repaso?.materiaId
        setRepaso(typeof materiaId === 'number' && Number.isInteger(materiaId) && materiaId > 0 ? { materiaId } : null)
      }
    })
    return () => {
      vigente = false
    }
  }, [grupoId, tareaId, intento])

  const Titulo = tituloH3 ? 'h3' : 'h4'
  const mostrarSeccion = Boolean(preguntas) || error

  // CM3: solo las que tienen clave (el servidor la da si la consigna sigue siendo la misma).
  const conClave = repaso && preguntas ? preguntas.filter((p): p is PreguntaMasErrada & { clave: string } => typeof p.clave === 'string') : []
  // EQD6.1 · `grupo` llega hasta el diálogo de mandar: el repaso sale con este curso ya elegido.
  const urlDelRepaso =
    repaso && conClave.length > 0
      ? `${urlDeArmarConClaves(repaso.materiaId, conClave.map((p) => p.clave), conClave.flatMap((p) => (p.tema ? [p.tema] : [])), 'repaso')}&grupo=${grupoId}`
      : null
  const erradas = preguntas ? (porLaMitad ?? erradasPorLaMitad(preguntas)) : null

  useEffect(() => {
    if (erradas !== null) alCargar?.({ erradas, repaso: urlDelRepaso })
  }, [erradas, urlDelRepaso, alCargar])

  return (
    <>
      {/* Región siempre montada desde el primer render (también cargando): vacía no ocupa lugar, y el texto del error entra con ella ya existente (se anuncia). */}
      <div role="status" className="empty:sr-only">
        {error && <p className="cuerpo-s mt-4 text-texto-suave">{T.error}</p>}
      </div>
      {mostrarSeccion && (
    <section aria-labelledby={`mas-erradas-${tareaId}`} className="mt-4 flex flex-col gap-2 border-t border-borde pt-4">
      <Titulo id={`mas-erradas-${tareaId}`} className="cuerpo-s font-bold text-texto">{T.titulo}</Titulo>
      {error && (
        <div>
          <Boton variante="secundario" className="min-h-11" onClick={() => {
              // El error se limpia al reintentar: si vuelve a fallar, el texto entra de nuevo en la región y se anuncia.
              setError(false)
              setIntento((n) => n + 1)
            }} data-probar-de-nuevo>
            {T.probarDeNuevo}
          </Boton>
        </div>
      )}
      {!preguntas ? null : preguntas.length === 0 ? (
        <p className="cuerpo-s text-texto-suave">{particular ? T.vacioParticular : v(T.vacio)}</p>
      ) : (
        <ol role="list" className="flex flex-col gap-2">
          {preguntas.map((p) => (
            <li key={p.indice} className="rounded-lg border border-borde p-3">
              <p className="cuerpo font-semibold text-texto">{T.cuantos(p.erraron, p.de)}</p>
              <p className="cuerpo-s text-texto line-clamp-2 break-words" title={p.consigna}><TextoConFormulas texto={p.consigna} /></p>
              {p.tema && <p className="nota text-texto-suave">{T.tema(p.tema)}</p>}
              {p.correcta && (
                <p className="nota flex items-start gap-1.5 text-texto">
                  <Check className="size-4 shrink-0 text-logrado" aria-hidden />
                  <span>
                    <TextoConFormulas texto={T.correcta(p.correcta)} />
                  </span>
                </p>
              )}
              {p.criterio && (
                <p className="nota break-words text-texto" data-criterio>
                  <TextoConFormulas texto={p.criterio.tipo === 'rubrica' ? T.seCorrigeCon(p.criterio.textos.join(' · ')) : T.seAcepta(p.criterio.textos.join(' / '))} />
                </p>
              )}
              <LineaYAcciones grupoId={grupoId} tareaId={tareaId} p={p} tituloDeOpciones={particular ? T.comoRespondieronTituloParticular : v(T.comoRespondieronTitulo)} />
            </li>
          ))}
        </ol>
      )}
      {urlDelRepaso && (
        <div className="flex flex-col gap-1">
          <p id={`armar-repaso-ayuda-${tareaId}`} className="nota text-texto-suave">{T.armarRepasoAyuda}</p>
          <Boton variante="secundario" asChild>
            <Link href={urlDelRepaso} data-armar-repaso aria-describedby={`armar-repaso-ayuda-${tareaId}`}>
              {T.armarRepaso(conClave.length)}
            </Link>
          </Boton>
        </div>
      )}
    </section>
      )}
    </>
  )
}

/**
 * La línea «Eligieron…» (CN3), los dos botones en una misma fila y, debajo de los dos, lo que abre cada uno.
 * Con la lista de barras abierta se oculta «Eligieron…»: repite el dato con otro denominador.
 */
function LineaYAcciones({ grupoId, tareaId, p, tituloDeOpciones }: { grupoId: number; tareaId: number; p: PreguntaMasErrada; tituloDeOpciones: string }) {
  const como = useComoRespondieron(p.indice + 1, p.de, p.porOpcion ?? [], p.sinLeer ?? 0, tituloDeOpciones)
  const quienes = useQuienesLaErraron(grupoId, tareaId, p.indice)
  // EQE5 · Sin `clave`, la pregunta ya no es la que respondieron; con `criterio` (larga o corta) no hay una clave que corregir.
  const quizId = p.clave && !p.criterio ? Number(p.clave.split(':')[0]) : null
  return (
    <>
      {p.masElegida && !como.abierto && (
        <p className="nota flex items-start gap-1.5 text-texto" data-mas-elegida>
          <X className="size-4 shrink-0 text-flojo" aria-hidden />
          <span>
            <TextoConFormulas texto={T.masElegida(p.masElegida.texto, p.masElegida.veces, p.erraron)} />
          </span>
        </p>
      )}
      <div className="mt-2 flex flex-col gap-2">
        <div className="flex flex-wrap gap-2" data-acciones>
          {como.boton}
          {quienes.boton}
          {quizId !== null && (
            // Enlace y no botón: es la acción menos frecuente de las tres.
            <Link className="cuerpo-s inline-flex min-h-11 items-center px-1 font-semibold text-texto underline underline-offset-4" href={rutaDeRevision(quizId, `/teacher/grupos/${grupoId}?pestaña=tareas&tarea=${tareaId}`, p.indice)} data-clave-mal aria-label={T.claveMalDe(p.indice + 1)}>
              {T.claveMal}
            </Link>
          )}
        </div>
        {como.panel}
        {quienes.panel}
      </div>
    </>
  )
}

/**
 * CQ5 · (D7) «Ver quiénes la erraron»: los nombres se piden de a una pregunta, al tocar, a una ruta aparte (la lista general no
 * los lleva). Lo pedido se guarda: cerrar y volver a abrir no pide de nuevo. Si falla, «Probar de nuevo» y el foco queda en el botón.
 */
function useQuienesLaErraron(grupoId: number, tareaId: number, indice: number) {
  const id = useId()
  const [abierto, setAbierto] = useState(false)
  const [nombres, setNombres] = useState<string[] | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [error, setError] = useState(false)
  const boton = useRef<HTMLButtonElement>(null)
  const pedido = useRef(0)

  const pedir = () => {
    const este = ++pedido.current
    setBuscando(true)
    setError(false)
    void pedirJson<{ nombres?: unknown }>(`/api/teacher/classrooms/${grupoId}/assignments/${tareaId}/preguntas/${indice}`).then((respuesta) => {
      if (este !== pedido.current) return
      setBuscando(false)
      if ('error' in respuesta) {
        // Una sesión vencida ya la avisa la franja global.
        setError(errorParaMostrar(respuesta) !== null)
        return
      }
      const lista = Array.isArray(respuesta.data.nombres) ? respuesta.data.nombres.filter((n): n is string => typeof n === 'string') : []
      setNombres(lista)
    })
  }

  const alternar = () => {
    if (abierto) {
      setAbierto(false)
      return
    }
    setAbierto(true)
    if (nombres === null && !buscando) pedir()
  }

  // El foco no se mueve: tras tocar «Probar de nuevo» (que desaparece) vuelve al botón principal.
  const reintentar = () => {
    pedir()
    boton.current?.focus()
  }

  // CQ7b · (P3-1) El botón pasa a «Ocultar…» recién cuando llega la lista; buscando o con error sigue diciendo «Ver…».
  const verLista = abierto && !buscando && !error && nombres !== null && nombres.length > 0
  const mostrando = abierto && nombres !== null && !buscando && !error

  return {
    boton: (
      <Boton ref={boton} variante="secundario" className="min-h-11" data-boton-quienes aria-expanded={mostrando} aria-controls={verLista ? `${id}-quienes ${id}-lista` : `${id}-quienes`} aria-label={ETIQUETAS_ACCESIBLES.dePregunta(mostrando ? T.ocultarQuienes : T.verQuienes, indice + 1)} onClick={alternar}>
        {mostrando ? T.ocultarQuienes : T.verQuienes}
      </Boton>
    ),
    panel: (
      <div className="flex flex-col gap-1" data-quienes-erraron>
        {/* Región siempre montada: el texto entra con ella ya existente y se anuncia. Lleva solo la frase; la lista queda afuera (P3-2). */}
        <div id={`${id}-quienes`} role="status" aria-busy={buscando} className="empty:sr-only">
          {abierto && buscando && <p className="nota text-texto-suave">{T.buscandoQuienes}</p>}
          {abierto && error && <p className="nota text-texto">{T.errorQuienes}</p>}
          {verLista && <p className="nota text-texto-suave">{T.quienesEtiqueta(nombres.length)}</p>}
        </div>
        {verLista && (
          <ul id={`${id}-lista`} role="list" className="cuerpo-s gap-x-6 text-texto sm:columns-2 lg:columns-3">
            {nombres.map((n, i) => (
              <li key={`${i}-${n}`} className="break-inside-avoid break-words">{n}</li>
            ))}
          </ul>
        )}
        {abierto && error && (
          <Boton variante="secundario" className="min-h-11 self-start" onClick={reintentar} data-quienes-probar-de-nuevo>
            {PAGINA_DEL_GRUPO.tareas.masErradas.probarDeNuevo}
          </Boton>
        )}
      </div>
    ),
  }
}

/**
 * CR3 · «Ver cómo respondieron»: una fila por opción con «N de M alumnos» en texto y una barra solo visual. Son conteos del grupo, sin nombres;
 * el dato ya llegó con la lista, así que abrir y cerrar no pide nada. La correcta se marca con ícono y palabra, no solo con color.
 * Sin opciones no hay botón ni lista.
 */
function useComoRespondieron(numero: number, de: number, porOpcion: NonNullable<PreguntaMasErrada['porOpcion']>, sinLeer: number, titulo: string) {
  const id = useId()
  const [abierto, setAbierto] = useState(false)
  if (porOpcion.length === 0) return { abierto: false, boton: null, panel: null }
  return {
    abierto,
    boton: (
      <Boton
        variante="secundario"
        className="min-h-11"
        data-boton-como-respondieron
        aria-expanded={abierto}
        aria-controls={`${id}-opciones`}
        aria-label={abierto ? T.ocultarComoRespondieronDe(numero) : T.comoRespondieronDe(numero)}
        onClick={() => setAbierto((v) => !v)}
      >
        {abierto ? T.ocultarComoRespondieron : T.verComoRespondieron}
      </Boton>
    ),
    panel: (
      <div id={`${id}-opciones`} className="empty:hidden" data-como-respondieron>
        {abierto && (
          <div className="flex flex-col gap-2">
            <p className="nota text-texto-suave">{T.comoRespondieronNota(de)}</p>
            <ul role="list" aria-label={titulo} className="flex flex-col gap-2">
              {porOpcion.map((o, i) => (
                <li key={`${i}-${o.texto}`} className="flex flex-col gap-1" data-opcion {...(o.correcta ? { 'data-opcion-correcta': '' } : {})}>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="cuerpo-s flex min-w-0 items-start gap-1.5 text-texto">
                      {o.correcta && <Check className="size-4 shrink-0 text-logrado" aria-hidden />}
                      <span title={o.texto} className="min-w-0 line-clamp-2 break-words"><TextoConFormulas texto={o.texto} /></span>
                    </p>
                    <p className="nota shrink-0 text-texto-suave">
                      {T.deCuantos(o.veces, de)}
                      {o.correcta && <span className="font-semibold text-texto"> · {T.correctaOpcion}</span>}
                    </p>
                  </div>
                  <div aria-hidden className="h-2 w-full overflow-hidden rounded-full bg-superficie-suave ring-1 ring-borde">
                    <div className={`h-full rounded-full ${o.correcta ? 'bg-logrado' : 'bg-borde-control'}`} style={{ width: `${de > 0 ? Math.min(100, Math.round((o.veces / de) * 100)) : 0}%` }} />
                  </div>
                </li>
              ))}
              {sinLeer > 0 && <li className="nota text-texto-suave" data-sin-leer>{T.sinLeer(sinLeer)}</li>}
            </ul>
          </div>
        )}
      </div>
    ),
  }
}
