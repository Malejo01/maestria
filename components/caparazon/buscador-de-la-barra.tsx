'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Search, X } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { CLASES_DE_CAMPO, Etiqueta } from '@/components/sistema/campo'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { EVENTO_ABRIR_REPORTE } from '@/lib/algo-no-anduvo'
import type { AlumnoBuscable } from '@/lib/buscar-alumno'
import {
  ATAJOS_DEL_BUSCADOR,
  armarLista,
  cuantosResultados,
  elegidoConEnter,
  hayQueBuscar,
  moverActivo,
  type DatosDelBuscador,
  type Resultado,
} from '@/lib/buscador-de-la-barra'
import { atajoBloqueado, escribiendoEnUnCampo, esAtajoDeBusqueda } from '@/lib/atajo-de-busqueda'
import { ayudaEnModalidad, GUIAS_PARA_BUSCAR } from '@/lib/ayuda'
import { accionesPara, accionPorId, pasoDeLaAccion, respuestaEnModalidad, type AccionDeAyuda } from '@/lib/como-hago'
import type { Modalidad } from '@/lib/modalidad'
import { iniciarRecorrido } from '@/lib/recorrido'
import { BUSCADOR_DE_LA_BARRA as T, COMO_HAGO } from '@/lib/textos'
import { cn } from '@/lib/utils'
import { fetchCompartido } from '@/lib/pedir-json'

/**
 * AT1 · «¿Qué querés hacer?»: el buscador de la barra del docente.
 *
 * En escritorio (lg y más) es un campo en la barra, entre las pestañas y el grupo de la derecha; en el
 * celular y la tableta es una lupa que abre el mismo buscador a pantalla completa. «/» lo abre desde
 * cualquier pantalla del docente (si no se está escribiendo en otro campo).
 *
 * Es un combobox (WAI-ARIA): el foco se queda en el campo, las flechas marcan una fila, Enter la abre y
 * Escape cierra. Busca alumnos, tareas, materias y la ayuda a la vez (lib/buscador-de-la-barra.ts); si nada
 * coincide, «Preguntarle a la ayuda» manda la frase a «¿Cómo hago…?» (AN5) y muestra la respuesta acá mismo.
 *
 * Los datos (alumnos, tareas, materias) se piden la primera vez que se abre y se vuelven a pedir si pasó
 * más de un minuto: sirve en cualquier ruta del docente, sin depender de lo que cargó el panel.
 */

const EVENTO_ABRIR_BUSCADOR = 'maestria:abrir-buscador'
const FRESCO_MS = 60_000
const MAX_PREGUNTA = 300

/**
 * AT6a · Cortes de línea de la respuesta de la ayuda: con una pregunta larga o el título de una guía largo, nada
 * se sale del ancho (390 y 1280). El texto corta palabras largas; los botones ocupan el ancho y bajan de renglón.
 */
export const CLASES_DEL_TEXTO_DE_RESPUESTA = 'min-w-0 whitespace-normal break-words'
export const CLASES_DE_BOTON_DE_RESPUESTA = 'h-auto w-full justify-start whitespace-normal break-words text-left'

type Estado =
  | { tipo: 'quieta' }
  | { tipo: 'buscando' }
  | { tipo: 'respuesta'; respuesta: string; accion: AccionDeAyuda | null; articulo: { slug: string; titulo: string } | null }
  | { tipo: 'sinRespuesta'; texto: string }

interface DatosDeLaRed {
  alumnos: AlumnoBuscable[]
  tareas: DatosDelBuscador['tareas']
  materias: DatosDelBuscador['materias']
}

const SIN_DATOS: DatosDeLaRed = { alumnos: [], tareas: [], materias: [] }

async function leer<A>(url: string): Promise<A | null> {
  try {
    const res = await fetchCompartido(url)
    return res.ok ? ((await res.json()) as A) : null
  } catch {
    return null
  }
}

/** Lo que se leyó la última vez, para no pedirlo en cada apertura (y para que la lupa y el campo compartan). */
/** Una lectura en curso: el campo y la lupa comparten el módulo y no duplican los tres pedidos. */
let enCurso = false

let ultimaLectura: { cuando: number; datos: DatosDeLaRed } | null = null

/** Para los tests: que la próxima apertura vuelva a leer. */
export function olvidarLecturasDelBuscador() {
  ultimaLectura = null
  enCurso = false
}

async function leerTodo(): Promise<{ datos: DatosDeLaRed; completo: boolean }> {
  const [alumnos, programas, tareas] = await Promise.all([
    leer<{ alumnos?: AlumnoBuscable[] }>('/api/teacher/alumnos'),
    leer<{ programs?: Record<string, unknown>[] }>('/api/teacher/programs'),
    leer<{ quizzes?: Record<string, unknown>[] }>('/api/teacher/quizzes?resumen=1'),
  ])
  const texto = (v: unknown) => (typeof v === 'string' ? v : '')
  const datos: DatosDeLaRed = {
    alumnos: Array.isArray(alumnos?.alumnos) ? alumnos.alumnos : [],
    materias: (Array.isArray(programas?.programs) ? programas.programs : [])
      .map((p) => ({ id: Number(p.id), nombre: texto(p.subjectName) || texto(p.subject_name) }))
      .filter((m) => Number.isFinite(m.id) && m.nombre !== ''),
    tareas: (Array.isArray(tareas?.quizzes) ? tareas.quizzes : [])
      .map((q) => ({ id: Number(q.id), titulo: texto(q.title), materia: texto(q.subjectName) || texto(q.subject_name) }))
      .filter((t) => Number.isFinite(t.id) && t.titulo !== ''),
  }
  return { datos, completo: alumnos !== null && programas !== null && tareas !== null }
}

function useDatosDelBuscador() {
  const [datos, setDatos] = useState<DatosDeLaRed>(ultimaLectura?.datos ?? SIN_DATOS)
  const [cargando, setCargando] = useState(false)
  const [falla, setFalla] = useState(false)

  /** Se llama al abrir: pide los datos si nunca se pidieron o si ya pasó un minuto. */
  const cargar = useCallback(async () => {
    if (enCurso) return
    if (ultimaLectura && Date.now() - ultimaLectura.cuando < FRESCO_MS) {
      setDatos(ultimaLectura.datos)
      return
    }
    enCurso = true
    setCargando(true)
    const { datos: nuevos, completo } = await leerTodo()
    enCurso = false
    setCargando(false)
    setFalla(!completo)
    // Una lectura incompleta no se guarda: la próxima apertura lo vuelve a intentar.
    if (completo) ultimaLectura = { cuando: Date.now(), datos: nuevos }
    setDatos(nuevos)
  }, [])

  return { datos, cargando, falla, cargar }
}

/**
 * El campo y su lista. `modo="barra"`: la lista flota debajo del campo y se cierra al salir.
 * `modo="pantalla"`: dentro del diálogo, la lista va debajo y no flota.
 */
function CajaDeBusqueda({
  modo,
  inputRef,
  alTerminar,
  modalidad,
}: {
  modalidad: Modalidad | null
  modo: 'barra' | 'pantalla'
  inputRef: RefObject<HTMLInputElement | null>
  /** `navega`: se eligió algo que lleva a otra pantalla. */
  alTerminar?: (navega: boolean) => void
}) {
  const router = useRouter()
  const reducido = useReducedMotion()
  const id = useId()
  const { datos, cargando, falla, cargar } = useDatosDelBuscador()
  const [texto, setTexto] = useState('')
  const [abierto, setAbierto] = useState(true)
  const [activo, setActivo] = useState(-1)
  const [ayuda, setAyuda] = useState<Estado>({ tipo: 'quieta' })
  const [enfocado, setEnfocado] = useState(false)

  const lista = useMemo(
    () => armarLista({ ...datos, acciones: accionesPara(modalidad), articulos: ARTICULOS_DEL_BUSCADOR.map((a) => ({ ...a, titulo: ayudaEnModalidad(a.titulo, modalidad), resumen: ayudaEnModalidad(a.resumen, modalidad) })) }, texto),
    [datos, texto, modalidad],
  )
  const hayTexto = hayQueBuscar(texto)
  const conAyuda = ayuda.tipo !== 'quieta'
  const listaVisible = hayTexto && abierto && !conAyuda
  const idLista = `${id}-lista`
  const idFila = (i: number) => `${id}-fila-${i}`
  const idAtajos = `${id}-atajos`
  const idAtajo = (i: number) => `${id}-atajo-${i}`
  const reales = cuantosResultados(lista)
  // AT6a · Sin nada escrito, el buscador no queda mudo: ofrece cuatro cosas para probar.
  const vacioVisible = !hayTexto && !conAyuda && (modo === 'pantalla' || (abierto && enfocado))

  // En el celular el diálogo se abre para escribir: los datos se piden apenas aparece.
  useEffect(() => {
    if (modo === 'pantalla') void cargar()
  }, [modo, cargar])

  function terminar(navega = false) {
    setTexto('')
    setActivo(-1)
    setAyuda({ tipo: 'quieta' })
    setAbierto(true)
    inputRef.current?.blur()
    alTerminar?.(navega)
  }

  async function preguntar(pregunta: string) {
    // «Pensando…» desde el primer instante: el estado cambia antes de cualquier pedido.
    setAyuda({ tipo: 'buscando' })
    if (pregunta.length > MAX_PREGUNTA) return setAyuda({ tipo: 'sinRespuesta', texto: COMO_HAGO.preguntaLarga(MAX_PREGUNTA) })
    try {
      const res = await fetch('/api/ayuda/como-hago', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pregunta }),
      })
      const cuerpo = (await res.json().catch(() => null)) as {
        respuesta?: string
        accion?: string | null
        articulo?: { slug: string; titulo: string } | null
        sabe?: boolean
        error?: string
      } | null
      if (!res.ok) return setAyuda({ tipo: 'sinRespuesta', texto: res.status === 429 && cuerpo?.error ? cuerpo.error : COMO_HAGO.error })
      const accion = accionPorId(cuerpo?.accion, modalidad)
      if (!cuerpo?.sabe || (!accion && !cuerpo.articulo)) return setAyuda({ tipo: 'sinRespuesta', texto: COMO_HAGO.noSe })
      setAyuda({ tipo: 'respuesta', respuesta: respuestaEnModalidad(cuerpo.respuesta ?? '', modalidad), accion, articulo: cuerpo.articulo ?? null })
    } catch {
      setAyuda({ tipo: 'sinRespuesta', texto: COMO_HAGO.error })
    }
  }

  function mostrarDonde(accion: AccionDeAyuda) {
    iniciarRecorrido([pasoDeLaAccion(accion)])
    router.push(accion.ruta)
    terminar(true)
  }

  function elegir(fila: Resultado) {
    if (fila.tipo === 'preguntar') return void preguntar(fila.pregunta ?? '')
    if (fila.tipo === 'accion') {
      const accion = accionPorId(fila.accionId, modalidad)
      if (accion) return mostrarDonde(accion)
    }
    if (fila.href) router.push(fila.href)
    terminar(Boolean(fila.href))
  }

  function elegirAtajo(i: number) {
    const atajo = ATAJOS_DEL_BUSCADOR[i]
    const accion = atajo ? accionPorId(atajo.accionId, modalidad) : null
    if (accion) mostrarDonde(accion)
  }

  function reportar() {
    terminar()
    // Con el buscador cerrado, el botón flotante de «Algo no anduvo» abre su formulario.
    window.setTimeout(() => window.dispatchEvent(new Event(EVENTO_ABRIR_REPORTE)), 0)
  }

  function alTeclear(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (conAyuda) return
      const total = hayTexto ? lista.filas.length : ATAJOS_DEL_BUSCADOR.length
      if (total === 0) return
      e.preventDefault()
      setAbierto(true)
      setActivo((actual) => moverActivo(actual, e.key === 'ArrowDown' ? 1 : -1, total))
    } else if (e.key === 'Enter') {
      if (conAyuda) return
      if (!hayTexto) {
        if (vacioVisible && activo >= 0) {
          e.preventDefault()
          elegirAtajo(activo)
        }
        return
      }
      const elegido = elegidoConEnter(lista, activo)
      if (elegido) {
        e.preventDefault()
        elegir(elegido)
      }
    } else if (e.key === 'Escape') {
      // En la pantalla completa, Escape cierra el diálogo entero.
      if (modo === 'pantalla') return
      if (conAyuda) {
        e.preventDefault()
        setAyuda({ tipo: 'quieta' })
      } else if (listaVisible) {
        e.preventDefault()
        setAbierto(false)
      } else if (texto) {
        e.preventDefault()
        setTexto('')
        setActivo(-1)
      } else if (vacioVisible) {
        e.preventDefault()
        setAbierto(false)
      }
      // Con todo cerrado el foco se queda en el campo: no vuelve a «body».
    }
  }

  // LS124a · Lo de la ayuda se anuncia por esta región, que ya estaba montada: el bloque visual de la respuesta nace con su texto (y adentro de un
  // contenedor que está `hidden` hasta entonces), y una región que nace con su texto no se anuncia. Se dice una frase corta y no se repite la respuesta.
  const anuncio = !hayTexto
    ? ''
    : ayuda.tipo === 'buscando'
      ? T.buscandoLaRespuesta
      : ayuda.tipo === 'respuesta'
        ? T.respuestaLista
        : ayuda.tipo === 'sinRespuesta'
          ? T.sinRespuestaLista // sin respuesta, decir «ya tenés la respuesta» sería falso (revisor de LS124a)
          : cargando
      ? T.cargando
      : reales > 0
        ? T.cantidad(reales)
        : T.sinCoincidencias

  const flota = modo === 'barra'
  const ultima = lista.filas.length - 1

  return (
    <div
      className="relative min-w-0"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setEnfocado(false)
          setActivo(-1)
          if (flota) setAbierto(false)
        }
      }}
    >
      <Etiqueta htmlFor={`${id}-campo`} oculta>
        {T.etiqueta}
      </Etiqueta>
      <div className="relative">
        <Search
          aria-hidden="true"
          strokeWidth={TRAZO_ICONO}
          className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-texto-suave"
        />
        <input
          ref={inputRef}
          id={`${id}-campo`}
          type="text"
          role="combobox"
          autoComplete="off"
          enterKeyHint="search"
          aria-expanded={listaVisible || vacioVisible}
          aria-controls={vacioVisible ? idAtajos : idLista}
          aria-autocomplete="list"
          aria-activedescendant={
            listaVisible && activo >= 0 && activo < lista.filas.length
              ? idFila(activo)
              : vacioVisible && activo >= 0 && activo < ATAJOS_DEL_BUSCADOR.length
                ? idAtajo(activo)
                : undefined
          }
          placeholder={T.placeholder}
          value={texto}
          maxLength={MAX_PREGUNTA}
          data-buscador-de-la-barra=""
          className={cn(CLASES_DE_CAMPO, 'pl-10', texto && 'pr-11')}
          onChange={(e) => {
            setTexto(e.target.value)
            setAbierto(true)
            setActivo(-1)
            setAyuda({ tipo: 'quieta' })
          }}
          onFocus={() => {
            setAbierto(true)
            setEnfocado(true)
            void cargar()
          }}
          onKeyDown={alTeclear}
        />
        {texto && (
          <button
            type="button"
            aria-label={T.borrar}
            onClick={() => {
              setTexto('')
              setActivo(-1)
              setAyuda({ tipo: 'quieta' })
              inputRef.current?.focus()
            }}
            className="absolute right-0 top-0 flex size-11 items-center justify-center rounded-md text-texto-suave hover:text-texto"
          >
            <X aria-hidden="true" strokeWidth={TRAZO_ICONO} className="size-[18px]" />
          </button>
        )}
      </div>

      {/* Anuncia cuántos hay sin mover el foco. */}
      <p role="status" className="sr-only">
        {anuncio}
      </p>

      <div
        // Con el foco en el campo, tocar una fila no tiene que cerrarlo antes del clic.
        onMouseDown={(e) => e.preventDefault()}
        className={cn(
          'overflow-y-auto overflow-x-hidden rounded-md border border-borde-fuerte bg-superficie-tarjeta',
          flota ? 'absolute left-0 top-full z-40 mt-1 max-h-[70dvh] w-[max(100%,24rem)]' : 'mt-3 max-h-[calc(100dvh-10rem)]',
          !listaVisible && !conAyuda && !vacioVisible && 'hidden',
        )}
      >
        <ul id={idLista} role="listbox" aria-label={T.lista} hidden={!listaVisible} className="py-1">
          {lista.grupos.map((grupo) => (
            <li key={grupo.clave} role="presentation">
              <p role="presentation" className="etiqueta px-3 pb-1 pt-3 uppercase text-texto-suave">
                {grupo.titulo}
              </p>
              <ul role="presentation">
                {grupo.resultados.map((fila) => {
                  const i = lista.filas.indexOf(fila)
                  return <Fila key={fila.clave} fila={fila} id={idFila(i)} marcada={i === activo} alMarcar={() => setActivo(i)} alElegir={() => elegir(fila)} />
                })}
              </ul>
            </li>
          ))}
          {lista.filas.length > 0 && (
            <li role="presentation" className={lista.grupos.length > 0 ? 'mt-1 border-t border-borde pt-1' : ''}>
              {reales === 0 && !cargando && <p className="nota px-3 py-2 text-texto-suave">{falla ? T.noSeLeyo : T.sinCoincidencias}</p>}
              <ul role="presentation">
                <Fila fila={lista.filas[ultima]} id={idFila(ultima)} marcada={ultima === activo} alMarcar={() => setActivo(ultima)} alElegir={() => elegir(lista.filas[ultima])} />
              </ul>
            </li>
          )}
        </ul>

        {vacioVisible && (
          <div className="space-y-2 p-3" data-buscador-vacio="">
            <p id={`${id}-proba-con`} className="etiqueta uppercase text-texto-suave">{T.probaCon}</p>
            {/* EQB6.4 · Las sugerencias son opciones de un listbox (patrón combobox de la APG): el foco queda en el campo y
                Tab sale en un solo paso. */}
            <ul id={idAtajos} role="listbox" aria-labelledby={`${id}-proba-con`} className="flex flex-col gap-2">
              {ATAJOS_DEL_BUSCADOR.map((atajo, i) => (
                <li
                  key={atajo.accionId}
                  id={idAtajo(i)}
                  role="option"
                  aria-selected={i === activo}
                  data-atajo=""
                  onMouseMove={() => setActivo(i)}
                  onClick={() => elegirAtajo(i)}
                  className={cn(
                    'flex min-h-11 cursor-pointer items-center rounded-md border border-borde-fuerte bg-superficie-tarjeta px-3 py-2 text-texto',
                    CLASES_DEL_TEXTO_DE_RESPUESTA,
                    i === activo && 'bg-accion-tenue outline outline-2 -outline-offset-2 outline-accion',
                  )}
                >
                  {atajo.titulo}
                </li>
              ))}
            </ul>
          </div>
        )}

        {conAyuda && (
          <div className="min-w-0 p-3">
            <motion.div
              initial={reducido ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reducido ? 0 : 0.2 }}
              className="min-w-0 space-y-3"
              data-buscador-respuesta=""
            >
              {ayuda.tipo === 'buscando' && (
                <p className="cuerpo-s flex items-center gap-2 text-texto-suave">
                  <Cargando /> {T.pensando}
                </p>
              )}
              {ayuda.tipo === 'respuesta' && (
                <>
                  <p className="etiqueta uppercase text-texto-suave">{T.respuesta.titulo}</p>
                  <p className={cn('cuerpo-s text-texto', CLASES_DEL_TEXTO_DE_RESPUESTA)}>{ayuda.respuesta}</p>
                  <div className="flex min-w-0 flex-col gap-2">
                    {ayuda.accion && (
                      <Boton className={CLASES_DE_BOTON_DE_RESPUESTA} onClick={() => mostrarDonde(ayuda.accion!)}>
                        {COMO_HAGO.mostrarDonde}
                      </Boton>
                    )}
                    {ayuda.articulo && (
                      <Boton variante="secundario" asChild className={CLASES_DE_BOTON_DE_RESPUESTA}>
                        <Link href={`/ayuda/${ayuda.articulo.slug}`} onClick={() => terminar(true)}>
                          {COMO_HAGO.verGuia}: {ayudaEnModalidad(ayuda.articulo.titulo, modalidad)}
                        </Link>
                      </Boton>
                    )}
                  </div>
                </>
              )}
              {ayuda.tipo === 'sinRespuesta' && (
                <>
                  <p className={cn('cuerpo-s text-texto', CLASES_DEL_TEXTO_DE_RESPUESTA)}>{ayuda.texto}</p>
                  <Boton variante="secundario" className={CLASES_DE_BOTON_DE_RESPUESTA} onClick={reportar}>
                    {COMO_HAGO.contarloEnReporte}
                  </Boton>
                </>
              )}
            </motion.div>
          </div>
        )}
      </div>
    </div>
  )
}

function Fila({
  fila,
  id,
  marcada,
  alMarcar,
  alElegir,
}: {
  fila: Resultado
  id: string
  marcada: boolean
  alMarcar: () => void
  alElegir: () => void
}) {
  return (
    <li
      id={id}
      role="option"
      aria-selected={marcada}
      onMouseMove={alMarcar}
      onClick={alElegir}
      data-tipo={fila.tipo}
      className={cn(
        'flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-texto',
        marcada && 'bg-accion-tenue outline outline-2 -outline-offset-2 outline-accion',
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="cuerpo-s break-words font-semibold">{fila.titulo}</span>
        <span className="nota break-words text-texto-suave">{fila.detalle}</span>
      </span>
      {fila.tipo === 'pagina' && <span className="nota shrink-0 font-semibold text-accion">{T.paginas.ir}</span>}
    </li>
  )
}

/** Las guías de la ayuda, por título (los títulos son estáticos: lib/ayuda.ts). */
const ARTICULOS_DEL_BUSCADOR: DatosDelBuscador['articulos'] = GUIAS_PARA_BUSCAR

/** El campo de la barra (lg y más). Aloja el atajo «/». */
export function BuscadorEnLaBarra({ modalidad = null, enfocarDeEntrada = false }: { modalidad?: Modalidad | null; enfocarDeEntrada?: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null)

  // EQC14.1 · Lo tocaron mientras llegaba: el foco cae en el campo.
  const enfocarAlMontar = useRef(enfocarDeEntrada)
  useEffect(() => {
    if (enfocarAlMontar.current) inputRef.current?.focus()
  }, [])

  useEffect(() => {
    function alTeclear(evento: globalThis.KeyboardEvent) {
      if (evento.defaultPrevented || !esAtajoDeBusqueda(evento, escribiendoEnUnCampo(evento.target))) return
      const campo = inputRef.current
      if (atajoBloqueado(campo)) return
      evento.preventDefault()
      // offsetParent es null mientras el campo está oculto (menos de 1024 px): ahí se abre la pantalla completa.
      if (campo && campo.offsetParent !== null) campo.focus()
      else window.dispatchEvent(new Event(EVENTO_ABRIR_BUSCADOR))
    }
    document.addEventListener('keydown', alTeclear)
    return () => document.removeEventListener('keydown', alTeclear)
  }, [])

  return (
    <div className="hidden min-w-0 flex-1 lg:block lg:max-w-xs xl:max-w-sm" data-buscador-barra="">
      <CajaDeBusqueda modo="barra" inputRef={inputRef} modalidad={modalidad} />
    </div>
  )
}

/** La lupa de la barra (menos de 1024 px) y el buscador a pantalla completa que abre. */
export function LupaDelBuscador({
  modalidad = null,
  abrirDeEntrada = false,
  enfocarDeEntrada = false,
}: {
  modalidad?: Modalidad | null
  abrirDeEntrada?: boolean
  enfocarDeEntrada?: boolean
}) {
  const [abierto, setAbierto] = useState(abrirDeEntrada)
  const inputRef = useRef<HTMLInputElement>(null)
  const lupaRef = useRef<HTMLButtonElement>(null)
  // EQD9.1 · Se cerró porque lo elegido navega: el foco es de la pantalla a la que se llega, no de la lupa.
  const cerradoPorNavegar = useRef(false)

  const enfocarAlMontar = useRef(enfocarDeEntrada)
  useEffect(() => {
    if (enfocarAlMontar.current) lupaRef.current?.focus()
  }, [])

  useEffect(() => {
    const abrir = () => setAbierto(true)
    window.addEventListener(EVENTO_ABRIR_BUSCADOR, abrir)
    return () => window.removeEventListener(EVENTO_ABRIR_BUSCADOR, abrir)
  }, [])

  return (
    <>
      <Boton ref={lupaRef} variante="icono" aria-label={T.abrir} className="lg:hidden" onClick={() => setAbierto(true)} data-lupa-del-buscador="">
        <Search aria-hidden="true" strokeWidth={TRAZO_ICONO} />
      </Boton>
      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent
          className="content-start border-borde bg-superficie-base max-sm:left-0 max-sm:top-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0 sm:top-24 sm:max-w-xl sm:translate-y-0"
          onOpenAutoFocus={(evento) => {
            cerradoPorNavegar.current = false
            evento.preventDefault()
            inputRef.current?.focus()
          }}
          // Al cerrar (Escape o la X) el foco vuelve a la lupa, no a «body».
          onCloseAutoFocus={(evento) => {
            evento.preventDefault()
            if (!cerradoPorNavegar.current) lupaRef.current?.focus()
          }}
          etiquetaDeCierre={T.cerrar}
        >
          <DialogTitle className="text-texto">{T.titulo}</DialogTitle>
          <DialogDescription className="text-texto-suave">{T.detalleDelDialogo}</DialogDescription>
          {abierto && <CajaDeBusqueda modo="pantalla" inputRef={inputRef} alTerminar={(navega) => {
            cerradoPorNavegar.current = navega
            setAbierto(false)
          }} modalidad={modalidad} />}
        </DialogContent>
      </Dialog>
    </>
  )
}
