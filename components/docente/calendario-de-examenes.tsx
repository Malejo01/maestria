'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Aparecer } from '@/components/sistema/aparecer'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { usePlanDocente } from '@/components/docente/use-plan-docente'
import {
  alumnosParaCalendario,
  armarEventos,
  armarMes,
  type CeldaDelMes,
  fechaLarga as fechaLargaEs,
  fraseDeDias,
  linkDeTarea,
  resumirTemas,
  mesDe,
  mesesAdelante,
  type EventoDeExamen,
  type Mes,
} from '@/lib/calendario-examenes'
import { sumarDias } from '@/lib/fecha-ar'
import { pedirJson } from '@/lib/pedir-json'
import { leerPerfilGuardado, perfilEfectivo, type PerfilDeInicio } from '@/lib/perfil-de-inicio'
import { hoyArgentino } from '@/lib/preparacion'
import { CALENDARIO_DE_EXAMENES as T, NAVEGACION } from '@/lib/textos'
import { cn } from '@/lib/utils'

type Agrupar = 'alumnos' | 'cursos'

const fechaLarga = (fecha: string) => fecha.split('-').reverse().join('/')

/** Una fecha de examen, con «faltan N días» y el camino a armar la práctica (no genera nada solo). */
export function TarjetaDeExamen({ evento, curso }: { evento: EventoDeExamen; curso: boolean }) {
  const flojos = resumirTemas(evento.flojos)
  return (
    <li className="flex flex-col gap-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-examen={evento.clave}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="cuerpo font-bold text-texto break-words">{evento.titulo}</p>
        <p className="cuerpo-s font-semibold text-accion" data-faltan>
          {fraseDeDias(evento.dias)} · <time dateTime={evento.fecha}>{fechaLarga(evento.fecha)}</time>
        </p>
      </div>
      <p className="nota text-texto-suave">
        {curso ? T.alumnos(evento.alumnos.length) : evento.materia || T.sinMateria}
        {curso && evento.alumnos.length <= 4 ? ` · ${evento.alumnos.join(', ')}` : ''}
      </p>
      {/* EQC8.5: sin materia conocida no se sabe qué flojea: no se dice nada. */}
      {evento.materiaId > 0 && (
        <p className="cuerpo-s text-texto">{flojos.visibles.length > 0 ? T.flojea(flojos.visibles.join(', '), flojos.resto) : T.sinFlojos}</p>
      )}
      <div>
        <Boton variante="secundario" asChild>
          <Link href={linkDeTarea(evento.materiaId, evento.flojos)}>{evento.flojos.length > 0 ? T.mandar : T.armarDeLaMateria}</Link>
        </Boton>
      </div>
    </li>
  )
}

function ListaDeExamenes({ eventos, curso }: { eventos: EventoDeExamen[]; curso: boolean }) {
  return (
    <ul role="list" className="flex flex-col gap-3">
      {eventos.map((e) => (
        <TarjetaDeExamen key={e.clave} evento={e} curso={curso} />
      ))}
    </ul>
  )
}

function MesDeExamenes({ eventos, hoy, curso }: { eventos: EventoDeExamen[]; hoy: string; curso: boolean }) {
  const [mes, setMes] = useState<Mes>(() => mesDe(eventos[0]?.fecha ?? hoy))
  const [foco, setFoco] = useState<string>(hoy)
  const [elegido, setElegido] = useState<string | null>(null)
  const grilla = useRef<HTMLTableElement>(null)
  const semanas = useMemo(() => armarMes(mes, eventos, hoy), [mes, eventos, hoy])
  const nombreDelMes = T.mes.nombres[mes.mes - 1]
  const delDia = elegido ? eventos.filter((e) => e.fecha === elegido) : []
  const hayEnElMes = semanas.flat().some((c) => c.delMes && c.eventos.length > 0)
  // La celda con tabindex 0: la enfocada si está en este mes; si no, el día 1.
  const enfocable = semanas.flat().some((c) => c.fecha === foco && c.delMes)
    ? foco
    : `${mes.anio}-${String(mes.mes).padStart(2, '0')}-01`

  /** Teclado y clic eligen con la misma regla: sólo los días de este mes. */
  function elegir(celda: CeldaDelMes) {
    if (celda.delMes) setElegido(celda.fecha)
  }

  function irAlMes(nuevo: Mes) {
    setMes(nuevo)
    setElegido(null)
  }

  function mover(fecha: string, dias: number) {
    irANuevaFecha(sumarDias(fecha, dias))
  }

  function irANuevaFecha(nueva: string) {
    setFoco(nueva)
    if (mesDe(nueva).mes !== mes.mes || mesDe(nueva).anio !== mes.anio) irAlMes(mesDe(nueva))
    // Después de pintar, el foco real va a la celda nueva.
    requestAnimationFrame(() => grilla.current?.querySelector<HTMLElement>(`[data-fecha="${nueva}"]`)?.focus())
  }

  function alTeclear(e: KeyboardEvent<HTMLTableCellElement>, celda: CeldaDelMes) {
    const pasos: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    if (e.key in pasos) {
      e.preventDefault()
      mover(celda.fecha, pasos[e.key])
    } else if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault()
      const otro = mesesAdelante(mes, e.key === 'PageUp' ? -1 : 1)
      irANuevaFecha(`${otro.anio}-${String(otro.mes).padStart(2, '0')}-01`)
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      const [a, m, d] = celda.fecha.split('-').map(Number)
      const lunesAlDomingo = (new Date(Date.UTC(a, m - 1, d)).getUTCDay() + 6) % 7
      mover(celda.fecha, e.key === 'Home' ? -lunesAlDomingo : 6 - lunesAlDomingo)
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      elegir(celda)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <Boton variante="secundario" aria-label={T.mes.anterior} onClick={() => irAlMes(mesesAdelante(mes, -1))}>
          <ChevronLeft aria-hidden="true" strokeWidth={TRAZO_ICONO} />
        </Boton>
        <h2 className="cuerpo font-bold capitalize text-texto" aria-live="polite">
          {nombreDelMes} {mes.anio}
        </h2>
        <Boton variante="secundario" aria-label={T.mes.siguiente} onClick={() => irAlMes(mesesAdelante(mes, 1))}>
          <ChevronRight aria-hidden="true" strokeWidth={TRAZO_ICONO} />
        </Boton>
      </div>

      <table ref={grilla} role="grid" aria-label={T.mes.descripcion(nombreDelMes, mes.anio)} className="w-full table-fixed border-separate border-spacing-1">
        <thead>
          <tr>
            {T.mes.dias.map((dia, i) => (
              <th key={dia} scope="col" abbr={dia} className="nota font-semibold text-texto-suave">
                {T.mes.diasCortos[i]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {semanas.map((semana) => (
            <tr key={semana[0].fecha}>
              {semana.map((celda) => (
                <td
                  key={celda.fecha}
                  role="gridcell"
                  data-fecha={celda.fecha}
                  tabIndex={celda.fecha === enfocable ? 0 : -1}
                  aria-selected={elegido === celda.fecha}
                  aria-label={T.mes.celda(fechaLargaEs(celda.fecha), celda.eventos.length)}
                  onFocus={() => setFoco(celda.fecha)}
                  onClick={() => elegir(celda)}
                  onKeyDown={(e) => alTeclear(e, celda)}
                  className={cn(
                    'cuerpo-s h-12 cursor-pointer rounded-md border text-center align-top text-texto outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco',
                    celda.delMes ? 'border-borde bg-superficie-tarjeta' : 'border-transparent text-texto-suave opacity-60',
                    celda.esHoy && 'border-texto font-bold',
                    elegido === celda.fecha && 'bg-accion-tenue',
                    celda.eventos.length > 0 && 'border-accion-tenue-borde',
                  )}
                >
                  <span>{celda.dia}</span>
                  {celda.eventos.length > 0 && (
                    <span className="mx-auto mt-0.5 block w-fit rounded-full bg-accion px-1.5 nota leading-4 text-texto-sobre-accion" aria-hidden="true">
                      {celda.eventos.length}
                    </span>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {!hayEnElMes && <p className="cuerpo-s text-texto-suave">{T.mes.sinExamenes}</p>}

      {elegido && delDia.length > 0 && (
        <Aparecer>
          <section aria-label={T.mes.detalleDelDia(fechaLargaEs(elegido))} className="flex flex-col gap-2">
            <ListaDeExamenes eventos={delDia} curso={curso} />
          </section>
        </Aparecer>
      )}
    </div>
  )
}

/**
 * AP4 · El calendario de exámenes: las fechas que el docente ya cargó (por
 * alumno, AE), en una lista («Faltan N días») y en un mes. Según el perfil de
 * inicio (AN1): alumnos → por alumno; cursos → por curso (las fechas de sus
 * alumnos, por materia); los dos → con un conmutador. Desde cada fecha se va a
 * armar la tarea de esa materia: no se genera nada solo.
 */
export function CalendarioDeExamenes() {
  const { datos: plan, cargado } = usePlanDocente()
  const [alumnos, setAlumnos] = useState<ReturnType<typeof alumnosParaCalendario> | null>(null)
  const [error, setError] = useState(false)
  const [vista, setVista] = useState<'lista' | 'mes'>('lista')
  const [agrupar, setAgrupar] = useState<Agrupar | null>(null)
  const [perfil, setPerfil] = useState<PerfilDeInicio | null>(null)
  const [perfilLeido, setPerfilLeido] = useState(false)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage y matchMedia solo existen en el cliente; leerlos en render rompe la hidratación
    setPerfil(leerPerfilGuardado())
    setPerfilLeido(true)
    // A 390 la lista; con lugar, el mes.
    if (typeof window !== 'undefined' && window.matchMedia?.('(min-width: 768px)').matches) setVista('mes')
  }, [])

  useEffect(() => {
    let vigente = true
    void pedirJson<{ alumnos: Parameters<typeof alumnosParaCalendario>[0] }>('/api/teacher/alumnos').then((r) => {
      if (!vigente) return
      if ('error' in r) setError(true)
      else setAlumnos(alumnosParaCalendario(r.data.alumnos ?? []))
    })
    return () => {
      vigente = false
    }
  }, [])

  const perfilActual = perfilEfectivo(plan?.plan.modalidad ?? null, perfil)
  const grupo: Agrupar = agrupar ?? (perfilActual === 'alumnos' ? 'alumnos' : 'cursos')
  const destinoDeVolver =
    perfilActual === 'cursos'
      ? { nombre: NAVEGACION.docente.grupos, href: '/teacher?seccion=alumnos&vista=grupos' }
      : { nombre: NAVEGACION.docente.alumnos, href: '/teacher?seccion=alumnos&vista=alumnos' }
  const hoy = hoyArgentino()
  // El memo depende del día: una pestaña abierta de un día para otro recalcula los días que faltan.
  const eventos = useMemo(() => {
    void hoy // no se lee: es la clave del día, para que recalcule al cambiar de fecha
    return alumnos ? armarEventos(alumnos, new Date()) : null
  }, [alumnos, hoy])

  const cargando = !alumnos && !error || !cargado || !perfilLeido
  const lista = eventos ? (grupo === 'alumnos' ? eventos.porAlumno : eventos.porCurso) : []

  return (
    <div className="flex flex-col gap-4">
      <Link href={destinoDeVolver.href} className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline">
        {T.volver(destinoDeVolver.nombre)}
      </Link>
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{T.titulo}</h1>
        <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
      </header>

      {error ? (
        <p className="cuerpo-s text-flojo" role="alert">
          {T.fallo}
        </p>
      ) : cargando ? (
        <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
          <Cargando /> {T.cargando}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div role="group" aria-label={T.vista.etiqueta} className="flex gap-2">
              {(['lista', 'mes'] as const).map((opcion) => (
                <Boton key={opcion} variante="secundario" aria-pressed={vista === opcion} className="aria-pressed:border-texto" onClick={() => setVista(opcion)}>
                  {T.vista[opcion]}
                </Boton>
              ))}
            </div>
            {perfilActual === 'ambos' && (
              <div role="group" aria-label={T.agrupar.etiqueta} className="flex gap-2">
                {(['alumnos', 'cursos'] as const).map((opcion) => (
                  <Boton key={opcion} variante="secundario" aria-pressed={grupo === opcion} className="aria-pressed:border-texto" onClick={() => setAgrupar(opcion)}>
                    {T.agrupar[opcion]}
                  </Boton>
                ))}
              </div>
            )}
          </div>

          {lista.length === 0 ? (
            <EstadoVacio
              titulo={T.vacio}
              accion={
                <Boton asChild>
                  <Link href={destinoDeVolver.href}>{T.irA(destinoDeVolver.nombre)}</Link>
                </Boton>
              }
            />
          ) : (
            <Aparecer key={`${vista}-${grupo}`}>
              {vista === 'lista' ? (
                <ListaDeExamenes eventos={lista} curso={grupo === 'cursos'} />
              ) : (
                <MesDeExamenes eventos={lista} hoy={hoy} curso={grupo === 'cursos'} />
              )}
            </Aparecer>
          )}
        </>
      )}
    </div>
  )
}
