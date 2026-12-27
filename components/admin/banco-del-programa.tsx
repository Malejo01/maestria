'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { fechaHoraCortaAR, horaAR } from '@/lib/fecha-ar'
import type { UltimoLote } from '@/lib/programas-compartidos-banco-server'
import { formatearUsd } from '@/lib/gasto-ia'
import { PREGUNTAS_POR_TEMA_DEL_BANCO, type PreguntaParaAdmin, TemaDeLaVista, UnidadDeLaVista } from '@/lib/programas-compartidos-banco'
import { BANCO_DEL_PROGRAMA as T } from '@/lib/textos'

export interface PropsDelBanco {
  /** El slug (o el id) con el que se arma la URL de la API. */
  programaClave: string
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

type Pedido = { tipo: 'armar'; unidad: UnidadDeLaVista } | { tipo: 'retirar'; pregunta: PreguntaParaAdmin }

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

/**
 * COM2g · «Banco de preguntas» de un programa (C266). Solo lo ve el admin. Muestra el stock por unidad y tema, deja armar una
 * unidad (con el costo estimado a la vista: nada se gasta hasta «Confirmar») y retirar una pregunta. Sin animaciones propias:
 * los diálogos son los del sistema.
 */
export function BancoDelPrograma({ programaClave, unidades, sinTema, tope, gastadoHoyUsd, topeDiarioUsd, lotes, corriendoDesde = null }: PropsDelBanco) {
  const router = useRouter()
  const idTitulo = useId()
  const [pedido, setPedido] = useState<Pedido | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mensaje, setMensaje] = useState<string | null>(null)
  /** COM9d · El tema al que vuelve el foco después de reactivar (las filas cambian al refrescar: el foco no se pierde). */
  const [focoEn, setFocoEn] = useState<FocoPendiente | null>(null)
  const [reactivando, setReactivando] = useState<number | null>(null)
  const url = `/api/admin/programas/${encodeURIComponent(programaClave)}/banco`
  // L9-2 · La misma cuenta que hace el servidor: si el tope del lote no entra en lo que queda, no se ofrece confirmar.
  const margen = tope !== null && gastadoHoyUsd !== null && topeDiarioUsd !== undefined ? topeDiarioUsd - gastadoHoyUsd - tope : null
  const sinMargen = margen !== null && margen < -1e-9

  const cerrar = () => {
    if (ocupado) return
    setPedido(null)
    setError(null)
  }

  /** Cierra el diálogo, deja el aviso a la vista y vuelve a leer. */
  const avisarYReleer = (texto: string) => {
    setMensaje(texto)
    setPedido(null)
    router.refresh()
  }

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
      avisarYReleer(dato.estado === 'terminado' ? T.resultado.terminado(nuevas, gastado) : dato.estado === 'cortado' ? T.resultado.cortado(nuevas, gastado, faltan) : T.resultado.fallido)
    } catch {
      avisarYReleer(T.errores.sinSaber)
    } finally {
      setOcupado(false)
    }
  }

  async function retirar(pregunta: PreguntaParaAdmin) {
    setOcupado(true)
    setError(null)
    try {
      const res = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ preguntaId: pregunta.id }) })
      if (!res.ok) {
        setError(T.errores.retirar)
        return
      }
      setMensaje(T.retirar.retirada)
      setPedido(null)
      router.refresh()
    } catch {
      setError(T.errores.retirar)
    } finally {
      setOcupado(false)
    }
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

  return (
    <section aria-labelledby={idTitulo} data-banco-del-programa className="space-y-4">
      <div className="space-y-1">
        <h2 id={idTitulo} className="titulo-m text-texto">
          {T.titulo}
        </h2>
        <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
        {tope === null && <p className="nota text-texto-suave">{T.sinTope}</p>}
      </div>

      {/* Siempre montada: un aviso que nace con su texto no se anuncia (LS123). */}
      <div role="status" className="empty:sr-only">
        {mensaje && <p className="cuerpo-s rounded-md border border-borde bg-superficie-suave px-3 py-2 text-texto">{mensaje}</p>}
      </div>

      <ul role="list" className="space-y-4">
        {unidades.map((u) => (
          <li key={u.numero} data-unidad={u.numero} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-1">
                <h3 className="cuerpo-s font-semibold text-texto">{T.unidad(u.numero, u.nombre)}</h3>
                <p className="nota text-texto-suave">{u.faltan > 0 ? T.faltan(metaDe(u) - u.faltan, metaDe(u), u.faltan) : T.completa}</p>
                <LineaDelLote lote={lotes?.[u.numero]} />
                {corriendoDesde !== null && <p className="nota text-texto">{T.ultimoLote.corriendo(horaAR(corriendoDesde))}</p>}
              </div>
              {corriendoDesde !== null && (
                <Boton variante="secundario" aria-label={T.ultimoLote.volverALeerDe(u.numero)} onClick={() => router.refresh()}>
                  {T.ultimoLote.volverALeer}
                </Boton>
              )}
              {corriendoDesde === null && tope !== null && u.estimado && (
                <Boton variante="secundario" aria-label={T.armarUnidad(u.numero)} onClick={() => setPedido({ tipo: 'armar', unidad: u })}>
                  {T.armar}
                </Boton>
              )}
            </div>
            {u.temas.length === 0 ? <p className="nota text-texto-suave">{T.sinTemas}</p> : <ul role="list" className="space-y-3">{u.temas.map((t) => <Tema key={t.clave} tema={t} clave={clave} alRetirar={(p) => setPedido({ tipo: 'retirar', pregunta: p })} alReactivar={(p) => void reactivar(p)} reactivando={reactivando} focoEn={focoEn} alEnfocar={sinFoco} />)}</ul>}
          </li>
        ))}
      </ul>

      {sinTema.length > 0 && (
        <div data-sin-tema className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
          <h3 className="cuerpo-s font-semibold text-texto">{T.sinTemaTitulo}</h3>
          <p className="nota text-texto-suave">{T.sinTemaDetalle}</p>
          <ul role="list" className="space-y-3">
            {sinTema.map((t) => (
              <Tema key={t.clave} tema={t} clave={clave} alRetirar={(p) => setPedido({ tipo: 'retirar', pregunta: p })} alReactivar={(p) => void reactivar(p)} reactivando={reactivando} focoEn={focoEn} alEnfocar={sinFoco} />
            ))}
          </ul>
        </div>
      )}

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
          <AlertDialogContent className="rounded-lg border-borde sm:max-w-[460px]">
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
        >
          <p className="nota text-texto-suave">{pedido.pregunta.texto}</p>
        </ConfirmarAccion>
      )}
    </section>
  )
}

function LineaDelLote({ lote }: { lote?: NonNullable<PropsDelBanco['lotes']>[number] }) {
  if (!lote) return null
  return (
    <p data-ultimo-lote className="nota tabular-nums text-texto-suave">
      {T.ultimoLote.linea(T.ultimoLote.estados[lote.estado], lote.preguntasNuevas, usd(lote.gastadoUsd), fechaHoraCortaAR(lote.empezadoEl))}
    </p>
  )
}

function Tema({
  tema,
  clave,
  alRetirar,
  alReactivar,
  reactivando,
  focoEn,
  alEnfocar,
}: {
  tema: TemaDeLaVista
  clave: (p: PreguntaParaAdmin) => string
  alRetirar: (p: PreguntaParaAdmin) => void
  alReactivar: (p: PreguntaParaAdmin) => void
  reactivando: number | null
  focoEn: FocoPendiente | null
  alEnfocar: () => void
}) {
  const resumenRetiradas = useRef<HTMLElement>(null)
  const fila = useRef<HTMLLIElement>(null)
  const nRetiradas = tema.listaRetiradas.length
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
      {tema.preguntas.length === 0 ? (
        <p className="nota text-texto-suave">{T.preguntas.vacia}</p>
      ) : (
      <details className="group">
        <summary className="nota inline-flex min-h-11 cursor-pointer items-center font-semibold text-accion hover:underline">{T.preguntas.resumen(tema.preguntas.length)}</summary>
        {tema.activas > tema.preguntas.length && <p className="nota text-texto-suave">{T.preguntas.primeras(tema.preguntas.length)}</p>}
        <ul role="list" className="space-y-2">
            {tema.preguntas.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 border-t border-borde py-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <p className="cuerpo-s break-words text-texto">{p.texto}</p>
                  <p className="nota text-texto-suave">{T.preguntas.tipos[p.tipo] ?? p.tipo}</p>
                  <p className="nota text-texto-suave">{p.respuesta ? T.preguntas.respuesta(p.respuesta) : T.preguntas.sinRespuesta}</p>
                  <p className="nota tabular-nums text-texto-suave">{clave(p)}</p>
                </div>
                <Boton variante="secundario" aria-label={T.retirar.botonDe(clave(p))} onClick={() => alRetirar(p)}>
                  {T.retirar.boton}
                </Boton>
              </li>
            ))}
        </ul>
      </details>
      )}
      {nRetiradas > 0 && (
        <details data-retiradas className="group">
          <summary ref={resumenRetiradas} className="nota inline-flex min-h-11 cursor-pointer items-center font-semibold text-accion hover:underline">{T.retiradas.resumen(nRetiradas)}</summary>
          {tema.retiradas > nRetiradas && <p className="nota text-texto-suave">{T.retiradas.primeras(nRetiradas)}</p>}
          <ul role="list" className="space-y-2">
            {tema.listaRetiradas.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 border-t border-borde py-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <p className="cuerpo-s break-words text-texto">{p.texto}</p>
                  <p className="nota text-texto-suave">{T.preguntas.tipos[p.tipo] ?? p.tipo}</p>
                  <p className="nota text-texto-suave">{p.respuesta ? T.preguntas.respuesta(p.respuesta) : T.preguntas.sinRespuesta}</p>
                  <p className="nota tabular-nums text-texto-suave">{clave(p)}</p>
                </div>
                <Boton variante="secundario" aria-label={T.retiradas.reactivarDe(clave(p))} disabled={reactivando !== null} onClick={() => alReactivar(p)}>
                  {reactivando === p.id ? T.retiradas.reactivando : T.retiradas.reactivar}
                </Boton>
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  )
}
