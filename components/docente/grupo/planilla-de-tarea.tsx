'use client'

import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { BadgeCheck, Download } from 'lucide-react'
import { CargaFallida } from '@/components/carga-fallida'
import { formatDateTime, formatScore } from '@/components/classroom-report-parts'
import { AccionesDelLink } from '@/components/docente/acciones-del-link'
import { BotonWhatsApp } from '@/components/docente/boton-whatsapp'
import { ContarComoLeFue } from '@/components/docente/contar-como-le-fue'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { NOTA_DE_APROBACION } from '@/lib/answer-grading'
import { mensajeComoLeFue, mensajeRecordatorio } from '@/lib/mensajes-whatsapp'
import { fechaYHoraNumAR } from '@/lib/fecha-ar'
import { pedirJson } from '@/lib/pedir-json'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { cuantasPorFiltro, filasVisibles, type EstadoDePlanilla, type FilaDePlanilla } from '@/lib/planilla-grupo'
import { faltaCorregirDe, FALTA_CORREGIR, MENSAJES_WHATSAPP, NOTA_PARCIAL, NOTA_PARCIAL_EN_DETALLE, OTRO_INTENTO, PAGINA_DEL_GRUPO, vocabularioDe, type Vocabulario } from '@/lib/textos'
import { cn } from '@/lib/utils'
import { BarraDePlanilla, CLASES_DE_TABLA as C, EncabezadoOrdenable, useEstadoDePlanilla } from './controles-de-planilla'
import { AccionesDeFila } from './acciones-de-fila'
import { DarOtroIntento } from './dar-otro-intento'
import { CELDA_DE_TARJETA, OrdenEnTarjetas, Rotulo, TABLA_EN_PAPEL } from './tarjetas-de-planilla'
import { EnVivo } from './en-vivo'
import { PreguntasDeLaTarea } from './preguntas-de-la-tarea'
import { descargarCsv, notaCsv } from './planilla-del-grupo'
import type { DatosDelRecordatorio } from './quien-falta'
import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import Link from 'next/link'
import { urlDeRevisionDelAlumno } from '@/lib/revision-del-alumno'
import { vacioDeQuienHizo } from '@/lib/quien-hizo'
import { primerNombreDe } from '@/lib/nombres-cortos'
import { resumenDeTarea } from '@/lib/resumen-de-tarea'

const T = PAGINA_DEL_GRUPO.tareas.planilla
const TP = PAGINA_DEL_GRUPO.planilla
const W = MENSAJES_WHATSAPP.botones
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
  /** EQB8.1 · Los temas en los que anda flojo en esta tarea (ruta vieja o sin datos de tema: vacío). */
  temasFlojos?: string[]
  /** EQB39.2 · Respuestas sin corregir en sus intentos: la nota es parcial. */
  porCorregir?: number
  /** EQC8.2 · No la entregó y llegó al grupo cuando ya había vencido. */
  entroDespues?: boolean
  /** EQB40.1b · Lo pendiente que puede mover su promedio. */
  porCorregirDelPromedio?: number
  /** EQB3.2 · Hecha, empezó (adentro sin entregar) o sin empezar; sin el dato (ruta vieja), se deduce de los intentos. */
  estado?: 'hecha' | 'empezo' | 'sin_empezar'
  /** EQE6.1 · No le queda nada por hacer en la tarea: se le puede dar otro intento (o más tiempo). */
  sePuedeDarOtro?: boolean
  /** EQE6.1 · La tarea cerró, pero esta persona tiene hasta esta fecha. */
  plazoPropio?: string
  respondidas?: number | null
  total?: number | null
}

/** EQB3.2 · «Hecha», «Empezó (3 de 5)» o «Sin empezar». */
export function estadoDeAlumno(a: Pick<AlumnoEnTarea, 'intentos' | 'estado'>): 'hecha' | 'empezo' | 'sin_empezar' {
  return a.estado ?? (a.intentos > 0 ? 'hecha' : 'sin_empezar')
}
export function textoDeEstado(a: AlumnoEnTarea, disponible = true, cerrada = false, aunEntrega = false): string {
  const e = estadoDeAlumno(a)
  // EQE6.1 · Con su propio plazo, para esta persona sigue abierta.
  if (a.plazoPropio) cerrada = false
  // Un diagnóstico recién cerrado todavía recibe a quien lo estaba haciendo (sin «En vivo» no se sabe quién: no se afirma).
  if (aunEntrega && (e === 'empezo' || !disponible)) cerrada = false
  // EQD6.1 · Cerrada, quien no entregó ya no está «sin empezar»: la misma cuenta que «Quién falta» (EQC8.2).
  if (cerrada && a.intentos === 0 && !a.entroDespues) return e === 'empezo' ? T.estado.noEntregoEmpezada : T.estado.noEntrego
  if (!disponible) return e === 'hecha' ? T.estado.hecha : T.estado.noSeSabe
  return e === 'hecha' ? T.estado.hecha : e === 'empezo' ? T.estado.empezo(a.respondidas ?? null, a.total ?? null) : T.estado.sinEmpezar
}

const conSuPlazo = (a: Pick<AlumnoEnTarea, 'plazoPropio'>) => (a.plazoPropio ? { hasta: new Date(a.plazoPropio) } : {})

/** EQB36.1b · Entregó y no hay nada calificado: no hay nota todavía. */
const faltaCorregir = (a: Pick<AlumnoEnTarea, 'intentos' | 'mejor'>) => a.intentos > 0 && a.mejor === null

/** «Falta corregir» o «N por corregir», con su enlace a las respuestas de ese alumno en esta tarea (EQB37.1). */
function PorCorregir({ alumno, tareaId }: { alumno: AlumnoEnTarea; tareaId: number }) {
  if (faltaCorregir(alumno)) {
    return (
      <Link href={urlDeRevisionDelAlumno(alumno.userId, tareaId)} aria-label={faltaCorregirDe(alumno.nombre)} className="inline-flex min-h-11 items-center text-accion underline hover:text-accion-hover">
        {FALTA_CORREGIR}
      </Link>
    )
  }
  if ((alumno.porCorregir ?? 0) === 0) return null
  return (
    <Link href={urlDeRevisionDelAlumno(alumno.userId, tareaId)} aria-label={NOTA_PARCIAL.irA(alumno.porCorregir!, alumno.nombre)} className="nota flex min-h-11 items-center font-semibold text-accion underline hover:text-accion-hover">
      {NOTA_PARCIAL.porCorregir(alumno.porCorregir!)}
    </Link>
  )
}

/** EQD6.1 · Arriba de una tarea cerrada: cómo terminó y qué se hace con eso. Solo lo que haya. */
function ResumenDeCerrada({ tareaId, resumen, erradas }: { tareaId: number; resumen: ReturnType<typeof resumenDeTarea>; erradas: { erradas: number; repaso: string | null } | null }) {
  const R = T.resumenCerrada
  const { entregaron, faltan, porCorregir, unico } = resumen
  const muyErradas = erradas?.erradas ?? 0
  if (entregaron + faltan === 0 && porCorregir === 0 && muyErradas === 0) return null
  const enlace = 'inline-flex min-h-11 items-center font-semibold text-accion underline hover:text-accion-hover'
  return (
    <ul role="list" aria-label={R.titulo} className="cuerpo-s flex flex-col gap-1 rounded-md border border-borde bg-superficie-suave px-3 py-2 text-texto" data-resumen-de-cerrada="">
      {entregaron + faltan > 0 && (
        <li className="py-1 font-semibold">
          {PAGINA_DEL_GRUPO.tareas.entregaronDe(entregaron, entregaron + faltan)}
        </li>
      )}
      {porCorregir > 0 && (
        <li className="flex flex-wrap items-center gap-x-3">
          <span>{NOTA_PARCIAL.porCorregir(porCorregir)}</span>
          <Link href={unico ? urlDeRevisionDelAlumno(unico, tareaId) : `/teacher/correcciones?tarea=${tareaId}`} className={enlace}>
            {R.corregir(porCorregir)}
          </Link>
        </li>
      )}
      {erradas && erradas.erradas > 0 && (
        <li className="flex flex-wrap items-center gap-x-3">
          <span className="py-1">{R.erradas(erradas.erradas)}</span>
          {erradas.repaso && (
            <Link href={erradas.repaso} className={enlace}>
              {R.repaso}
            </Link>
          )}
        </li>
      )}
    </ul>
  )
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
    temasFlojos: alumno.temasFlojos?.length ?? 0,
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
  aunEntrega = false,
  abreEl,
  materiaId = null,
  particular = false,
  vocabulario: v = vocabularioDe(null),
  idTitulo,
  codigo,
  recordatorioDelLink,
  tituloH2 = false,
  sinDestinatarios,
  esDiagnostico = false,
}: {
  /** EQC15.2 · Un diagnóstico no lleva nota: ni columna, ni promedio, ni «Debajo de», como su tarjeta y su reporte. */
  esDiagnostico?: boolean
  /** EQB30.2 · Qué decir cuando no la recibe nadie (ni alumnos ni invitados). */
  sinDestinatarios?: string
  /** EQB25.1 · La tarea para «Mandarle el link» cuando no hay `mensaje` (tarea para un solo alumno: sin botones por fila). */
  recordatorioDelLink?: DatosDelRecordatorio
  /** EQB25.1 · «Quién hizo» va apenas después del h1: su título es h2 (se ve igual). */
  tituloH2?: boolean
  /** EQB24.1 · El código del grupo, para «Mandarle el link»; sin él (grupo cerrado) no se ofrece. */
  codigo?: string
  /** EQB6.3b · El id del título: la región que monta la planilla se nombra con él (`aria-labelledby`). */
  idTitulo?: string
  /** EQB1.2 · Docente particular: el vacío no habla de «grupo». */
  particular?: boolean
  /** EQB18.3 · En curso, «curso» donde el resto dice «grupo». */
  vocabulario?: Vocabulario
  /** CI4 · La materia del grupo: «Armarle una tarea» desde el menú de la fila la lleva. */
  materiaId?: number | null
  grupoId: number
  tareaId: number
  titulo: string
  /** AO5 · Con esto, cada fila trae su botón de WhatsApp (recordarle o contarle cómo le fue). */
  mensaje?: DatosDelRecordatorio
  /** AO7 · Cerrada o vencida: no se ofrece «Recordarle» a quien no la hizo. */
  cerrada?: boolean
  /** EQD6.1 · Diagnóstico recién cerrado: quien lo empezó todavía puede entregarlo (`puedeEntregarDiagnostico`). */
  aunEntrega?: boolean
  /** EQB14.1 · Tarea programada: la fecha en que abre («25/12»). Sin abrir no hay a quién recordarle ni quién falte. */
  abreEl?: string
}) {
  const sinRecordar = cerrada || Boolean(abreEl)
  const [alumnos, setAlumnos] = useState<AlumnoEnTarea[] | null>(null)
  // EQB1.2 · Los invitados que todavía no entraron: faltan, aunque no haya ningún alumno adentro.
  const [invitados, setInvitados] = useState<{ nombre: string; entroDespues?: boolean }[]>([])
  // Sin «En vivo» (la ruta lo avisa con `false`) no se sabe quién empezó: sin chips ni resumen nuevos.
  const [estadoDisponible, setEstadoDisponible] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { estado, cambiar } = useEstadoDePlanilla('t-')
  // EQB17.4 · Sin abrir no hay filtros a la vista: uno que venga en la URL tampoco esconde filas.
  const filtrado = useMemo<EstadoDePlanilla>(() => {
    // EQC15.2 · En un diagnóstico, tampoco se ordena ni se filtra por nota desde la URL.
    const sinNota: EstadoDePlanilla = !esDiagnostico
      ? estado
      : { ...estado, ...(estado.orden === 'mejor' || estado.orden === 'promedio' ? { orden: 'alumno', dir: 'asc' } : {}), ...(estado.filtro === 'debajo' ? { filtro: 'todos' } : {}) }
    if (abreEl) return { ...sinNota, filtro: 'todos', busqueda: '' }
    // EQD6.1 · Cerrada no está el chip «Sin empezar»: guardado en la URL, no esconde filas.
    return cerrada && sinNota.filtro === 'sinEmpezar' ? { ...sinNota, filtro: 'todos' } : sinNota
  }, [estado, abreEl, esDiagnostico, cerrada])

  const [vuelta, setVuelta] = useState(0)
  // EQE6.1 · A quién se le está dando otro intento, y el aviso de que ya está.
  const [vencida, setVencida] = useState(false)
  const [dando, setDando] = useState<{ alumno: AlumnoEnTarea; volverA: HTMLElement | null } | null>(null)
  const [avisoDeOtro, setAvisoDeOtro] = useState('')
  const [quitandoPlazo, setQuitandoPlazo] = useState(false)
  async function quitarPlazo(alumno: AlumnoEnTarea) {
    if (quitandoPlazo) return
    setQuitandoPlazo(true)
    setAvisoDeOtro('')
    const r = await pedirJson(`/api/teacher/classrooms/${grupoId}/assignments/${tareaId}/otro-intento`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: alumno.userId }),
    })
    setQuitandoPlazo(false)
    setAvisoDeOtro('error' in r ? r.error || OTRO_INTENTO.noSePudo : OTRO_INTENTO.quitado(alumno.nombre))
    if (!('error' in r)) leer()
  }
  const [erradas, setErradas] = useState<{ erradas: number; repaso: string | null } | null>(null)
  const idFinDeLista = useId()
  const leer = useCallback(() => setVuelta((n) => n + 1), [])

  useEffect(() => {
    let vigente = true
    void pedirJson<{ alumnos: AlumnoEnTarea[]; vencida?: boolean; estadoDisponible?: boolean; invitados?: { nombre: string; entroDespues?: boolean }[] }>(`/api/teacher/classrooms/${grupoId}/assignments/${tareaId}`).then((respuesta) => {
      if (!vigente) return
      if ('error' in respuesta) setError(errorParaMostrar(respuesta))
      else {
        setError(null)
        setAlumnos(respuesta.data.alumnos ?? [])
        setInvitados(Array.isArray(respuesta.data.invitados) ? respuesta.data.invitados : [])
        setEstadoDisponible(respuesta.data.estadoDisponible !== false)
        setVencida(respuesta.data.vencida === true)
      }
    })
    return () => {
      vigente = false
    }
  }, [grupoId, tareaId, vuelta])

  const todas = useMemo(() => filasDeTarea(alumnos ?? [], estadoDisponible), [alumnos, estadoDisponible])
  const visibles = useMemo(() => filasVisibles(todas, filtrado), [todas, filtrado])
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
  // EQC8.2 · Quien llegó después del vencimiento no «falta»: es la misma cuenta que la fila de «Para hoy» y la tarjeta.
  const sinEntrar = invitados.filter((i) => !i.entroDespues).length
  const resumen = resumenDeTarea(alumnos, invitados)
  const { faltan } = resumen
  const llegaronTarde = alumnos.filter((a) => a.entroDespues).length + invitados.length - sinEntrar
  const porEstado = llegaronTarde > 0 ? cuantasPorFiltro(todas.filter((f) => !f.alumno.entroDespues)) : cuantas
  const vacio = vacioDeQuienHizo({ alumnos: alumnos.length, invitados: invitados.length })
  // EQB24.1 · Un solo destinatario sin entregas: se lo nombra y se le manda el link, sin tabla ni filtros.
  // Si ya empezó queda la tabla: dice por dónde va.
  const unico = alumnos.length + invitados.length === 1 && faltan === 1 && !sinRecordar && alumnos[0]?.estado !== 'empezo' ? (alumnos[0] ?? invitados[0]).nombre : null

  const datosDelLink = mensaje ?? recordatorioDelLink
  const Titulo = tituloH2 ? 'h2' : 'h3'

  // EQB30.2 · Sin nadie no hay qué descargar ni quién rinda.
  if (sinDestinatarios && alumnos.length + invitados.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <Titulo id={idTitulo} className="cuerpo-s font-bold text-texto">{T.titulo(titulo)}</Titulo>
        {abreEl && <p className="cuerpo-s rounded-lg border border-borde bg-superficie-suave p-4">{T.programadaSinAbrir(abreEl)}</p>}
        <p className="cuerpo-s text-texto-suave">{sinDestinatarios}</p>
      </div>
    )
  }

  function descargar() {
    const seguro = titulo.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()
    // EQB39.2 · La columna va al final y solo si alguna nota es parcial.
    const conPendientes = visibles.some(({ alumno }) => (alumno.porCorregir ?? 0) > 0 || (esDiagnostico && faltaCorregir(alumno)))
    // EQC15.2 · «Mejor nota» y «Promedio» son la tercera y la cuarta columna.
    const sinNotas = <V,>(fila: V[]) => (esDiagnostico ? fila.filter((_, i) => i !== 2 && i !== 3) : fila)
    const conPromedioParcial = !esDiagnostico && visibles.some(({ alumno }) => (alumno.porCorregirDelPromedio ?? 0) > 0)
    descargarCsv(`tarea-${seguro}.csv`, [
      [...sinNotas([...T.columnas]), ...(conPendientes ? [NOTA_PARCIAL.columnaCsv] : []), ...(conPromedioParcial ? [NOTA_PARCIAL_EN_DETALLE.columnaDelPromedio] : [])],
      ...visibles.map(({ alumno }) => [
        ...sinNotas([
        alumno.nombre,
        String(alumno.intentos),
        faltaCorregir(alumno) ? FALTA_CORREGIR : notaCsv(alumno.mejor),
        notaCsv(alumno.promedio),
        alumno.ultimo ? formatDateTime(alumno.ultimo) : '',
        textoDeEstado(alumno, estadoDisponible, cerrada, aunEntrega),
        ]),
        ...(conPendientes ? [alumno.porCorregir ? String(alumno.porCorregir) : esDiagnostico && faltaCorregir(alumno) ? FALTA_CORREGIR : ''] : []),
        ...(conPromedioParcial ? [alumno.porCorregirDelPromedio ? String(alumno.porCorregirDelPromedio) : ''] : []),
      ]),
    ])
  }

  return (
    <div className="flex flex-col gap-3 print:[&_[data-hay-mas]]:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Titulo id={idTitulo} className="cuerpo-s font-bold text-texto">{T.titulo(titulo)}</Titulo>
        {!unico && (
          <Boton variante="secundario" disabled={visibles.length === 0} onClick={descargar}>
            <Download aria-hidden="true" strokeWidth={TRAZO_ICONO} />
            {T.descargar}
          </Boton>
        )}
      </div>
      {unico && (
        <div className="flex flex-col gap-2" data-uno-sin-entregar>
          <p className="cuerpo-s text-texto">{T.unoNoLaHizo(primerNombreDe(unico).trim() || unico)}</p>
          {codigo && <AccionesDelLink nombre={unico} codigo={codigo} mensaje={datosDelLink && mensajeRecordatorio({ nombre: unico, ...datosDelLink })} />}
        </div>
      )}
      {cerrada && !abreEl && alumnos.length + invitados.length > 0 && <ResumenDeCerrada tareaId={tareaId} resumen={resumen} erradas={erradas} />}
      {/* AO1: lo que rinde cada alumno ahora mismo. */}
      {/* EQB1.2 · Sin ningún alumno adentro nadie puede estar rindiendo: no se dice que se busca a uno. */}
      {/* EQB17.4 · Programada: nadie puede estar rindiendo. */}
      {!abreEl && <EnVivo key={tareaId} grupoId={grupoId} tareaId={tareaId} buscandoAlumno={alumnos.length > 0} soloSiHayAlguien={cerrada} />}
      {abreEl && <p className="cuerpo-s rounded-lg border border-borde bg-superficie-suave p-4">{T.programadaSinAbrir(abreEl)}</p>}
      {unico ? null : alumnos.length === 0 ? (
        <p className="cuerpo-s text-texto-suave">{vacio === 'sinEntrar' ? T.vacioSinEntrar : particular ? T.vacioParticular : v(T.vacio)}</p>
      ) : (
        <>
          {!abreEl && (
            <BarraDePlanilla
              estado={filtrado}
              onCambiar={cambiar}
              filtros={[
                { id: 'todos', etiqueta: T.filtros.todos(cuantas.todos) },
                { id: 'nada', etiqueta: T.filtros.nada(cuantas.nada) },
                ...(estadoDisponible
                  ? [
                      { id: 'empezaron' as const, etiqueta: T.filtros.empezaron(cuantas.empezaron) },
                      // EQD6.1 · Cerrada ya nadie está por empezar.
                      ...(cerrada ? [] : [{ id: 'sinEmpezar' as const, etiqueta: T.filtros.sinEmpezar(cuantas.sinEmpezar) }]),
                    ]
                  : []),
                ...(esDiagnostico ? [] : [{ id: 'debajo' as const, etiqueta: T.filtros.debajo(NOTA_DE_APROBACION, cuantas.debajo) }]),
              ]}
            />
          )}
          {!abreEl && (faltan > 0 || llegaronTarde > 0) && (
            <p className="cuerpo-s font-semibold text-texto" data-faltan-resumen="">
              {faltan === 0
                ? null
                : estadoDisponible
                  ? T.faltanResumen(faltan, porEstado.empezaron, porEstado.sinEmpezar, sinEntrar)
                  : sinEntrar > 0 ? NOTA_PARCIAL_EN_DETALLE.faltanSinEstado(faltan, faltan - sinEntrar, sinEntrar) : `${PAGINA_DEL_GRUPO.tareas.quienFalta(faltan)}${llegaronTarde > 0 ? '.' : ''}`}
              {llegaronTarde > 0 && ` ${PAGINA_DEL_GRUPO.tareas.cuantosEntraronDespues(llegaronTarde, invitados.length > sinEntrar)}`}
            </p>
          )}
          {invitados.length > 0 && <p className="nota text-texto-suave">{T.invitadosFueraDeLaTabla(invitados.length)}</p>}
          <p className="nota text-texto-suave" aria-live="polite">
            {TP.mostrando(visibles.length, todas.length)}
          </p>
          {/* EQB18.3 · Programada: nada que ordenar ni que hacer por fila; queda la lista de quién la va a recibir. */}
          {!abreEl && (
            <OrdenEnTarjetas
              estado={filtrado}
              onCambiar={cambiar}
              criterios={[
                { columna: 'alumno', etiqueta: T.alumno },
                { columna: 'resueltos', etiqueta: T.intentos },
                ...(esDiagnostico ? [] : [{ columna: 'mejor' as const, etiqueta: T.nota }]),
                { columna: 'actividad', etiqueta: T.ultima },
              ]}
            />
          )}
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
          {/* EQB9.2 · Sin `max-h`: scrollea la página, no un recuadro dentro de ella (con 24-30 alumnos el scroll interno competía con el de la página). */}
          <TablaConScroll etiqueta={T.tabla(titulo)} className="rounded-md border border-borde print:overflow-visible">
            {/* EQB2.2 · Desde `xl` es tabla; por debajo, cada alumno es una tarjeta (nombre, estado y nota a la vista; las etiquetas salen de `data-etiqueta`). */}
            <table className={cn(C.tabla, 'xl:min-w-[520px] not-print:max-xl:block not-print:max-xl:min-w-0', TABLA_EN_PAPEL)} data-planilla-de-tarea-tabla="" role="table">
              <caption className="sr-only">{T.titulo(titulo)}</caption>
              <thead className="not-print:max-xl:hidden" role="rowgroup">
                <tr role="row">
                  <EncabezadoOrdenable columna="alumno" etiqueta={T.alumno} estado={filtrado} onCambiar={cambiar} className={C.esquina} />
                  <th scope="col" role="columnheader" className={cn(C.encabezado, 'nota px-3 py-2 text-left font-semibold uppercase tracking-wider text-texto-suave')}>{T.estado.columna}</th>
                  <EncabezadoOrdenable columna="resueltos" etiqueta={T.intentos} estado={filtrado} onCambiar={cambiar} className={C.encabezado} />
                  {!esDiagnostico && <EncabezadoOrdenable columna="mejor" etiqueta={T.nota} estado={filtrado} onCambiar={cambiar} className={C.encabezado} />}
                  <EncabezadoOrdenable columna="actividad" etiqueta={T.ultima} estado={filtrado} onCambiar={cambiar} className={C.encabezado} />
                  {!abreEl && <th scope="col" role="columnheader" className={cn(C.encabezado, 'sr-only print:hidden')}>{T.accionesColumna}</th>}
                </tr>
              </thead>
              <tbody role="rowgroup" className="not-print:max-xl:flex not-print:max-xl:flex-col not-print:max-xl:gap-2 not-print:max-xl:p-2">
                {visibles.length === 0 && (
                  <tr role="row">
                    <td role="cell" colSpan={esDiagnostico ? 5 : 6} className={cn(C.celda, 'cuerpo-s text-texto-suave')}>
                      {TP.ningunoCoincide}
                    </td>
                  </tr>
                )}
                {visibles.map(({ alumno }) => (
                  <tr key={alumno.memberId} role="row" className="xl:h-14 print:h-14 not-print:max-xl:relative not-print:max-xl:grid not-print:max-xl:grid-cols-[auto_1fr] not-print:max-xl:gap-x-3 not-print:max-xl:rounded-md not-print:max-xl:border not-print:max-xl:border-borde not-print:max-xl:bg-superficie-tarjeta not-print:max-xl:p-3" data-fila-de-alumno="">
                    <th scope="row" role="rowheader" className={cn(C.celda, C.primeraCelda, !abreEl && 'pr-14', 'text-left font-medium text-texto xl:min-w-[14rem] xl:pr-3 print:pr-3 not-print:max-xl:static not-print:max-xl:z-auto not-print:max-xl:bg-transparent not-print:max-xl:col-span-2 not-print:max-xl:border-b-0 not-print:max-xl:p-0')}>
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
                      </span>
                      {alumno.entroDespues && <span className="nota block font-normal text-texto-suave">{PAGINA_DEL_GRUPO.tareas.entroDespues}</span>}
                    </th>
                    <td role="cell" className={cn(C.celda, 'font-medium', CELDA_DE_TARJETA)} data-estado-de-alumno={estadoDeAlumno(alumno)}><Rotulo>{T.estado.columna}</Rotulo>{' '}
                      {/* EQD6.1 (QA) · El valor y lo que lleva abajo van juntos: en la tarjeta, en la columna del valor. */}
                      <div>{textoDeEstado(alumno, estadoDisponible, cerrada, aunEntrega)}
                      {alumno.plazoPropio && <span className="nota block font-normal text-texto-suave" data-plazo-propio="">{OTRO_INTENTO.tieneHasta(fechaYHoraNumAR(alumno.plazoPropio))}</span>}
                      {/* EQC15.2 · Sin columna de nota, lo que falta corregir va acá. */}
                      {esDiagnostico && <span className="block"><PorCorregir alumno={alumno} tareaId={tareaId} /></span>}</div>
                    </td>
                    <td role="cell" className={cn(C.celda, 'tabular-nums', CELDA_DE_TARJETA)}><Rotulo>{T.intentos}</Rotulo> {alumno.intentos}</td>
                    {!esDiagnostico && (
                      <td role="cell" className={cn(C.celda, 'font-semibold tabular-nums', CELDA_DE_TARJETA)}><Rotulo>{T.nota}</Rotulo>{' '}
                        <div>
                          {!faltaCorregir(alumno) && formatScore(alumno.mejor, false)}
                          <PorCorregir alumno={alumno} tareaId={tareaId} />
                        </div>
                      </td>
                    )}
                    <td role="cell" className={cn(C.celda, 'whitespace-nowrap text-texto-suave', CELDA_DE_TARJETA)}><Rotulo>{T.ultima}</Rotulo> {formatDateTime(alumno.ultimo)}</td>
                    {/* EQB9.2 · Desde `xl` las acciones son la última columna, a la derecha y en una línea; por debajo de `xl` el menú «…» queda arriba a la derecha de la tarjeta y «Contarle cómo le fue» al pie de ella. */}
                    {!abreEl && (
                      <td role="cell" className={cn(C.celda, 'xl:whitespace-nowrap xl:text-right print:hidden not-print:max-xl:col-span-2 not-print:max-xl:block not-print:max-xl:border-b-0 not-print:max-xl:px-0 not-print:max-xl:pb-0 not-print:max-xl:pt-1')} data-acciones-de-la-fila="">
                        <span className="inline-flex items-center justify-end gap-2 not-print:max-xl:flex not-print:max-xl:flex-col not-print:max-xl:items-start not-print:max-xl:gap-0">
                          {mensaje && (
                            <span className="block font-normal">
                              {alumno.intentos === 0 ? (
                                sinRecordar && !alumno.plazoPropio ? null : (
                                  // Por debajo de `xl` «Recordarle» y «Copiar el mensaje» van en el menú «…» de la fila.
                                  <span className="not-print:max-xl:hidden xl:[&>span]:flex-nowrap print:[&>span]:flex-nowrap" data-recordarle-en-fila>
                                    {/* EQB14.1 · «Copiar el mensaje» como ícono: con los dos textos la fila se apilaba y medía el doble. */}
                                    <BotonWhatsApp compacto copiarAria={W.de(W.copiar, alumno.nombre)} etiqueta={W.recordarle} para={alumno.nombre} mensaje={mensajeRecordatorio({ nombre: alumno.nombre, ...mensaje, ...conSuPlazo(alumno) })} />
                                  </span>
                                )
                              ) : (
                                <ContarComoLeFue
                                  etiqueta={W.contarComoLeFue}
                                  para={alumno.nombre}
                                  mensaje={mensajeComoLeFue({ nombre: alumno.nombre, tarea: mensaje.tarea, mejor: esDiagnostico || alumno.porCorregir ? null : alumno.mejor, reforzar: alumno.temasFlojos ?? [] })}
                                />
                              )}
                            </span>
                          )}
                          <AccionesDeFila nombre={alumno.nombre} userId={alumno.userId} tareaId={tareaId} materiaId={materiaId} entrego={alumno.intentos > 0}
                            recordatorio={mensaje && alumno.intentos === 0 && (!sinRecordar || alumno.plazoPropio) ? mensajeRecordatorio({ nombre: alumno.nombre, ...mensaje, ...conSuPlazo(alumno) }) : undefined}
                            otroIntento={alumno.sePuedeDarOtro ? { etiqueta: OTRO_INTENTO.accion(alumno.intentos > 0), abrir: (volverA) => { setAvisoDeOtro(''); setDando({ alumno, volverA }) } } : undefined}
                            quitarPlazo={alumno.plazoPropio ? () => void quitarPlazo(alumno) : undefined}
                          />
                        </span>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </TablaConScroll>
          <p role="status" className={avisoDeOtro ? 'cuerpo-s font-semibold text-texto' : 'sr-only'}>{avisoDeOtro}</p>
          {dando && (
            <DarOtroIntento
              grupoId={grupoId}
              tareaId={tareaId}
              tarea={titulo}
              alumno={dando.alumno}
              vencida={vencida}
              alCerrar={() => setDando(null)}
              alDar={(aviso) => {
                setDando(null)
                setAvisoDeOtro(aviso)
                leer()
              }}
              devolverElFoco={() => dando.volverA?.focus()}
            />
          )}
          {/* CL3: bajo la tabla, para que lo ya dibujado no salte. */}
          <div id={idFinDeLista} tabIndex={-1} role="group" aria-labelledby={`mas-erradas-${tareaId}`} className="outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-foco">
            <PreguntasDeLaTarea key={tareaId} grupoId={grupoId} tareaId={tareaId} particular={particular} vocabulario={v} tituloH3={tituloH2} alCargar={setErradas} />
          </div>
        </>
      )}
    </div>
  )
}
