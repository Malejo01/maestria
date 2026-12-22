'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { BadgeCheck, Download } from 'lucide-react'
import { CargaFallida } from '@/components/carga-fallida'
import { formatDateTime, formatScore } from '@/components/classroom-report-parts'
import { BotonWhatsApp } from '@/components/docente/boton-whatsapp'
import { ContarComoLeFue } from '@/components/docente/contar-como-le-fue'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { NOTA_DE_APROBACION } from '@/lib/answer-grading'
import { mensajeComoLeFue, mensajeRecordatorio } from '@/lib/mensajes-whatsapp'
import { pedirJson } from '@/lib/pedir-json'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { cuantasPorFiltro, filasVisibles, type Columna, type Direccion, type EstadoDePlanilla, type FilaDePlanilla } from '@/lib/planilla-grupo'
import { MENSAJES_WHATSAPP, PAGINA_DEL_GRUPO } from '@/lib/textos'
import { cn } from '@/lib/utils'
import { BarraDePlanilla, CLASES_DE_TABLA as C, EncabezadoOrdenable, useEstadoDePlanilla } from './controles-de-planilla'
import { AccionesDeFila } from './acciones-de-fila'
import { EnVivo } from './en-vivo'
import { PreguntasDeLaTarea } from './preguntas-de-la-tarea'
import { descargarCsv, notaCsv } from './planilla-del-grupo'
import type { DatosDelRecordatorio } from './quien-falta'
import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import Link from 'next/link'
import { urlDeRevisionDelAlumno } from '@/lib/revision-del-alumno'
import { vacioDeQuienHizo } from '@/lib/quien-hizo'

const T = PAGINA_DEL_GRUPO.tareas.planilla
const TP = PAGINA_DEL_GRUPO.planilla
const W = MENSAJES_WHATSAPP.botones
/** EQB2.2 · Por debajo de `sm` cada celda es una línea de la tarjeta: «etiqueta  valor». */
const CELDA_DE_TARJETA = 'max-sm:col-span-2 max-sm:grid max-sm:grid-cols-subgrid max-sm:border-b-0 max-sm:px-0 max-sm:py-1'
/** El rótulo de cada dato en la tarjeta: texto real (lo leen los lectores de pantalla); desde `sm` lo dice el encabezado. */
function Rotulo({ children }: { children: string }) {
  return <span className="nota text-texto-suave sm:hidden">{children}</span>
}

/** EQB2.2b · Por debajo de `sm` el encabezado no está: el orden se elige acá, con los mismos criterios. */
function OrdenEnCelular({ estado, onCambiar }: { estado: EstadoDePlanilla; onCambiar: (e: EstadoDePlanilla) => void }) {
  const id = useId()
  const criterios: { columna: Columna; etiqueta: string }[] = [
    { columna: 'alumno', etiqueta: T.alumno },
    { columna: 'resueltos', etiqueta: T.intentos },
    { columna: 'mejor', etiqueta: T.nota },
    { columna: 'actividad', etiqueta: T.ultima },
  ]
  return (
    <div className="flex flex-col gap-1 sm:hidden">
      <label htmlFor={id} className="nota font-semibold text-texto-suave">
        {T.ordenarPor}
      </label>
      <select
        id={id}
        value={`${estado.orden}|${estado.dir}`}
        onChange={(e) => {
          const [orden, dir] = e.target.value.split('|') as [Columna, Direccion]
          onCambiar({ ...estado, orden, dir })
        }}
        className="cuerpo-s h-11 rounded-md border border-borde-control bg-superficie-tarjeta px-3 text-texto"
      >
        {criterios.flatMap(({ columna, etiqueta }) =>
          (['asc', 'desc'] as const).map((dir) => (
            <option key={`${columna}|${dir}`} value={`${columna}|${dir}`}>
              {T.ordenOpcion(etiqueta, dir)}
            </option>
          )),
        )}
      </select>
    </div>
  )
}

/** El botón «Ver quién hizo» / «Ocultar» de esta planilla: el que la controla, o el que la precede si se abrió suelta. */
function botonDeLaPlanilla(raiz: HTMLElement): HTMLElement | null {
  const controla = raiz.closest<HTMLElement>('[data-planilla-abierta]')
  if (controla?.id) {
    const b = document.querySelector<HTMLElement>(`[aria-controls="${controla.id}"]`)
    if (b) return b
  }
  const previo = raiz.previousElementSibling
  return previo instanceof HTMLElement && previo.tagName === 'BUTTON' ? previo : null
}

/** Una fila de GET /api/teacher/classrooms/[id]/assignments/[assignmentId]. */
export interface AlumnoEnTarea {
  memberId: number
  userId: string
  nombre: string
  verificado: boolean
  intentos: number
  mejor: number | null
  promedio: number | null
  ultimo: string | null
  /** BM2b: los aciertos del mejor intento (null si no hay ninguno calificado). */
  aciertos?: { correctas: number; total: number } | null
  /** EQB3.2 · Hecha, empezó (adentro sin entregar) o sin empezar; sin el dato (ruta vieja), se deduce de los intentos. */
  estado?: 'hecha' | 'empezo' | 'sin_empezar'
  respondidas?: number | null
  total?: number | null
}

/** EQB3.2 · «Hecha», «Empezó (3 de 5)» o «Sin empezar». */
export function estadoDeAlumno(a: Pick<AlumnoEnTarea, 'intentos' | 'estado'>): 'hecha' | 'empezo' | 'sin_empezar' {
  return a.estado ?? (a.intentos > 0 ? 'hecha' : 'sin_empezar')
}
export function textoDeEstado(a: AlumnoEnTarea, disponible = true): string {
  const e = estadoDeAlumno(a)
  if (!disponible) return e === 'hecha' ? T.estado.hecha : T.estado.noSeSabe
  return e === 'hecha' ? T.estado.hecha : e === 'empezo' ? T.estado.empezo(a.respondidas ?? null, a.total ?? null) : T.estado.sinEmpezar
}

type FilaDeTarea = FilaDePlanilla & { alumno: AlumnoEnTarea }

/**
 * Para la tarea, "Promedio" y "Debajo de 6" miran la MEJOR nota: es la que
 * cuenta para el docente (la misma que usa el promedio del curso de la tarjeta).
 */
export function filasDeTarea(alumnos: AlumnoEnTarea[], conEstado = true): FilaDeTarea[] {
  return alumnos.map((alumno) => ({
    nombre: alumno.nombre,
    resueltos: alumno.intentos,
    promedio: alumno.mejor,
    mejor: alumno.mejor,
    ultimaActividad: alumno.ultimo,
    // EQB5.4 · La fila no trae temas por alumno (la ruta de la tarea no los devuelve): sin consulta nueva, `reforzar` va vacío.
    temasFlojos: 0,
    ...(conEstado ? { estado: estadoDeAlumno(alumno) } : {}),
    alumno,
  }))
}

/**
 * M4: la planilla de UNA tarea —quién la hizo, cuántas veces, con qué nota—,
 * con el mismo orden, búsqueda y filtros que la del grupo. Su estado va en la
 * URL con el prefijo `t-`, para no pisar el de la planilla del grupo.
 */
export function PlanillaDeTarea({
  grupoId,
  tareaId,
  titulo,
  mensaje,
  cerrada = false,
  materiaId = null,
  particular = false,
}: {
  /** EQB1.2 · Docente particular: el vacío no habla de «grupo». */
  particular?: boolean
  /** CI4 · La materia del grupo: «Armarle una tarea» desde el menú de la fila la lleva. */
  materiaId?: number | null
  grupoId: number
  tareaId: number
  titulo: string
  /** AO5 · Con esto, cada fila trae su botón de WhatsApp (recordarle o contarle cómo le fue). */
  mensaje?: DatosDelRecordatorio
  /** AO7 · Cerrada o vencida: no se ofrece «Recordarle» a quien no la hizo. */
  cerrada?: boolean
}) {
  const [alumnos, setAlumnos] = useState<AlumnoEnTarea[] | null>(null)
  const [materia, setMateria] = useState<string | null>(null)
  // EQB1.2 · Los invitados que todavía no entraron: faltan, aunque no haya ningún alumno adentro.
  const [invitados, setInvitados] = useState(0)
  // Sin «En vivo» (la ruta lo avisa con `false`) no se sabe quién empezó: sin chips ni resumen nuevos.
  const [estadoDisponible, setEstadoDisponible] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { estado, cambiar } = useEstadoDePlanilla('t-')

  const [vuelta, setVuelta] = useState(0)
  const raizRef = useRef<HTMLDivElement>(null)
  const idTitulo = useId()
  const idFinDeLista = useId()
  const cargada = alumnos !== null
  const leer = useCallback(() => setVuelta((n) => n + 1), [])

  useEffect(() => {
    let vigente = true
    void pedirJson<{ alumnos: AlumnoEnTarea[]; estadoDisponible?: boolean; invitados?: unknown[]; tarea?: { materia?: string | null } }>(`/api/teacher/classrooms/${grupoId}/assignments/${tareaId}`).then((respuesta) => {
      if (!vigente) return
      if ('error' in respuesta) setError(errorParaMostrar(respuesta))
      else {
        setError(null)
        setAlumnos(respuesta.data.alumnos ?? [])
        setInvitados(Array.isArray(respuesta.data.invitados) ? respuesta.data.invitados.length : 0)
        setEstadoDisponible(respuesta.data.estadoDisponible !== false)
        setMateria(respuesta.data.tarea?.materia ?? null)
      }
    })
    return () => {
      vigente = false
    }
  }, [grupoId, tareaId, vuelta])

  // EQB6.3 · H06: la región de la planilla se nombra con su título visible (`aria-labelledby`), y Escape la oculta.
  // La región la pone quien monta la planilla (`data-planilla-abierta`); si no hay, la raíz misma lo es.
  useEffect(() => {
    const raiz = raizRef.current
    if (!raiz || !cargada) return
    const region = (raiz.closest('[data-planilla-abierta]') as HTMLElement | null) ?? raiz
    const anterior = { rol: region.getAttribute('role'), nombre: region.getAttribute('aria-label') }
    if (region === raiz) region.setAttribute('role', 'region')
    region.setAttribute('aria-labelledby', idTitulo)
    region.removeAttribute('aria-label')
    function alTeclear(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.defaultPrevented || !region.contains(e.target as Node)) return
      // Un menú o un diálogo abierto desde la planilla cierra con su propio Escape.
      if (document.querySelector('[role="menu"], [role="dialog"], [role="alertdialog"]')) return
      const boton = botonDeLaPlanilla(raiz as HTMLElement)
      if (!boton) return
      e.preventDefault()
      boton.click()
      boton.focus()
    }
    region.addEventListener('keydown', alTeclear)
    return () => {
      region.removeEventListener('keydown', alTeclear)
      region.removeAttribute('aria-labelledby')
      if (anterior.nombre !== null) region.setAttribute('aria-label', anterior.nombre)
      if (region === raiz && anterior.rol === null) region.removeAttribute('role')
    }
  }, [cargada, idTitulo])

  const todas = useMemo(() => filasDeTarea(alumnos ?? [], estadoDisponible), [alumnos, estadoDisponible])
  const visibles = useMemo(() => filasVisibles(todas, estado), [todas, estado])
  const cuantas = useMemo(() => cuantasPorFiltro(todas), [todas])

  if (error && !alumnos) return <CargaFallida que={T.queCargamos} detalle={error} onReintentar={leer} />
  if (!alumnos) {
    return (
      <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
        <Cargando /> {T.cargando}
      </p>
    )
  }

  // Quién falta: quien no entregó y los invitados que no entraron.
  const faltan = alumnos.filter((a) => a.intentos === 0).length + invitados
  const vacio = vacioDeQuienHizo({ alumnos: alumnos.length, invitados })

  function descargar() {
    const seguro = titulo.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()
    descargarCsv(`tarea-${seguro}.csv`, [
      [...T.columnas],
      ...visibles.map(({ alumno }) => [
        alumno.nombre,
        String(alumno.intentos),
        notaCsv(alumno.mejor),
        notaCsv(alumno.promedio),
        alumno.ultimo ? formatDateTime(alumno.ultimo) : '',
        textoDeEstado(alumno, estadoDisponible),
      ]),
    ])
  }

  return (
    <div ref={raizRef} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={idTitulo} className="cuerpo-s font-bold text-texto">{T.titulo(titulo)}</h3>
        <Boton variante="secundario" disabled={visibles.length === 0} onClick={descargar}>
          <Download aria-hidden="true" strokeWidth={TRAZO_ICONO} />
          {T.descargar}
        </Boton>
      </div>
      {/* AO1: lo que rinde cada alumno ahora mismo. */}
      {/* EQB1.2 · Sin ningún alumno adentro nadie puede estar rindiendo: no se dice que se busca a uno. */}
      <EnVivo key={tareaId} grupoId={grupoId} tareaId={tareaId} buscandoAlumno={alumnos.length > 0} />
      {alumnos.length === 0 ? (
        <p className="cuerpo-s text-texto-suave">{vacio === 'sinEntrar' ? T.vacioSinEntrar : particular ? T.vacioParticular : T.vacio}</p>
      ) : (
        <>
          <BarraDePlanilla
            estado={estado}
            onCambiar={cambiar}
            filtros={[
              { id: 'todos', etiqueta: T.filtros.todos(cuantas.todos) },
              { id: 'nada', etiqueta: T.filtros.nada(cuantas.nada) },
              ...(estadoDisponible
                ? [
                    { id: 'empezaron' as const, etiqueta: T.filtros.empezaron(cuantas.empezaron) },
                    { id: 'sinEmpezar' as const, etiqueta: T.filtros.sinEmpezar(cuantas.sinEmpezar) },
                  ]
                : []),
              { id: 'debajo', etiqueta: T.filtros.debajo(NOTA_DE_APROBACION, cuantas.debajo) },
            ]}
          />
          {faltan > 0 && (
            <p className="cuerpo-s font-semibold text-texto" data-faltan-resumen="">
              {estadoDisponible ? T.faltanResumen(faltan, cuantas.empezaron, cuantas.sinEmpezar + invitados) : PAGINA_DEL_GRUPO.tareas.quienFalta(faltan)}
            </p>
          )}
          <p className="nota text-texto-suave" aria-live="polite">
            {TP.mostrando(visibles.length, todas.length)}
          </p>
          <OrdenEnCelular estado={estado} onCambiar={cambiar} />
          {/* EQB6.3 · H06: tres paradas de Tab por fila; este enlace salta toda la lista. */}
          <a
            href={`#${idFinDeLista}`}
            onClick={(e) => {
              e.preventDefault()
              document.getElementById(idFinDeLista)?.focus()
            }}
            className="cuerpo-s self-start rounded-sm px-1 font-semibold text-accion underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-foco"
            data-saltar-la-lista=""
          >
            {T.saltarLaLista}
          </a>
          <TablaConScroll etiqueta={T.titulo(titulo)} className={C.contenedor}>
            {/* EQB2.2 · Desde `sm` es tabla; por debajo, cada alumno es una tarjeta (nombre, estado y nota a la vista; las etiquetas salen de `data-etiqueta`). */}
            <table className={cn(C.tabla, 'sm:min-w-[520px] max-sm:block max-sm:min-w-0')} data-planilla-de-tarea-tabla="" role="table">
              <caption className="sr-only">{T.titulo(titulo)}</caption>
              <thead className="max-sm:hidden" role="rowgroup">
                <tr role="row">
                  <EncabezadoOrdenable columna="alumno" etiqueta={T.alumno} estado={estado} onCambiar={cambiar} className={C.esquina} />
                  <th scope="col" role="columnheader" className={cn(C.encabezado, 'nota px-3 py-2 text-left font-semibold uppercase tracking-wider text-texto-suave')}>{T.estado.columna}</th>
                  <EncabezadoOrdenable columna="resueltos" etiqueta={T.intentos} estado={estado} onCambiar={cambiar} className={C.encabezado} />
                  <EncabezadoOrdenable columna="mejor" etiqueta={T.nota} estado={estado} onCambiar={cambiar} className={C.encabezado} />
                  <EncabezadoOrdenable columna="actividad" etiqueta={T.ultima} estado={estado} onCambiar={cambiar} className={C.encabezado} />
                </tr>
              </thead>
              <tbody role="rowgroup" className="max-sm:flex max-sm:flex-col max-sm:gap-2 max-sm:p-2">
                {visibles.length === 0 && (
                  <tr role="row">
                    <td role="cell" colSpan={5} className={cn(C.celda, 'cuerpo-s text-texto-suave')}>
                      {TP.ningunoCoincide}
                    </td>
                  </tr>
                )}
                {visibles.map(({ alumno }) => (
                  <tr key={alumno.memberId} role="row" className="max-sm:relative max-sm:grid max-sm:grid-cols-[auto_1fr] max-sm:gap-x-3 max-sm:rounded-md max-sm:border max-sm:border-borde max-sm:bg-superficie-tarjeta max-sm:p-3" data-fila-de-alumno="">
                    <th scope="row" role="rowheader" className={cn(C.celda, C.primeraCelda, 'pr-14 text-left font-medium text-texto sm:pr-3 max-sm:static max-sm:col-span-2 max-sm:border-b-0 max-sm:p-0')}>
                      <span className="flex items-center gap-1.5">
                        {alumno.intentos > 0 ? (
                          // CE5 · Quien entregó: su nombre abre sus respuestas en esta tarea.
                          <Link href={urlDeRevisionDelAlumno(alumno.userId, tareaId)} aria-label={T.verRespuestasDe(alumno.nombre)} data-ver-respuestas className="text-accion hover:text-accion-hover hover:underline">
                            {alumno.nombre}
                          </Link>
                        ) : (
                          alumno.nombre
                        )}
                        {alumno.verificado && <BadgeCheck className="size-4 shrink-0 text-logrado" aria-label={TP.verificada} />}
                        <AccionesDeFila nombre={alumno.nombre} userId={alumno.userId} tareaId={tareaId} materiaId={materiaId} entrego={alumno.intentos > 0}
                          recordatorio={mensaje && alumno.intentos === 0 && !cerrada ? mensajeRecordatorio({ nombre: alumno.nombre, ...mensaje }) : undefined}
                        />
                      </span>
                      {mensaje && (
                        <span className="mt-1 block font-normal">
                          {alumno.intentos === 0 ? (
                            cerrada ? null : (
                              // Por debajo de `sm` «Recordarle» y «Copiar el mensaje» van en el menú «…» de la fila.
                              <span className="max-sm:hidden" data-recordarle-en-fila>
                                <BotonWhatsApp etiqueta={W.recordarle} para={alumno.nombre} mensaje={mensajeRecordatorio({ nombre: alumno.nombre, ...mensaje })} />
                              </span>
                            )
                          ) : (
                            <ContarComoLeFue
                              etiqueta={W.contarComoLeFue}
                              para={alumno.nombre}
                              mensaje={mensajeComoLeFue({ nombre: alumno.nombre, tarea: mensaje.tarea, mejor: alumno.mejor, reforzar: [], materia: materia ?? mensaje.tarea, aciertos: alumno.aciertos ?? null })}
                            />
                          )}
                        </span>
                      )}
                    </th>
                    <td role="cell" className={cn(C.celda, 'font-medium', CELDA_DE_TARJETA)} data-estado-de-alumno={estadoDeAlumno(alumno)}><Rotulo>{T.estado.columna}</Rotulo> {textoDeEstado(alumno, estadoDisponible)}</td>
                    <td role="cell" className={cn(C.celda, 'tabular-nums', CELDA_DE_TARJETA)}><Rotulo>{T.intentos}</Rotulo> {alumno.intentos}</td>
                    <td role="cell" className={cn(C.celda, 'font-semibold tabular-nums', CELDA_DE_TARJETA)}><Rotulo>{T.nota}</Rotulo> {formatScore(alumno.mejor, false)}</td>
                    <td role="cell" className={cn(C.celda, 'whitespace-nowrap text-texto-suave', CELDA_DE_TARJETA)}><Rotulo>{T.ultima}</Rotulo> {formatDateTime(alumno.ultimo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TablaConScroll>
          <span id={idFinDeLista} tabIndex={-1} aria-hidden="true" className="block h-0 outline-none" />
          {/* CL3: bajo la tabla, para que lo ya dibujado no salte. */}
          <PreguntasDeLaTarea key={tareaId} grupoId={grupoId} tareaId={tareaId} />
        </>
      )}
    </div>
  )
}
