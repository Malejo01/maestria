'use client'

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import { Boton } from '@/components/sistema/boton'
import { CLASES_DE_CAMPO, Campo, Etiqueta } from '@/components/sistema/campo'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { CargandoConNombre } from '@/components/sistema/cargando'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { fechaHoraCortaAR, horaAR } from '@/lib/fecha-ar'
import type { UltimoLote } from '@/lib/programas-compartidos-banco-server'
import { formatearUsd } from '@/lib/gasto-ia'
import {
  MAXIMO_DE_IDS_POR_RETIRO,
  MAXIMO_DEL_DETALLE_DE_RETIRO,
  MOTIVOS_DE_RETIRO,
  type MotivoDeRetiro,
  PREGUNTAS_POR_TEMA_DEL_BANCO,
  type PreguntaParaAdmin,
  type TemaDeLaVista,
  type UnidadDeLaVista,
} from '@/lib/programas-compartidos-banco'
import { ETIQUETA_DE_TIPO } from '@/lib/tipos-moodle'
import type { Question } from '@/lib/types'
import { BANCO_DEL_PROGRAMA as T, CARGANDO } from '@/lib/textos'

// LS427 · La revisión de cuestionario pesa: solo se baja al abrir «Ver completa».
const VistaDePregunta = dynamic(() => import('@/components/teacher-quiz-review').then((m) => m.VistaDePregunta), { ssr: false, loading: () => <CargandoConNombre etiqueta={CARGANDO.pregunta} /> })

/** El ancla «Ir al banco de preguntas» del encabezado del programa (L39-b, C525). */
const ID_DEL_BANCO = 'banco-de-preguntas'

export interface PropsDelBanco {
  /** El slug (o el id) con el que se arma la URL de la API. */
  programaClave: string
  /** L12.2 · Para nombrarlo al confirmar un retiro de varios temas. */
  programaNombre: string
  unidades: UnidadDeLaVista[]
  sinTema: TemaDeLaVista[]
  /** `MAESTRIA_BANCO_TOPE_USD_POR_LOTE`. Sin ella no hay botón «Armar banco». */
  tope: number | null
  /** Lo gastado en las últimas 24 h en todo el proyecto (el pozo global). */
  gastadoHoyUsd: number | null
  /** `AI_DAILY_BUDGET_USD`: el tope de ese pozo. */
  topeDiarioUsd?: number
  /** L9-1 · El último lote de cada unidad, por número de unidad. */
  lotes?: Record<number, Pick<UltimoLote, 'estado' | 'gastadoUsd' | 'preguntasNuevas' | 'empezadoEl'>>
  /** Desde cuándo corre el lote que hay en el programa (uno solo a la vez), o `null`. */
  corriendoDesde?: string | null
}

type Pedido = { tipo: 'armar'; unidad: UnidadDeLaVista } | { tipo: 'retirar'; pregunta: PreguntaParaAdmin } | { tipo: 'varias'; ids: number[]; de: string }

/** L12.2 · Lo que se ve de un tema con los filtros puestos. */
type TemaVisible = { tema: TemaDeLaVista; preguntas: PreguntaParaAdmin[]; retiradas: PreguntaParaAdmin[] }

/** Con un filtro puesto, el tema sin nada que mostrar no aparece. */
function filtrarTemas(temas: TemaDeLaVista[], tipo: string, temaElegido: string): TemaVisible[] {
  const delTipo = (p: PreguntaParaAdmin) => !tipo || p.tipo === tipo
  return temas
    .filter((t) => !temaElegido || t.clave === temaElegido)
    .map((tema) => ({ tema, preguntas: tema.preguntas.filter(delTipo), retiradas: tema.listaRetiradas.filter(delTipo) }))
    .filter((v) => !tipo || v.preguntas.length + v.retiradas.length > 0)
}

/** El foco que falta poner: en qué tema, y la reactivada que todavía tiene que salir de la lista. */
type FocoPendiente = { tema: string; preguntaId: number }

/** Lo que la unidad tiene que llegar a juntar: la meta por tema por la cantidad de temas. */
const metaDe = (u: UnidadDeLaVista) => PREGUNTAS_POR_TEMA_DEL_BANCO * u.temas.length

const usd = (v: number) => formatearUsd(v, 4)

async function leer(res: Response): Promise<Record<string, unknown> | null> {
  try {
    const dato: unknown = await res.json()
    return dato && typeof dato === 'object' ? (dato as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** L13.3 · «N descartadas: … (después de verificar: M)», o `null` sin descartes o sin desglose. */
function lineaDeDescartes(dato: Record<string, unknown>): string | null {
  const total = Number(dato.descartadas ?? 0)
  if (!(total > 0) || !dato.desglose || typeof dato.desglose !== 'object') return null
  const desglose = dato.desglose as Record<string, unknown>
  const detalle = Object.entries(T.resultado.motivos)
    .filter(([motivo]) => Number(desglose[motivo]) > 0)
    .map(([motivo, nombre]) => `${nombre} ${Number(desglose[motivo])}`)
    .join(', ')
  return detalle ? T.resultado.descartadas(total, detalle, Number(dato.despuesDeVerificar ?? 0)) : null
}

/**
 * COM2g · «Banco de preguntas» de un programa (C266). Solo lo ve el admin. Muestra el stock por unidad y tema, deja armar una
 * unidad (con el costo estimado a la vista: nada se gasta hasta «Confirmar»), retirar una pregunta o varias con motivo (L12.2),
 * filtrar por tipo y tema y ver cada una completa. Sin animaciones propias:
 * los diálogos son los del sistema.
 */
export function BancoDelPrograma({ programaClave, programaNombre, unidades, sinTema, tope, gastadoHoyUsd, topeDiarioUsd, lotes, corriendoDesde = null }: PropsDelBanco) {
  const router = useRouter()
  const idTitulo = useId()
  const [pedido, setPedido] = useState<Pedido | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mensaje, setMensaje] = useState<string | null>(null)
  /** L13.3 · Qué se descartó en el último armado; se va con el próximo aviso. */
  const [descartes, setDescartes] = useState<{ de: string; linea: string } | null>(null)
  /** COM9d · El tema al que vuelve el foco después de reactivar (las filas cambian al refrescar: el foco no se pierde). */
  const [focoEn, setFocoEn] = useState<FocoPendiente | null>(null)
  const [reactivando, setReactivando] = useState<number | null>(null)
  const url = `/api/admin/programas/${encodeURIComponent(programaClave)}/banco`
  const [tipo, setTipo] = useState('')
  const [temaElegido, setTemaElegido] = useState('')
  const [elegidasIds, setElegidasIds] = useState<ReadonlySet<number>>(new Set())
  const [motivo, setMotivo] = useState<MotivoDeRetiro | ''>('')
  const [detalle, setDetalle] = useState('')
  const lista = useRef<HTMLDivElement>(null)
  const volverALaLista = useRef(false)
  /** L39-b (C529) · Desde qué botón se abrió el diálogo y, si ese botón se va (se retiró la pregunta), a qué tema volver. */
  const origen = useRef<{ boton: HTMLElement | null; tema: HTMLElement | null }>({ boton: null, tema: null })
  const botonRetirarVarias = useRef<HTMLButtonElement>(null)
  const idMotivo = useId()
  const idDemasiadas = useId()

  const filtrando = tipo !== '' || temaElegido !== ''
  const unidadesVisibles = unidades
    .map((u) => ({ u, temas: filtrarTemas(u.temas, tipo, temaElegido) }))
    .filter((v) => !filtrando || v.temas.length > 0)
  const sinTemaVisible = filtrarTemas(sinTema, tipo, temaElegido)
  const visibles = [...unidadesVisibles.flatMap((v) => v.temas), ...sinTemaVisible]
  const activasVisibles = visibles.flatMap((v) => v.preguntas)
  const retiradasVisibles = visibles.reduce((n, v) => n + v.retiradas.length, 0)
  // Solo se retira lo que se ve: una elegida que el filtro esconde no entra en la cuenta ni en el pedido.
  const elegidas = activasVisibles.filter((p) => elegidasIds.has(p.id)).map((p) => p.id)
  const todosLosTemas = [...unidades.flatMap((u) => u.temas), ...sinTema]
  const sobranElegidas = elegidas.length > MAXIMO_DE_IDS_POR_RETIRO
  const tiposDelFiltro = [...new Set([...Object.keys(T.preguntas.tipos), ...todosLosTemas.flatMap((t) => [...t.preguntas, ...t.listaRetiradas].map((p) => p.tipo))])]
  const hayPreguntas = todosLosTemas.some((t) => t.preguntas.length + t.listaRetiradas.length > 0)
  const hayTemasRecortados = todosLosTemas.some((t) => t.activas > t.preguntas.length || t.retiradas > t.listaRetiradas.length)

  const elegir = (id: number, si: boolean) =>
    setElegidasIds((antes) => {
      const despues = new Set(antes)
      if (si) despues.add(id)
      else despues.delete(id)
      return despues
    })

  const quitarFiltros = () => {
    setTipo('')
    setTemaElegido('')
  }
  // L9-2 · La misma cuenta que hace el servidor: si el tope del lote no entra en lo que queda, no se ofrece confirmar.
  const margen = tope !== null && gastadoHoyUsd !== null && topeDiarioUsd !== undefined ? topeDiarioUsd - gastadoHoyUsd - tope : null
  const sinMargen = margen !== null && margen < -1e-9

  const cerrar = () => {
    if (ocupado) return
    setPedido(null)
    setError(null)
  }

  /** Cierra el diálogo, deja el aviso a la vista y vuelve a leer. */
  const avisarYReleer = (texto: string, linea: string | null = null) => {
    setMensaje(texto)
    setDescartes(linea ? { de: texto, linea } : null)
    setPedido(null)
    router.refresh()
  }

  /** L39-b (C529) · Los diálogos no tienen disparador propio: hay que recordar de dónde se abrieron. */
  const abrirDesde = (boton: HTMLElement, nuevo: Pedido) => {
    origen.current = { boton, tema: boton.closest<HTMLElement>('[data-tema]') }
    setMotivo('')
    setDetalle('')
    setError(null)
    setPedido(nuevo)
  }

  const focoAlCerrar = (evento: Event) => {
    evento.preventDefault()
    const { boton, tema } = origen.current
    const destino = [boton, tema].find((e) => e?.isConnected) ?? lista.current
    destino?.focus()
  }

  /** Lo que falta para retirar: el motivo y, con «Otro», el texto. */
  const faltaEnElMotivo = () => (!motivo ? T.varias.faltaMotivo : motivo === 'otro' && !detalle.trim() ? T.varias.faltaDetalle : null)
  const cuerpoDelMotivo = () => ({ motivo, ...(motivo === 'otro' ? { detalle: detalle.trim() } : {}) })

  async function armar(unidad: UnidadDeLaVista) {
    if (!unidad.estimado) return
    setOcupado(true)
    setError(null)
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ unidad: unidad.numero, estimadoVisto: unidad.estimado.p90Usd }) })
      const dato = await leer(res)
      if (!res.ok) {
        // L9-1 · Un 5xx (salvo la negativa del proveedor) o algo que no es la respuesta de la ruta: no se sabe si gastó.
        const texto = typeof dato?.error === 'string' ? dato.error : null
        if (texto === null || (res.status >= 500 && dato?.codigo !== 'proveedor')) {
          avisarYReleer(T.errores.sinSaber)
          return
        }
        // Lo que mostraba la pantalla quedó viejo (reenviarlo daría 409 en loop).
        if (dato?.codigo === 'estimado_cambio' || dato?.codigo === 'sin_margen') {
          avisarYReleer(texto)
          return
        }
        setError(texto)
        return
      }
      if (typeof dato?.estado !== 'string') {
        avisarYReleer(T.errores.sinSaber)
        return
      }
      const nuevas = Number(dato.preguntasNuevas ?? 0)
      const gastado = usd(Number(dato.gastadoUsd ?? 0))
      const faltan = Number(dato.faltan ?? 0)
      const resultado = dato.estado === 'terminado' ? T.resultado.terminado(nuevas, gastado) : dato.estado === 'cortado' ? T.resultado.cortado(nuevas, gastado, faltan) : T.resultado.fallido
      avisarYReleer(resultado, lineaDeDescartes(dato))
    } catch {
      avisarYReleer(T.errores.sinSaber)
    } finally {
      setOcupado(false)
    }
  }

  async function retirar(pregunta: PreguntaParaAdmin) {
    const falta = faltaEnElMotivo()
    if (falta) {
      setError(falta)
      return
    }
    setOcupado(true)
    setError(null)
    try {
      const res = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ preguntaId: pregunta.id, ...cuerpoDelMotivo() }) })
      if (!res.ok) {
        setError(T.errores.retirar)
        return
      }
      // Ya no está activa: si estaba tildada, que no vuelva tildada al reactivarla.
      elegir(pregunta.id, false)
      // Su botón sale de la lista al releer: el foco va al tema.
      origen.current.boton = null
      setMensaje(T.retirar.retirada)
      setPedido(null)
      router.refresh()
    } catch {
      setError(T.errores.retirar)
    } finally {
      setOcupado(false)
    }
  }

  function abrirVarias() {
    setMotivo('')
    setDetalle('')
    setError(null)
    // El título nombra lo que se pierde: el tema si son todas del mismo, y si no el programa.
    const temas = visibles.filter((v) => v.preguntas.some((q) => elegidasIds.has(q.id)))
    setPedido({ tipo: 'varias', ids: elegidas, de: temas.length === 1 ? temas[0].tema.nombre : programaNombre })
  }

  async function retirarVarias(ids: number[]) {
    const falta = faltaEnElMotivo()
    if (falta) {
      setError(falta)
      return
    }
    setOcupado(true)
    setError(null)
    setMensaje(null)
    try {
      const cuerpo = { preguntaIds: ids, ...cuerpoDelMotivo() }
      const res = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
      const dato = await leer(res)
      if (!res.ok || typeof dato?.cambiadas !== 'number') {
        setError(T.errores.retirarVarias)
        return
      }
      volverALaLista.current = true
      setElegidasIds(new Set())
      avisarYReleer(T.varias.retiradas(dato.cambiadas))
    } catch {
      setError(T.errores.retirarVarias)
    } finally {
      setOcupado(false)
    }
  }

  /**
   * El diálogo no tiene disparador propio: sin esto el foco cae en <body>. Tras retirar, «Retirar N» ya no está y va a la lista;
   * al cerrar sin retirar (Escape, «Cancelar», también después de un error) vuelve a ese botón.
   */
  const focoAlCerrarVarias = (evento: Event) => {
    evento.preventDefault()
    const destino = volverALaLista.current ? lista.current : botonRetirarVarias.current
    volverALaLista.current = false
    destino?.focus()
  }

  /** COM9d · Vuelve a servir una retirada. Sin diálogo: es reversible («Retirar» la deshace). El aviso va al `role="status"`. */
  async function reactivar(pregunta: PreguntaParaAdmin) {
    setReactivando(pregunta.id)
    setMensaje(null)
    try {
      const res = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ preguntaId: pregunta.id, accion: 'reactivar' }) })
      if (!res.ok) {
        setMensaje(T.errores.reactivar)
        return
      }
      setMensaje(T.retiradas.reactivada)
      setFocoEn({ tema: pregunta.temaClave, preguntaId: pregunta.id })
      router.refresh()
    } catch {
      setMensaje(T.errores.reactivar)
    } finally {
      setReactivando(null)
    }
  }

  const sinFoco = useCallback(() => setFocoEn(null), [])
  const clave = (p: PreguntaParaAdmin) => T.preguntas.clave(p.id, p.huella)
  const delTema = {
    clave,
    alRetirar: (p: PreguntaParaAdmin, boton: HTMLElement) => abrirDesde(boton, { tipo: 'retirar', pregunta: p }),
    alReactivar: (p: PreguntaParaAdmin) => void reactivar(p),
    reactivando,
    focoEn,
    alEnfocar: sinFoco,
    elegidas: elegidasIds,
    alElegir: elegir,
  }

  const camposDelMotivo = (
    <CamposDelMotivo
      nombre={idMotivo}
      motivo={motivo}
      detalle={detalle}
      ocupado={ocupado}
      alElegir={(m) => {
        setMotivo(m)
        setError(null)
      }}
      alEscribir={setDetalle}
    />
  )

  return (
    <section id={ID_DEL_BANCO} aria-labelledby={idTitulo} data-banco-del-programa className="scroll-mt-20 space-y-4">
      <div className="space-y-1">
        <h2 id={idTitulo} className="titulo-m text-texto">
          {T.titulo}
        </h2>
        <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
        {tope === null && <p className="nota text-texto-suave">{T.sinTope}</p>}
      </div>

      {/* Siempre montada: un aviso que nace con su texto no se anuncia (LS123). */}
      <div role="status" className="empty:sr-only">
        {mensaje && (
          <div className="cuerpo-s space-y-1 rounded-md border border-borde bg-superficie-suave px-3 py-2 text-texto">
            <p>{mensaje}</p>
            {descartes?.de === mensaje && (
              <p data-descartes className="nota break-words tabular-nums text-texto">
                {descartes.linea}
              </p>
            )}
          </div>
        )}
      </div>

      {hayPreguntas && (
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="space-y-1">
            <Etiqueta htmlFor={`${idTitulo}-tipo`}>{T.filtros.tipo}</Etiqueta>
            <select id={`${idTitulo}-tipo`} className={CLASES_DE_CAMPO} value={tipo} onChange={(e) => setTipo(e.target.value)}>
              <option value="">{T.filtros.todosLosTipos}</option>
              {tiposDelFiltro.map((valor) => (
                <option key={valor} value={valor}>
                  {nombreDelTipo(valor)}
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-0 space-y-1 sm:max-w-xs">
            <Etiqueta htmlFor={`${idTitulo}-tema`}>{T.filtros.tema}</Etiqueta>
            <select id={`${idTitulo}-tema`} className={CLASES_DE_CAMPO} value={temaElegido} onChange={(e) => setTemaElegido(e.target.value)}>
              <option value="">{T.filtros.todosLosTemas}</option>
              {unidades.map((u) => (
                <optgroup key={u.numero} label={T.unidad(u.numero, u.nombre)}>
                  {u.temas.map((t) => (
                    <option key={t.clave} value={t.clave}>
                      {t.nombre}
                    </option>
                  ))}
                </optgroup>
              ))}
              {sinTema.length > 0 && (
                <optgroup label={T.sinTemaTitulo}>
                  {sinTema.map((t) => (
                    <option key={t.clave} value={t.clave}>
                      {t.nombre}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>
          {filtrando && (
            <Boton variante="terciario" onClick={quitarFiltros}>
              {T.filtros.quitar}
            </Boton>
          )}
        </div>
      )}

      {/* Siempre montada, como el aviso de arriba. Sin `role="status"`: ese es el de los resultados. */}
      <div aria-live="polite" aria-atomic="true" data-cuenta-del-filtro className="empty:sr-only">
        {filtrando && (
          <p className="cuerpo-s text-texto">
            {T.filtros.resultado(activasVisibles.length, retiradasVisibles)}
            {activasVisibles.length + retiradasVisibles === 0 && ` ${T.filtros.nada}`}
            {hayTemasRecortados && ` ${T.filtros.soloListadas}`}
          </p>
        )}
      </div>

      <div ref={lista} tabIndex={-1} role="group" aria-label={T.lista} data-lista-del-banco className="space-y-4 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco">
        <ul role="list" className="space-y-4">
          {unidadesVisibles.map(({ u, temas }) => (
            <li key={u.numero} data-unidad={u.numero} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <h3 className="cuerpo-s font-semibold text-texto">{T.unidad(u.numero, u.nombre)}</h3>
                  <p className="nota text-texto-suave">{u.faltan > 0 ? T.faltan(metaDe(u) - u.faltan, metaDe(u), u.faltan) : T.completa}</p>
                  <LineaDelLote lote={lotes?.[u.numero]} />
                  {corriendoDesde !== null && <p className="nota text-texto">{T.ultimoLote.corriendo(horaAR(corriendoDesde))}</p>}
                </div>
                {/* La misma `key`: si al releer aparece (o se va) un lote corriendo, el botón es el mismo nodo y no pierde el foco. */}
                {corriendoDesde !== null ? (
                  <Boton key="accion" variante="secundario" aria-label={T.ultimoLote.volverALeerDe(u.numero)} onClick={() => router.refresh()}>
                    {T.ultimoLote.volverALeer}
                  </Boton>
                ) : (
                  tope !== null &&
                  u.estimado && (
                    <Boton key="accion" variante="secundario" aria-label={T.armarUnidad(u.numero)} onClick={(e) => abrirDesde(e.currentTarget, { tipo: 'armar', unidad: u })}>
                      {T.armar}
                    </Boton>
                  )
                )}
              </div>
              {u.temas.length === 0 ? (
                <p className="nota text-texto-suave">{T.sinTemas}</p>
              ) : (
                <ul role="list" className="space-y-3">
                  {temas.map((v) => (
                    <Tema key={v.tema.clave} {...v} {...delTema} />
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>

        {sinTemaVisible.length > 0 && (
          <div data-sin-tema className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
            <h3 className="cuerpo-s font-semibold text-texto">{T.sinTemaTitulo}</h3>
            <p className="nota text-texto-suave">{T.sinTemaDetalle}</p>
            <ul role="list" className="space-y-3">
              {sinTemaVisible.map((v) => (
                <Tema key={v.tema.clave} {...v} {...delTema} />
              ))}
            </ul>
          </div>
        )}
      </div>

      {elegidas.length > 0 && (
        <div data-barra-de-seleccion className="sticky bottom-2 flex flex-wrap items-center gap-2 sm:gap-3 rounded-lg border border-borde-control bg-superficie-tarjeta p-3">
          <p className="cuerpo-s tabular-nums text-texto">{T.varias.elegidas(elegidas.length)}</p>
          <Boton ref={botonRetirarVarias} variante="secundario" onClick={abrirVarias} disabled={sobranElegidas} aria-describedby={sobranElegidas ? idDemasiadas : undefined}>
            {T.varias.retirar(elegidas.length)}
          </Boton>
          <Boton variante="terciario" aria-label={T.varias.quitar} onClick={() => setElegidasIds(new Set())}>
            {T.varias.quitarCorto}
          </Boton>
          {sobranElegidas && (
            <p id={idDemasiadas} className="nota w-full text-texto">
              {T.varias.demasiadas(MAXIMO_DE_IDS_POR_RETIRO)}
            </p>
          )}
        </div>
      )}

      <ConfirmarAccion
        abierto={pedido?.tipo === 'varias'}
        titulo={T.varias.titulo(pedido?.tipo === 'varias' ? pedido.ids.length : 0, pedido?.tipo === 'varias' ? pedido.de : '')}
        detalle={T.varias.detalle}
        textoConfirmar={T.varias.confirmar}
        textoCancelar={T.varias.cancelar}
        textoOcupado={T.varias.retirando}
        ocupado={ocupado}
        error={error}
        alConfirmar={() => pedido?.tipo === 'varias' && void retirarVarias(pedido.ids)}
        alCancelar={cerrar}
        alCerrarFoco={focoAlCerrarVarias}
      >
        {/* LS452 · Enter en «otro» confirma, como el botón del pie. */}
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            if (!ocupado && pedido?.tipo === 'varias') void retirarVarias(pedido.ids)
          }}
        >
          {camposDelMotivo}
        </form>
      </ConfirmarAccion>

      {pedido?.tipo === 'armar' && pedido.unidad.estimado && sinMargen && (
        // Al cerrarlo se vuelve a leer: el gasto de 24 h es una ventana móvil y el margen puede haber cambiado.
        <AlertDialog
          open
          onOpenChange={(abierto) => {
            if (abierto) return
            cerrar()
            router.refresh()
          }}
        >
          <AlertDialogContent className="rounded-lg border-borde sm:max-w-[460px]" onCloseAutoFocus={focoAlCerrar}>
            <AlertDialogHeader>
              <AlertDialogTitle className="text-texto">{T.dialogo.titulo(pedido.unidad.numero, pedido.unidad.nombre)}</AlertDialogTitle>
              <AlertDialogDescription className="text-texto-suave">{T.errores.sinMargen(usd(gastadoHoyUsd!), usd(topeDiarioUsd!), usd(tope!))}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel asChild>
                <Boton variante="secundario">{T.dialogo.cancelar}</Boton>
              </AlertDialogCancel>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}

      {pedido?.tipo === 'armar' && pedido.unidad.estimado && !sinMargen && (
        <ConfirmarAccion
          abierto
          titulo={T.dialogo.titulo(pedido.unidad.numero, pedido.unidad.nombre)}
          detalle={T.dialogo.detalle(pedido.unidad.faltan)}
          textoConfirmar={T.dialogo.confirmar}
          textoCancelar={T.dialogo.cancelar}
          textoOcupado={T.dialogo.armando}
          ocupado={ocupado}
          error={error}
          confirmarComo="principal"
          alConfirmar={() => void armar(pedido.unidad)}
          alCancelar={cerrar}
          alCerrarFoco={focoAlCerrar}
        >
          <ul role="list" className="cuerpo-s space-y-1 text-texto">
            <li>{T.dialogo.estimadoMediana(usd(pedido.unidad.estimado.medianaUsd))}</li>
            <li>{T.dialogo.estimadoP90(usd(pedido.unidad.estimado.p90Usd))}</li>
            {pedido.unidad.estimado.sinMedir && <li className="text-texto-suave">{T.dialogo.sinMedir}</li>}
            {tope !== null && <li>{T.dialogo.tope(usd(tope))}</li>}
            {gastadoHoyUsd !== null && topeDiarioUsd !== undefined && <li>{T.dialogo.pozo(usd(gastadoHoyUsd), usd(topeDiarioUsd), usd(Math.max(0, topeDiarioUsd - gastadoHoyUsd)))}</li>}
            {gastadoHoyUsd === null && topeDiarioUsd !== undefined && <li>{T.dialogo.topeDiario(usd(topeDiarioUsd))}</li>}
            {margen !== null && <li>{T.dialogo.quedaria(usd(Math.max(0, margen)))}</li>}
          </ul>
        </ConfirmarAccion>
      )}

      {pedido?.tipo === 'retirar' && (
        <ConfirmarAccion
          abierto
          titulo={T.retirar.titulo(pedido.pregunta.texto)}
          detalle={T.retirar.detalle}
          textoConfirmar={T.retirar.confirmar}
          textoCancelar={T.retirar.cancelar}
          textoOcupado={T.retirar.retirando}
          ocupado={ocupado}
          error={error}
          alConfirmar={() => void retirar(pedido.pregunta)}
          alCancelar={cerrar}
          alCerrarFoco={focoAlCerrar}
        >
          <p className="nota text-texto-suave">{pedido.pregunta.texto}</p>
          {/* LS452 · Enter en «otro» confirma, como el botón del pie. */}
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              if (!ocupado) void retirar(pedido.pregunta)
            }}
          >
            {camposDelMotivo}
          </form>
        </ConfirmarAccion>
      )}
    </section>
  )
}

/** Los motivos del retiro, iguales de a una y en tanda. */
function CamposDelMotivo({
  nombre,
  motivo,
  detalle,
  ocupado,
  alElegir,
  alEscribir,
}: {
  nombre: string
  motivo: MotivoDeRetiro | ''
  detalle: string
  ocupado: boolean
  alElegir: (m: MotivoDeRetiro) => void
  alEscribir: (texto: string) => void
}) {
  return (
    <fieldset disabled={ocupado} className="max-h-[40vh] overflow-y-auto">
      <legend className="nota font-semibold text-texto-suave">{T.varias.motivo}</legend>
      {MOTIVOS_DE_RETIRO.map((m) => (
        <label key={m} className="cuerpo-s flex min-h-11 cursor-pointer items-center gap-2 text-texto">
          <input type="radio" name={nombre} checked={motivo === m} onChange={() => alElegir(m)} className="size-5 shrink-0 accent-accion" />
          {T.varias.motivos[m]}
        </label>
      ))}
      {motivo === 'otro' && (
        <Campo id={`${nombre}-detalle`} etiqueta={T.varias.detalleOtro} value={detalle} maxLength={MAXIMO_DEL_DETALLE_DE_RETIRO} autoComplete="off" onChange={(e) => alEscribir(e.target.value)} />
      )}
    </fieldset>
  )
}

function LineaDelLote({ lote }: { lote?: NonNullable<PropsDelBanco['lotes']>[number] }) {
  if (!lote) return null
  const sinTerminar = lote.estado === 'fallido' || lote.estado === 'cortado'
  return (
    <p data-ultimo-lote className={`nota tabular-nums ${sinTerminar ? 'text-flojo' : 'text-texto-suave'}`}>
      {T.ultimoLote.linea(T.ultimoLote.estados[lote.estado], lote.preguntasNuevas, usd(lote.gastadoUsd), fechaHoraCortaAR(lote.empezadoEl))}
      {sinTerminar && <span className="block">{T.ultimoLote.revisar}</span>}
    </p>
  )
}

type PropsDeTema = TemaVisible & {
  clave: (p: PreguntaParaAdmin) => string
  alRetirar: (p: PreguntaParaAdmin, boton: HTMLElement) => void
  alReactivar: (p: PreguntaParaAdmin) => void
  reactivando: number | null
  focoEn: FocoPendiente | null
  alEnfocar: () => void
  elegidas: ReadonlySet<number>
  alElegir: (id: number, si: boolean) => void
}

function Tema({ tema, preguntas, retiradas, clave, alRetirar, alReactivar, reactivando, focoEn, alEnfocar, elegidas, alElegir }: PropsDeTema) {
  const resumenRetiradas = useRef<HTMLElement>(null)
  const fila = useRef<HTMLLIElement>(null)
  const nRetiradas = retiradas.length
  // COM9d · Después de reactivar el foco vuelve a «Ver N retiradas»; si ya no quedan retiradas (el resumen desaparece), al tema.
  useEffect(() => {
    // Se espera al refresco: con la lista vieja, el resumen que se enfocaría puede desaparecer y el foco caer en <body>.
    if (focoEn?.tema !== tema.clave || tema.listaRetiradas.some((p) => p.id === focoEn.preguntaId)) return
    ;(resumenRetiradas.current ?? fila.current)?.focus()
    alEnfocar()
  }, [focoEn, tema.clave, tema.listaRetiradas, alEnfocar])
  return (
    <li ref={fila} tabIndex={-1} data-tema={tema.clave} className="space-y-2 border-t border-borde pt-3 first:border-t-0 first:pt-0 focus:outline-none">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="cuerpo-s text-texto">{tema.nombre}</span>
        <span className="nota tabular-nums text-texto-suave">{T.stock(tema.activas, tema.retiradas)}</span>
      </div>
      {tema.preguntas.length === 0 && <p className="nota text-texto-suave">{T.preguntas.vacia}</p>}
      {preguntas.length > 0 && (
        <details className="group">
          <summary className="nota inline-flex min-h-11 cursor-pointer items-center font-semibold text-accion hover:underline">{T.preguntas.resumen(preguntas.length)}</summary>
          {tema.activas > tema.preguntas.length && <p className="nota text-texto-suave">{T.preguntas.primeras(tema.preguntas.length)}</p>}
          <ul role="list" className="space-y-2">
            {preguntas.map((p) => (
              <Fila key={p.id} pregunta={p} clave={clave(p)} elegida={elegidas.has(p.id)} alElegir={(si) => alElegir(p.id, si)}>
                <Boton variante="secundario" aria-label={T.retirar.botonDe(clave(p))} onClick={(e) => alRetirar(p, e.currentTarget)}>
                  {T.retirar.boton}
                </Boton>
              </Fila>
            ))}
          </ul>
        </details>
      )}
      {nRetiradas > 0 && (
        <details data-retiradas className="group">
          <summary ref={resumenRetiradas} className="nota inline-flex min-h-11 cursor-pointer items-center font-semibold text-accion hover:underline">{T.retiradas.resumen(nRetiradas)}</summary>
          {tema.retiradas > tema.listaRetiradas.length && <p className="nota text-texto-suave">{T.retiradas.primeras(tema.listaRetiradas.length)}</p>}
          <ul role="list" className="space-y-2">
            {retiradas.map((p) => (
              <Fila key={p.id} pregunta={p} clave={clave(p)} motivo={p.motivo ? T.retiradas.motivo(p.motivo) : T.retiradas.sinMotivo}>
                <Boton variante="secundario" aria-label={T.retiradas.reactivarDe(clave(p))} disabled={reactivando !== null} onClick={() => alReactivar(p)}>
                  {reactivando === p.id ? T.retiradas.reactivando : T.retiradas.reactivar}
                </Boton>
              </Fila>
            ))}
          </ul>
        </details>
      )}
    </li>
  )
}

const esLista = Array.isArray
const esTexto = (v: unknown) => typeof v === 'string'

/**
 * Lo mínimo que cada tipo necesita para que `VistaDePregunta` no se rompa con una fila guardada a medias. El `Record` obliga a
 * sumar acá cada tipo nuevo.
 */
const CAMPOS_DE_LA_VISTA: Record<Question['type'], (q: Record<string, unknown>) => boolean> = {
  multiple_choice: (q) => esLista(q.options),
  true_false: () => true,
  numeric: () => true,
  short_answer: (q) => esLista(q.acceptedAnswers),
  multiple_response: (q) => esLista(q.options) && esLista(q.correctAnswers),
  matching: (q) => esLista(q.pairs),
  ordering: (q) => esLista(q.items),
  gapselect: (q) => esTexto(q.text) && esLista(q.choices),
  ddwtos: (q) => esTexto(q.text) && esLista(q.choices),
  missing_word: (q) => esTexto(q.text) && esLista(q.options),
  calculated: (q) => esLista(q.variables),
  essay: (q) => esLista(q.rubrica),
}

function sePuedeMostrar(q: Question | undefined): q is Question {
  if (!q || typeof q.question !== 'string' || !Object.hasOwn(CAMPOS_DE_LA_VISTA, q.type)) return false
  return CAMPOS_DE_LA_VISTA[q.type](q as unknown as Record<string, unknown>)
}

const nombreDelTipo = (tipo: string): string => T.preguntas.tipos[tipo] ?? (ETIQUETA_DE_TIPO as Record<string, string>)[tipo] ?? tipo

/** Una pregunta de la lista. Con `alElegir` lleva la casilla del retiro en tanda (solo las activas). */
function Fila({
  pregunta: p,
  clave,
  elegida = false,
  alElegir,
  motivo,
  children,
}: {
  pregunta: PreguntaParaAdmin
  clave: string
  elegida?: boolean
  alElegir?: (si: boolean) => void
  /** Solo en las retiradas. */
  motivo?: string
  children: ReactNode
}) {
  const [completa, setCompleta] = useState(false)
  const idCompleta = useId()
  return (
    <li data-pregunta={p.id} className="space-y-2 border-t border-borde py-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-2">
          {alElegir && (
            <label className="nota flex min-h-11 min-w-11 shrink-0 cursor-pointer flex-col items-center justify-center text-texto-suave">
              <input type="checkbox" aria-label={T.varias.elegirDe(clave)} checked={elegida} onChange={(e) => alElegir(e.target.checked)} className="size-5 accent-accion" />
              <span aria-hidden="true">{T.varias.elegir}</span>
            </label>
          )}
          <div className="min-w-0 space-y-1">
            <p className="cuerpo-s break-words text-texto">{p.texto}</p>
            <p className="nota text-texto-suave">{nombreDelTipo(p.tipo)}</p>
            <p className="nota text-texto-suave">{p.respuesta ? T.preguntas.respuesta(p.respuesta) : T.preguntas.sinRespuesta}</p>
            {motivo && <p className="nota break-words text-texto-suave">{motivo}</p>}
            <p className="nota tabular-nums text-texto-suave">{clave}</p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Boton
            variante="terciario"
            aria-expanded={completa}
            aria-controls={completa ? idCompleta : undefined}
            aria-label={completa ? T.completaVista.ocultarDe(clave) : T.completaVista.verDe(clave)}
            onClick={() => setCompleta((v) => !v)}
          >
            {completa ? T.completaVista.ocultar : T.completaVista.ver}
          </Boton>
          {children}
        </div>
      </div>
      {completa && (
        <div id={idCompleta} data-pregunta-completa className="min-w-0 overflow-x-auto break-words rounded-md border border-borde p-3 text-texto">
          {sePuedeMostrar(p.completa) ? <VistaDePregunta question={p.completa} /> : <p className="nota text-texto-suave">{T.completaVista.noSePuede}</p>}
        </div>
      )}
    </li>
  )
}
