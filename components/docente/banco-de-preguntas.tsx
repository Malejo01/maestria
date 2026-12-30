'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'
import { Flag, ThumbsDown, ThumbsUp } from 'lucide-react'
import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { LaTeXRenderer } from '@/components/latex-renderer'
import { formulaATexto } from '@/lib/formula-a-texto'
import { pedirJson } from '@/lib/pedir-json'
import type { PreguntaDelBanco, Valoracion } from '@/lib/banco'
import { filtrosDentroDeLasFacetas, LEER_DEL_BANCO, MAX_LEER_DEL_BANCO } from '@/lib/banco'
import { ETIQUETA_DE_TIPO } from '@/lib/tipos-moodle'
import type { QuestionType } from '@/lib/types'
import { CargaFallida } from '@/components/carga-fallida'
import { AvisoDeClave } from '@/components/docente/aviso-de-clave'
import { EditarGuardada } from '@/components/docente/editar-guardada'
import { MIN_PREGUNTAS_POR_TAREA } from '@/lib/modo-y-cantidad'
import { BANCO as T, BANCO_GUARDADAS as G, ENSAYO, EXAMEN_VIEJO as EV } from '@/lib/textos'
import { cn } from '@/lib/utils'
import { fechaLargaAR } from '@/lib/fecha-ar'
import { errorParaMostrar } from '@/lib/sesion-vencida'

interface Facetas {
  materias: { id: number; nombre: string }[]
  unidades: string[]
  temas: string[]
  tipos: QuestionType[]
  /** CO4: sin la 0 de antes, por si el servidor es viejo. */
  conAviso?: number
  /** CO6b: cuántas guardadas hay; sin esto (servidor viejo) no se dibuja la ayuda. */
  guardadas?: number
}
interface RespuestaDelBanco {
  preguntas: PreguntaDelBanco[]
  total: number
  facetas: Facetas
  /** L69-6: quedan preguntas más viejas sin leer. */
  hayMas?: boolean
}
export interface FiltrosEnPantalla {
  texto: string
  materia: string
  unidad: string
  tema: string
  tipo: string
  valoracion: string
  /** AP3: '1' = sólo las guardadas. */
  guardadas: string
  /** CO4: '1' = sólo las que tienen aviso de clave. */
  aviso?: string
}

const CAMPO = 'h-11 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 cuerpo-s text-texto'

function Selector({ etiqueta, valor, opciones, onCambiar }: { etiqueta: string; valor: string; opciones: { valor: string; texto: string }[]; onCambiar: (v: string) => void }) {
  return (
    <label className="block space-y-1">
      <span className="nota font-semibold text-texto">{etiqueta}</span>
      <select className={CAMPO} value={valor} onChange={(e) => onCambiar(e.target.value)}>
        <option value="">{T.todas}</option>
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.texto}
          </option>
        ))}
      </select>
    </label>
  )
}

/**
 * C442 · Pasado este largo, la consigna viene recortada. Es el mismo umbral de `Consigna` (`CONSIGNA_LARGA`, EQD5.2) en
 * `components/docente/correcciones.tsx`, repetido acá: si cambia uno, cambiá el otro.
 */
const esLarga = (texto: string) => texto.length > 280 || texto.split('\n').length > 5

/** A partir de 640 px los filtros se ven siempre; en el celular van en un «Filtros» cerrado. */
function useAncho() {
  return useSyncExternalStore(
    (avisar) => {
      if (typeof window.matchMedia !== 'function') return () => {}
      const m = window.matchMedia('(min-width: 640px)')
      m.addEventListener('change', avisar)
      return () => m.removeEventListener('change', avisar)
    },
    () => (typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 640px)').matches : true),
    () => true,
  )
}

/** BB1: la marca que deja el paso por el verificador al traer un examen viejo. Editar la pregunta la saca. */
function marcaDeRevision(pregunta: Record<string, unknown>): 'verificador_dice_mal' | 'sin_verificar' | null {
  const m = (pregunta.revisar as { motivo?: unknown } | undefined)?.motivo
  return m === 'verificador_dice_mal' || m === 'sin_verificar' ? m : null
}

/**
 * Ronda W · W1 — El banco con sus filtros. Con `elegidas`/`onElegir`, cada
 * pregunta se puede tildar (para sumarla a una tarea); sin eso, sólo se lee.
 */
export function ListaDelBanco({
  inicial,
  fijos = {},
  elegidas,
  onElegir,
  conAcciones = !onElegir,
  onFiltros,
  sinElegirMas = false,
  onSacada,
  onCargada,
}: {
  inicial?: Partial<FiltrosEnPantalla>
  /** Filtros que no se muestran (por ejemplo, la materia de la tarea). */
  fijos?: Partial<FiltrosEnPantalla> & { temas?: string[] }
  elegidas?: Map<string, PreguntaDelBanco>
  onElegir?: (p: PreguntaDelBanco, elegida: boolean) => void
  /** BO5 · En el Banco las casillas conviven con «Editar» y «Sacar del banco» de las guardadas; en el diálogo de Armar no. */
  conAcciones?: boolean
  /** BO5 · Avisa los filtros que quedan puestos (el Banco necesita saber si hay una materia elegida). */
  onFiltros?: (f: FiltrosEnPantalla) => void
  /** BO5b · La selección llegó al tope: las que no están elegidas no se pueden tildar (las elegidas sí se destildan). */
  sinElegirMas?: boolean
  /** BO5b · Se sacó una guardada del banco: quien tiene una selección la depura. */
  onSacada?: (clave: string) => void
  /** BO5b · Llegó la lista del servidor (al abrir, al filtrar y al recargar tras editar o sacar). */
  onCargada?: (preguntas: PreguntaDelBanco[]) => void
}) {
  const [f, setF] = useState<FiltrosEnPantalla>({ texto: '', materia: '', unidad: '', tema: '', tipo: '', valoracion: '', guardadas: '', aviso: '', ...inicial })
  // AP3: editar o sacar una guardada vuelve a leer el banco.
  const [recarga, setRecarga] = useState(0)
  const [editando, setEditando] = useState<PreguntaDelBanco | null>(null)
  // C442: las consignas largas que se abrieron enteras.
  const [enteras, setEnteras] = useState<ReadonlySet<string>>(new Set())
  const idBase = useId()
  const [sacando, setSacando] = useState<number | null>(null)
  // LS359: el DELETE en curso; un segundo clic en «Sí, sacar» no manda otro (el segundo daría 404 y un aviso falso).
  const [borrandoGuardada, setBorrandoGuardada] = useState(false)
  const [aviso, setAviso] = useState('')
  const [datos, setDatos] = useState<RespuestaDelBanco | null>(null)
  const [cargando, setCargando] = useState(true)
  // L69-6: cuántas preguntas de las tareas se leen; «Ver más» lo sube.
  const [leer, setLeer] = useState(LEER_DEL_BANCO)
  // C563: la última carga falló (lo que hubiera en pantalla es de otro filtro: no se muestra).
  const [fallo, setFallo] = useState(false)
  const consulta = useMemo(() => {
    const q = new URLSearchParams()
    const todos = { ...f, ...fijos }
    for (const k of ['texto', 'materia', 'unidad', 'tema', 'tipo', 'valoracion', 'guardadas', 'aviso'] as const) if (todos[k]) q.set(k, String(todos[k]))
    if (leer > LEER_DEL_BANCO) q.set('leer', String(leer))
    return q.toString()
  }, [f, fijos, leer])

  // La función llega por prop y cambia en cada render del padre: se lee desde una ref para no volver a pedir el banco por eso.
  const alCargarRef = useRef(onCargada)
  useEffect(() => {
    alCargarRef.current = onCargada
  })
  // LS8: con una espera de 250 ms para no pedir en cada tecla; si en el medio cambia la consulta, la respuesta vieja se descarta.
  const cargar = useCallback(
    async ({ vigente }: Required<Vigencia>) => {
      setCargando(true)
      setFallo(false)
      await new Promise((resolver) => setTimeout(resolver, 250))
      if (!vigente()) return
      const res = await pedirJson<RespuestaDelBanco>(`/api/teacher/banco?${consulta}`)
      if (!vigente()) return
      setCargando(false)
      setFallo('error' in res)
      if (!('error' in res)) {
        setDatos(res.data)
        alCargarRef.current?.(res.data.preguntas)
      }
    },
    [consulta],
  )
  useCargaInicial(cargar, { repetirCon: recarga })

  async function sacar(id: number) {
    if (borrandoGuardada) return
    setBorrandoGuardada(true)
    const r = await pedirJson(`/api/teacher/banco/guardadas/${id}`, { method: 'DELETE' })
    setBorrandoGuardada(false)
    setSacando(null)
    if ('error' in r) {
      setAviso(errorParaMostrar(r) ?? '')
      return
    }
    setAviso(G.borrada)
    onSacada?.(`g:${id}`)
    setRecarga((n) => n + 1)
  }

  const cambiar = (k: keyof FiltrosEnPantalla) => (v: string) => {
    setAviso('')
    // Al cambiar la materia o la unidad, lo que dependía de ellas se limpia.
    const siguiente = { ...f, [k]: v, ...(k === 'materia' ? { unidad: '', tema: '' } : k === 'unidad' ? { tema: '' } : {}) }
    setF(siguiente)
    onFiltros?.(siguiente)
  }
  const facetas = datos?.facetas
  // BM2c: una unidad o un tema que llegó por la URL y no está entre las opciones se limpia.
  useEffect(() => {
    if (!datos || cargando) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- `f` es la clave del pedido y las facetas llegan de ese mismo pedido: derivarlo en el render mandaría al servidor un filtro distinto del que se muestra y armaría un ciclo pedido → facetas → filtro.
    setF((x) => filtrosDentroDeLasFacetas(x, datos.facetas))
  }, [datos, cargando])
  const ancho = useAncho()
  const laQueSeSaca = (datos?.preguntas ?? []).find((p) => p.guardadaId === sacando)
  const textoDeLaQueSeSaca = laQueSeSaca ? formulaATexto(String(laQueSeSaca.pregunta.question)).slice(0, 60) : ''
  const visibles = (datos?.preguntas ?? []).filter((p) => !fijos.temas?.length || fijos.temas.includes(p.tema))

  const filtros = (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {!fijos.materia && (
        <Selector etiqueta={T.filtros.materia} valor={f.materia} onCambiar={cambiar('materia')} opciones={(facetas?.materias ?? []).map((m) => ({ valor: String(m.id), texto: m.nombre }))} />
      )}
      <Selector etiqueta={T.filtros.unidad} valor={f.unidad} onCambiar={cambiar('unidad')} opciones={(facetas?.unidades ?? []).map((u) => ({ valor: u, texto: u }))} />
      {!fijos.temas?.length && (
        <Selector etiqueta={T.filtros.tema} valor={f.tema} onCambiar={cambiar('tema')} opciones={(facetas?.temas ?? []).map((t) => ({ valor: t, texto: t }))} />
      )}
      <Selector etiqueta={T.filtros.tipo} valor={f.tipo} onCambiar={cambiar('tipo')} opciones={(facetas?.tipos ?? []).map((t) => ({ valor: t, texto: ETIQUETA_DE_TIPO[t] ?? t }))} />
      <Selector
        etiqueta={T.filtros.valoracion}
        valor={f.valoracion}
        onCambiar={cambiar('valoracion')}
        opciones={(['arriba', 'abajo', 'sin'] as Valoracion[]).map((v) => ({ valor: v, texto: T.valoraciones[v] }))}
      />
    </div>
  )

  return (
    <div className="space-y-4" data-banco>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block min-w-0 flex-1 basis-60 space-y-1">
          <span className="nota font-semibold text-texto">{T.buscar}</span>
          <input className={CAMPO} value={f.texto} maxLength={100} onChange={(e) => cambiar('texto')(e.target.value)} type="search" autoComplete="off" enterKeyHint="search" />
        </label>
        <label
          className={cn(
            'cuerpo-s inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-texto',
            f.guardadas === '1' ? 'border-accion bg-accion-tenue' : 'border-borde-control bg-superficie-tarjeta',
          )}
        >
          <input type="checkbox" className="size-5 accent-[var(--accion)]" checked={f.guardadas === '1'} onChange={(e) => cambiar('guardadas')(e.target.checked ? '1' : '')} />
          {G.soloGuardadas}
        </label>
        {((datos?.facetas.conAviso ?? 0) > 0 || f.aviso === '1') && (
          <label
            className={cn(
              'cuerpo-s inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-texto',
              f.aviso === '1' ? 'border-accion bg-accion-tenue' : 'border-borde-control bg-superficie-tarjeta',
            )}
            data-filtro-con-aviso
          >
            <input type="checkbox" className="size-5 accent-[var(--accion)]" checked={f.aviso === '1'} onChange={(e) => cambiar('aviso')(e.target.checked ? '1' : '')} />
            {G.soloConAviso(datos?.facetas.conAviso ?? 0)}
          </label>
        )}
      </div>
      {ancho ? (
        filtros
      ) : (
        <details className="rounded-md border border-borde bg-superficie-tarjeta px-3" data-filtros-del-banco>
          <summary className="cuerpo-s min-h-11 cursor-pointer py-3 font-semibold text-texto">{T.filtrosTitulo}</summary>
          <div className="pb-3">{filtros}</div>
        </details>
      )}

      <p className="nota text-texto-suave" role="status">
        {cargando ? T.cargando : aviso || (datos && !fallo ? T.resultados(visibles.length, fijos.temas?.length ? visibles.length : datos.total) : '')}
      </p>

      {fallo && <CargaFallida que={T.queCargamos} aSalvo={T.aSalvo} onReintentar={() => setRecarga((n) => n + 1)} compacta={!conAcciones} />}

      {!cargando && !fallo && datos && visibles.length === 0 && (datos.facetas.materias.length === 0 ? (
        <EstadoVacio
          titulo={T.sinPreguntas.titulo}
          detalle={T.sinPreguntas.detalle}
          accion={
            conAcciones && (
              <Boton asChild>
                <Link href="/teacher?seccion=tareas">{T.sinPreguntas.armar}</Link>
              </Boton>
            )
          }
        />
      ) : (
        <EstadoVacio
          titulo={T.vacio.titulo}
          detalle={T.vacio.detalle}
          accion={
            <Boton variante="secundario" onClick={() => {
              const limpios = { texto: '', materia: '', unidad: '', tema: '', tipo: '', valoracion: '', guardadas: '', aviso: '' }
              setF(limpios)
              onFiltros?.(limpios)
            }}>
              {T.vacio.limpiar}
            </Boton>
          }
        />
      ))}

      <ul role="list" className="space-y-2">
        {(fallo ? [] : visibles).map((p) => {
          const elegida = elegidas?.has(p.clave) ?? false
          const larga = esLarga(String(p.pregunta.question))
          const entera = enteras.has(p.clave)
          const idConsigna = `${idBase}-${p.clave}`
          const contenido = (
            <>
              {/* `!inline`: sin eso, lo que dibuja LaTeXRenderer cuenta como un solo renglón y no se recorta. */}
              <p id={idConsigna} data-consigna className={cn('cuerpo-s break-words wrap-anywhere text-texto whitespace-pre-line', larga && !entera && 'line-clamp-4 [&>span]:!inline')}>
                <LaTeXRenderer content={String(p.pregunta.question)} />
              </p>
              <p className="nota mt-1 break-words wrap-anywhere text-texto-suave">
                {ETIQUETA_DE_TIPO[p.tipo] ?? p.tipo} · {p.materia}
                {p.unidad ? ` · ${p.unidad}` : ''}
                {p.tema ? ` · ${p.tema}` : ''}
              </p>
              <p className="nota break-words wrap-anywhere text-texto-suave">{p.guardadaId !== undefined ? G.etiqueta : T.deCuestionario(p.cuestionario)}</p>
              {marcaDeRevision(p.pregunta) && (
                <p className="nota mt-1 inline-block rounded-sm border border-borde-fuerte px-1.5 py-0.5 font-semibold text-texto" data-para-revisar>
                  {marcaDeRevision(p.pregunta) === 'verificador_dice_mal' ? EV.marca.paraRevisar : EV.marca.sinVerificar}
                </p>
              )}
            </>
          )
          const columna = onElegir ? (
            <label className="flex min-w-0 flex-1 cursor-pointer gap-3">
              <input type="checkbox" className="mt-1 size-5 shrink-0 accent-[var(--accion)]" checked={elegida} disabled={sinElegirMas && !elegida} onChange={(e) => onElegir(p, e.target.checked)} aria-label={T.elegir(formulaATexto(String(p.pregunta.question)))} />
              <div className="min-w-0">{contenido}</div>
            </label>
          ) : (
            <div className="min-w-0 flex-1">{contenido}</div>
          )
          return (
            <li key={p.clave} className={cn('flex flex-col gap-2 rounded-md border bg-superficie-tarjeta p-3', elegida ? 'border-accion' : 'border-borde')} data-pregunta-del-banco={p.clave}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start" data-fila-de-la-tarjeta>
              {larga ? (
                <div className="min-w-0 flex-1">
                  {columna}
                  {/* C442 · Fuera del label: tocarlo no tilda la pregunta. */}
                  <button
                    type="button"
                    className={cn('nota inline-flex min-h-11 cursor-pointer items-center rounded-sm font-semibold text-accion underline underline-offset-2', onElegir && 'ml-8')}
                    aria-expanded={entera}
                    aria-controls={idConsigna}
                    onClick={() =>
                      setEnteras((previas) => {
                        const siguientes = new Set(previas)
                        if (!siguientes.delete(p.clave)) siguientes.add(p.clave)
                        return siguientes
                      })
                    }
                  >
                    {entera ? ENSAYO.correcciones.plegarConsigna : ENSAYO.correcciones.verConsigna}
                  </button>
                </div>
              ) : (
                columna
              )}
              {conAcciones && p.guardadaId !== undefined && (
                <div className="flex shrink-0 flex-wrap gap-2 sm:w-max sm:min-w-40 sm:flex-col" data-acciones-de-la-tarjeta>
                    <Boton variante="secundario" className="sm:w-full" aria-label={G.editarAria(formulaATexto(String(p.pregunta.question)))} onClick={() => setEditando(p)}>
                      {G.editar}
                    </Boton>
                    <Boton variante="secundario" className="sm:w-full" aria-label={G.borrarAria(formulaATexto(String(p.pregunta.question)))} onClick={() => setSacando(p.guardadaId!)}>
                      {G.borrar}
                    </Boton>
                </div>
              )}
              {p.valoracion !== 'sin' &&
                (p.valoracion === 'arriba' ? (
                  <ThumbsUp className="size-4 shrink-0 text-logrado" aria-label={T.valoraciones.arriba} strokeWidth={TRAZO_ICONO} />
                ) : (
                  <ThumbsDown className="size-4 shrink-0 text-flojo" aria-label={T.valoraciones.abajo} strokeWidth={TRAZO_ICONO} />
                ))}
              </div>
              {/* CN6b · A todo el ancho de la tarjeta, no en la columna angosta de texto. Sin «Editar» propio: la tarjeta ya tiene el suyo (C45). */}
              <div className="empty:hidden" data-aviso-ancho>
                <AvisoDeClave pregunta={p.pregunta} numero={1} />
              </div>
              {/* CR4 · Un alumno la reportó (sin quién ni qué dijo: eso está en el grupo). Avisa, no bloquea. */}
              {p.reportada && (
                <p role="note" data-reportada className="flex items-center gap-1.5 rounded-md border border-borde bg-superficie-suave p-2 cuerpo-s text-texto">
                  <Flag className="size-4 shrink-0 text-flojo" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                  {p.reportada.veces > 1 ? T.reportadas(p.reportada.veces, fechaLargaAR(p.reportada.ultimoEl)) : T.reportada(fechaLargaAR(p.reportada.ultimoEl))}
                </p>
              )}
            </li>
          )
        })}
      </ul>
      {datos?.hayMas && !fallo && leer < MAX_LEER_DEL_BANCO && (
        <div className="space-y-2" data-ver-mas>
          <p className="nota text-texto-suave">{T.soloLasNuevas}</p>
          <Boton variante="secundario" disabled={cargando} onClick={() => setLeer((n) => n + LEER_DEL_BANCO)}>
            {T.verMas}
          </Boton>
        </div>
      )}
      {/* LS444 · Sacar del banco no se deshace: pide confirmación con la pregunta y el foco empieza en «No, dejarla». */}
      <ConfirmarAccion
        abierto={sacando !== null}
        titulo={G.confirmarDialogo.titulo(textoDeLaQueSeSaca)}
        detalle={G.confirmarDialogo.detalle}
        textoConfirmar={G.confirmarBorrar}
        textoCancelar={G.noBorrar}
        ocupado={borrandoGuardada}
        alCancelar={() => setSacando(null)}
        alConfirmar={() => sacando !== null && void sacar(sacando)}
      />
      {editando?.guardadaId !== undefined && (
        <EditarGuardada
          id={editando.guardadaId}
          pregunta={editando.pregunta}
          onCerrar={() => setEditando(null)}
          onGuardada={() => {
            setEditando(null)
            setAviso(G.editada)
            setRecarga((n) => n + 1)
          }}
        />
      )}
    </div>
  )
}

/**
 * W1 · "Sumar del banco" al armar una tarea: elige preguntas de la materia
 * (por defecto, de los temas elegidos). Las elegidas van tal cual; la IA
 * completa el resto (subject-content).
 */
export function ElegirDelBanco({
  materiaId,
  temas,
  elegidas,
  onCambiar,
  conTope,
  conBancoDelPrograma,
}: {
  materiaId: number
  temas: string[]
  /** L66: con el tope de tareas del gratis, la IA no completa. */
  conTope?: boolean
  /** L66: hay preguntas del banco del programa para lo que se está armando. */
  conBancoDelPrograma?: boolean
  elegidas: Map<string, PreguntaDelBanco>
  onCambiar: (m: Map<string, PreguntaDelBanco>) => void
}) {
  const [abierto, setAbierto] = useState(false)
  const [soloTemas, setSoloTemas] = useState(true)
  // ux71: con el banco de la materia vacío no hay nada que sumar. Si no se pudo leer, el botón queda: el diálogo lo dice.
  const [hayEnElBanco, setHayEnElBanco] = useState<{ materiaId: number; hay: boolean } | null>(null)
  useEffect(() => {
    let vigente = true
    void pedirJson<{ total?: unknown }>(`/api/teacher/banco?materia=${materiaId}&solo=conteo`).then((res) => {
      // Sin el dato (error u otra forma de respuesta) el botón aparece: solo se esconde con un total en cero.
      if (vigente) setHayEnElBanco({ materiaId, hay: ('error' in res ? null : res.data?.total) !== 0 })
    })
    return () => {
      vigente = false
    }
  }, [materiaId])
  const conBoton = elegidas.size > 0 || (hayEnElBanco?.materiaId === materiaId && hayEnElBanco.hay)
  return (
    <>
      {conBoton && (
        <Boton variante="secundario" onClick={() => setAbierto(true)} data-sumar-del-banco>
          {T.sumarCon(elegidas.size)}
        </Boton>
      )}
      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogTitle className="text-texto">{T.elegirTitulo}</DialogTitle>
          <DialogDescription className="text-texto-suave">{!conTope ? T.elegirDetalle : conBancoDelPrograma ? T.elegirDetalleConTopeYBancoDelPrograma : T.elegirDetalleConTope(MIN_PREGUNTAS_POR_TAREA)}</DialogDescription>
          <label className="cuerpo-s flex min-h-11 items-center gap-2 text-texto">
            <input type="checkbox" className="size-5 accent-[var(--accion)]" checked={soloTemas} onChange={(e) => setSoloTemas(e.target.checked)} />
            {T.soloTemas}
          </label>
          <ListaDelBanco
            fijos={{ materia: String(materiaId), ...(soloTemas ? { temas } : {}) }}
            elegidas={elegidas}
            onElegir={(p, si) => {
              const nuevo = new Map(elegidas)
              if (si) nuevo.set(p.clave, p)
              else nuevo.delete(p.clave)
              onCambiar(nuevo)
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Boton onClick={() => setAbierto(false)}>{T.listo}</Boton>
            {elegidas.size > 0 && (
              <Boton variante="secundario" onClick={() => onCambiar(new Map())}>
                {T.quitarTodas}
              </Boton>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
