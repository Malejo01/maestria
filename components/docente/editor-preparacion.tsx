'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { BOTONES_QUE_PARTEN, Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import {
  LARGO_MAXIMO_OTRO,
  diasHasta,
  PREPARACIONES,
  PREPARACION_VACIA,
  type Preparacion,
  type TipoDePreparacion,
} from '@/lib/preparacion'
import { AGREGAR_ALUMNO, FICHA_PREPARACION as T } from '@/lib/textos'
import { cn } from '@/lib/utils'
import { ErrorDeCampo } from '@/components/docente/error-de-campo'

const CAMPO =
  'h-12 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 text-[0.9375rem] text-texto placeholder:text-texto-suave'
const ETIQUETA = 'nota mb-2 block font-semibold text-texto-suave'

type Errores = { tipo?: string; otro?: string; fecha?: string }

/**
 * AE4 · «Qué prepara» y «Para cuándo» en la ficha, editables en el lugar.
 *
 * Es el mismo par de campos que «Agregar alumno» (lista cerrada de cinco,
 * «Contanos qué prepara» con Otro, fecha opcional). `url` es la ruta que lo
 * guarda por PATCH: la del alumno o la de su invitación. Reemplaza al campo de
 * texto libre cuando la migración 051 corrió.
 */
export function EditorPreparacion({
  url,
  inicial,
  fechaDeRespaldo = null,
  classroomId,
  titulo,
  enfocarAlAbrir = false,
  alBorrarFecha,
}: {
  url: string
  inicial: Preparacion | null
  /** La fecha de la ficha pedagógica (027): si la preparación no tiene fecha, se ofrece ésta y queda sin guardar en la columna nueva. */
  fechaDeRespaldo?: string | null
  /** El grupo que se edita (la ficha de un alumno edita una preparación por grupo). */
  classroomId?: number
  /** AQ4: al llegar desde «Cargar qué prepara» (`?preparar=1`), el foco va al selector. Sólo el primer editor de la ficha lo pide. */
  enfocarAlAbrir?: boolean
  /** Con más de un grupo, el nombre de la materia. */
  titulo?: string
  /** EQC8.1: se guardó sin la fecha que había; la ficha pedagógica (027) tampoco la tiene ya. */
  alBorrarFecha?: () => void
}) {
  const id = useId()
  const base = inicial ?? PREPARACION_VACIA
  const desdeRespaldo = !base.fecha && Boolean(fechaDeRespaldo)
  const [valor, setValor] = useState<Preparacion>(desdeRespaldo ? { ...base, fecha: fechaDeRespaldo } : base)
  // Con la fecha de respaldo, lo guardado es lo que NO la tiene: «Guardar» queda habilitado para pasarla a la columna nueva.
  const [guardadoComo, setGuardadoComo] = useState<Preparacion>(base)
  // EQC8.1: si hay una fecha a la vista o guardada; borrarla se dice en el pedido (sin fecha no alcanza: puede no haberla habido).
  const [habiaFecha, setHabiaFecha] = useState(Boolean(base.fecha) || desdeRespaldo)
  const [estado, setEstado] = useState<'quieto' | 'guardando' | 'guardado' | 'fallo'>('quieto')
  const [errores, setErrores] = useState<Errores>({})
  const [mensaje, setMensaje] = useState<string | null>(null)
  // EQC8.1: el respaldo se borró desde otro grupo: la fecha que seguía a la vista sin haberla tocado ni guardado se va.
  const [respaldoVisto, setRespaldoVisto] = useState(fechaDeRespaldo)
  if (fechaDeRespaldo !== respaldoVisto) {
    setRespaldoVisto(fechaDeRespaldo)
    if (!fechaDeRespaldo && !guardadoComo.fecha && valor.fecha === respaldoVisto) {
      setValor((actual) => ({ ...actual, fecha: null }))
      setHabiaFecha(false)
    }
  }
  const tipoRef = useRef<HTMLSelectElement>(null)
  const otroRef = useRef<HTMLInputElement>(null)
  const fechaRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!enfocarAlAbrir || !vieneAPreparar()) return
    tipoRef.current?.focus()
    tipoRef.current?.scrollIntoView?.({ block: 'center' })
  }, [enfocarAlAbrir])

  const fechaBorrada = habiaFecha && !valor.fecha
  const cambio =
    fechaBorrada ||
    valor.tipo !== guardadoComo.tipo ||
    valor.fecha !== guardadoComo.fecha ||
    (valor.tipo === 'otro' && valor.otro.trim() !== guardadoComo.otro)

  // Una fecha que ya pasó se avisa, no se bloquea (puede ser un examen de la semana pasada).
  const yaPaso = Boolean(valor.fecha) && diasHasta(valor.fecha as string) < 0

  function editar(cambios: Partial<Preparacion>, campo: keyof Errores) {
    setValor((actual) => ({ ...actual, ...cambios }))
    setErrores((actuales) => ({ ...actuales, [campo]: undefined }))
    setEstado('quieto')
  }

  function enfocarPrimero(e: Errores) {
    const destino = e.tipo ? tipoRef : e.otro ? otroRef : e.fecha ? fechaRef : null
    destino?.current?.focus()
  }

  async function guardar(evento: FormEvent) {
    evento.preventDefault()
    // Lo que se puede saber sin ir al servidor, se dice acá, en su campo.
    const locales: Errores = {}
    if (valor.tipo === 'otro' && !valor.otro.trim()) locales.otro = T.errores.preparacionOtro
    if (Object.keys(locales).length > 0) {
      setErrores(locales)
      setEstado('quieto')
      enfocarPrimero(locales)
      return
    }
    setEstado('guardando')
    setMensaje(null)
    try {
      const res = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...(classroomId ? { classroomId } : {}), preparacion: { tipo: valor.tipo, otro: valor.tipo === 'otro' ? valor.otro.trim() : '', fecha: valor.fecha }, ...(fechaBorrada ? { borrarFecha: true } : {}) }),
      })
      const datos = await res.json().catch(() => null)
      if (res.status === 400 && datos?.errores) {
        setErrores(datos.errores as Errores)
        setEstado('quieto')
        enfocarPrimero(datos.errores as Errores)
        return
      }
      if (!res.ok) {
        setMensaje(typeof datos?.error === 'string' && res.status === 409 ? datos.error : null)
        throw new Error(`HTTP ${res.status}`)
      }
      setErrores({})
      setGuardadoComo({ ...valor, otro: valor.tipo === 'otro' ? valor.otro.trim() : '' })
      setHabiaFecha(Boolean(valor.fecha))
      if (fechaBorrada && datos?.fichaSinFecha !== false) alBorrarFecha?.()
      setEstado('guardado')
    } catch {
      setEstado('fallo')
    }
  }

  return (
    <form onSubmit={guardar} className="mt-4 flex max-w-md flex-col gap-4" noValidate aria-label={titulo ?? T.titulo}>
      {titulo && <h3 className="cuerpo font-semibold text-texto">{titulo}</h3>}
      <div>
        <label htmlFor={`${id}-tipo`} className={ETIQUETA}>
          {AGREGAR_ALUMNO.preparacion.etiqueta}
        </label>
        <select
          ref={tipoRef}
          id={`${id}-tipo`}
          value={valor.tipo ?? ''}
          onChange={(evento) => editar({ tipo: (evento.target.value || null) as TipoDePreparacion | null }, 'tipo')}
          aria-invalid={Boolean(errores.tipo)}
          aria-describedby={errores.tipo ? `${id}-tipo-error` : undefined}
          className={CAMPO}
        >
          <option value="">{AGREGAR_ALUMNO.preparacion.elegir}</option>
          {PREPARACIONES.map((opcion) => (
            <option key={opcion} value={opcion}>
              {AGREGAR_ALUMNO.preparacion.opciones[opcion]}
            </option>
          ))}
        </select>
        <ErrorDeCampo id={`${id}-tipo-error`} texto={errores.tipo} />
      </div>

      {valor.tipo === 'otro' && (
        <div>
          <label htmlFor={`${id}-otro`} className={ETIQUETA}>
            {AGREGAR_ALUMNO.preparacion.otro.etiqueta}
          </label>
          <input
            ref={otroRef}
            id={`${id}-otro`}
            value={valor.otro}
            onChange={(evento) => editar({ otro: evento.target.value }, 'otro')}
            placeholder={AGREGAR_ALUMNO.preparacion.otro.ejemplo}
            autoComplete="off"
            maxLength={LARGO_MAXIMO_OTRO}
            aria-invalid={Boolean(errores.otro)}
            aria-describedby={errores.otro ? `${id}-otro-error` : undefined}
            className={CAMPO}
          />
          <ErrorDeCampo id={`${id}-otro-error`} texto={errores.otro} />
        </div>
      )}

      <div>
        <label htmlFor={`${id}-fecha`} className={ETIQUETA}>
          {AGREGAR_ALUMNO.fecha.etiqueta}
        </label>
        <input
          ref={fechaRef}
          id={`${id}-fecha`}
          type="date"
          value={valor.fecha ?? ''}
          onChange={(evento) => editar({ fecha: evento.target.value || null }, 'fecha')}
          aria-invalid={Boolean(errores.fecha)}
          aria-describedby={`${id}-fecha-ayuda${errores.fecha ? ` ${id}-fecha-error` : ''}${yaPaso ? ` ${id}-fecha-aviso` : ''}`}
          className={CAMPO}
        />
        <p id={`${id}-fecha-ayuda`} className="nota mt-2 text-texto-suave">
          {AGREGAR_ALUMNO.fecha.ayuda}
        </p>
        <ErrorDeCampo id={`${id}-fecha-error`} texto={errores.fecha} />
        {/* LS124a · La región viva está siempre montada y el aviso entra adentro (al cambiar la fecha): si naciera con su texto, no se anunciaría.
            `empty:sr-only` la saca del flujo mientras no tiene texto; es el último hijo de este bloque, que no es un `space-y` (cada texto lleva su `mt-2`). */}
        <div role="status" className="empty:sr-only" data-aviso-fecha-pasada>
          {yaPaso && !errores.fecha && (
            <p id={`${id}-fecha-aviso`} className="nota mt-2 rounded-md border border-flojo bg-flojo-fondo px-3 py-2 font-semibold text-texto">
              {T.avisos.fechaPasada}
            </p>
          )}
        </div>
      </div>

      <div className={cn('flex flex-wrap items-center gap-3', BOTONES_QUE_PARTEN)}>
        <Boton type="submit" variante="secundario" disabled={!cambio || estado === 'guardando'}>
          {estado === 'guardando' && <Cargando />}
          {estado === 'guardando' ? T.guardando : T.guardarEste}
        </Boton>
        <p role="status" aria-live="polite" className={cn('nota', estado === 'fallo' ? 'text-flojo' : 'text-texto')}>
          {estado === 'guardado' ? T.guardado : estado === 'fallo' ? (mensaje ?? T.fallo) : ''}
        </p>
      </div>
    </form>
  )
}

/** AQ4: el enlace «Cargar qué prepara y para cuándo» de Mis alumnos agrega `?preparar=1` a la ficha. */
export const PARAMETRO_PREPARAR = 'preparar'

function vieneAPreparar() {
  if (typeof window === 'undefined') return false
  return new URLSearchParams(window.location.search).get(PARAMETRO_PREPARAR) === '1'
}
