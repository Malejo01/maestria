'use client'

import { MandarElLinkDelCurso, useEsGrupoDelCurso } from '@/components/docente/grupo-del-curso'
import { useMemo, useState } from 'react'
import { BadgeCheck, Download, UserMinus } from 'lucide-react'
import Link from 'next/link'
import { notaSola } from '@/lib/nota'
import { Boton } from '@/components/sistema/boton'
import { Anuncio } from '@/components/sistema/anuncio'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { ClassroomStudentDialog } from '@/components/classroom-student-dialog'
import { formatDateTime, formatPercent, formatScore } from '@/components/classroom-report-parts'
import { pedirJson } from '@/lib/pedir-json'
import { NOTA_DE_APROBACION } from '@/lib/answer-grading'
import { cuantasPorFiltro, filasVisibles, type FilaDePlanilla } from '@/lib/planilla-grupo'
import { MIN_ANSWERS_FOR_TOPIC_SIGNAL } from '@/lib/origen-del-tema'
import { FALTA_CORREGIR, CONFIRMAR, IMPORTAR_ALUMNOS, MIS_ALUMNOS, NOTA_PARCIAL, NOTA_PARCIAL_EN_DETALLE, PAGINA_DEL_GRUPO, PRACTICA_EXTRA, vocabularioDe, type Vocabulario } from '@/lib/textos'
import { TraerAlumnos } from '@/components/docente/grupo/traer-alumnos'
import { ImportarAlumnos } from '@/components/docente/importar-alumnos'
import { AccionesDelLink } from '@/components/docente/acciones-del-link'
import { cn } from '@/lib/utils'

import { BarraDePlanilla, CLASES_DE_TABLA as C, EncabezadoOrdenable, useEstadoDePlanilla } from './controles-de-planilla'
import { CELDA_DE_TARJETA, OrdenEnTarjetas, Rotulo, TABLA_EN_PAPEL } from './tarjetas-de-planilla'
import type { AlumnoDelInforme, TareaDelInforme } from './use-informe-del-grupo'
import { nombreDeArchivo } from '@/lib/nombre-de-archivo'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { armarCsv } from '@/lib/csv-seguro'
import { fechaCortaConCeroAR } from '@/lib/fecha-ar'

const T = PAGINA_DEL_GRUPO.planilla

/**
 * Excel en es-AR separa con punto y coma, y sin BOM rompe las tildes: las dos
 * cosas importan porque el archivo va derecho a una planilla de notas.
 */
export function descargarCsv(nombreDeArchivo: string, filas: string[][]) {
  // LS381: un nombre que empieza con = + - @ no se abre como fórmula en la planilla.
  const contenido = armarCsv(filas)
  const blob = new Blob([contenido], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombreDeArchivo
  enlace.click()
  URL.revokeObjectURL(url)
}

/** EQB9.8 · La nota del CSV es la de la pantalla (`notaSola`: coma, un decimal, «10» sin decimal); sin nota, vacía. Los textos no llevan fórmulas: salen de números. */
export const notaCsv = (nota: number | null) => (nota === null ? '' : notaSola(nota))

/** Las tareas con su propia columna de nota: las de todo el grupo (sin diagnósticos, individuales ni de varios), de la más vieja a la más nueva. */
export function tareasConColumna(tareas: TareaDelInforme[]): TareaDelInforme[] {
  return tareas.filter((t) => !t.individual && !t.deVarios && t.tipo !== 'diagnostico').reverse()
}

/**
 * EQB34.1 · Las mandadas a alumnos sueltos o elegidos que alguno de `alumnos` hizo (sin diagnósticos), de la más vieja
 * a la más nueva. A la particular «Tareas hechas» se las cuenta (EQB33.3b).
 */
export function sueltasHechas(alumnos: AlumnoDelInforme[], tareas: TareaDelInforme[]): TareaDelInforme[] {
  return tareas
    .filter((t) => (t.individual || t.deVarios) && t.tipo !== 'diagnostico' && alumnos.some((a) => a.notasPorTarea?.[String(t.id)] !== undefined))
    .reverse()
}

/**
 * EQB5.4 · Los encabezados de las columnas por tarea. Si dos tienen el mismo título llevan la fecha de la tarea
 * («Tarea 1 (12/12)»; sin fecha, su número), para que en la planilla no queden dos columnas iguales.
 */
export function encabezadosDeTareas(columnas: TareaDelInforme[]): string[] {
  const veces = new Map<string, number>()
  columnas.forEach((t) => veces.set(t.title, (veces.get(t.title) ?? 0) + 1))
  const con = columnas.map((t) => {
    if ((veces.get(t.title) ?? 0) < 2) return t.title
    const dia = t.opensAt ?? t.dueAt
    const fecha = dia ? fechaCortaConCeroAR(dia) : ''
    return `${t.title} (${fecha || `#${t.id}`})`
  })
  // Misma tarea y mismo día: se distingue por el número.
  const repetidos = new Map<string, number>()
  con.forEach((h) => repetidos.set(h, (repetidos.get(h) ?? 0) + 1))
  return con.map((h, i) => ((repetidos.get(h) ?? 0) > 1 ? h.replace(/\)$/, ` #${columnas[i].id})`) : h))
}

/** EQB37.1 · Con entregas y sin nota todavía no queda vacío, como quien no hizo nada (CSV y hoja impresa). */
const notaDeResumen = (alumno: AlumnoDelInforme, nota: number | null) =>
  nota === null && (alumno.tareasHechas ?? 0) > 0 ? FALTA_CORREGIR : notaCsv(nota)

/** EQB39.2 · Cuántas respuestas faltan corregir entre las tareas que se le cuentan: con alguna, sus notas son parciales. */
const pendientesDe = (alumno: AlumnoDelInforme, columnas: TareaDelInforme[]) =>
  columnas.reduce((n, t) => n + (alumno.porCorregirPorTarea?.[String(t.id)] ?? 0), 0)

/**
 * Las filas del CSV, en el orden en que se ven. EQB4.2: después de las columnas de siempre, una por tarea con la mejor
 * nota del alumno (vacía si no la hizo), para no correr las que ya estaban. EQB34.1: a la particular, al final van
 * también las sueltas que alguien hizo.
 */
export function filasDelCsv(alumnos: (AlumnoDelInforme & { sinEntrar?: boolean })[], tareas: TareaDelInforme[] = [], particular = false): string[][] {
  const delGrupo = tareasConColumna(tareas)
  const columnas = [...delGrupo, ...(particular ? sueltasHechas(alumnos, tareas) : [])]
  // EQB34.1b · Las del grupo se llaman como antes; si una suelta repite un título, la fecha la lleva la suelta.
  const encabezados = [...encabezadosDeTareas(delGrupo), ...encabezadosDeTareas(columnas).slice(delGrupo.length)]
  // EQB39.2 · Al final y solo si hay algo: en qué tarea la nota es parcial.
  const conPendientes = alumnos.some((a) => pendientesDe(a, columnas) > 0)
  const detalle = (alumno: AlumnoDelInforme) =>
    columnas.flatMap((t, i) => {
      const n = alumno.porCorregirPorTarea?.[String(t.id)]
      return n ? [`${encabezados[i]}: ${n}`] : []
    }).join(' | ')
  return [
    [...T.columnas, ...encabezados, ...(conPendientes ? [NOTA_PARCIAL.columnaCsv] : [])],
    ...alumnos.map((alumno) => alumno.sinEntrar ? [
      // EQB27.3b · Sin columna de estado, va en la de la cuenta; el resto vacío: un cero parecería una nota.
      alumno.displayName,
      MIS_ALUMNOS.todaviaNoEntro,
      ...Array<string>(T.columnas.length - 2 + columnas.length + (conPendientes ? 1 : 0)).fill(''),
    ] : [
      alumno.displayName,
      alumno.isVerified ? T.si : T.no,
      String(alumno.tareasHechas ?? 0),
      notaDeResumen(alumno, alumno.averageScore),
      notaDeResumen(alumno, alumno.bestScore),
      String(alumno.passedCount),
      String(alumno.ejerciciosPractica ?? 0),
      alumno.lastAttemptAt ? formatDateTime(alumno.lastAttemptAt) : '',
      alumno.weakTopics.map((tema) => `${tema.topicName} (${formatPercent(tema.accuracy)})`).join(' | '),
      // EQB36.1b: la que hizo y espera corrección no queda vacía como la que no hizo.
      ...columnas.map((t) => {
        const nota = alumno.notasPorTarea?.[String(t.id)]
        return nota === null ? FALTA_CORREGIR : notaCsv(nota ?? null)
      }),
      ...(conPendientes ? [detalle(alumno)] : []),
    ]),
  ]
}

const MarcaDeParcial = ({ n }: { n: number }) =>
  n > 0 ? <span className="nota block whitespace-nowrap font-normal text-texto">{NOTA_PARCIAL.porCorregir(n)}</span> : null

export interface OtroGrupo {
  id: number
  name: string
  member_count: number
}

/** EQD6.1 · Hasta `xl` cada alumno es una tarjeta, como en «Quién hizo»: la misma tabla, sin repetir controles. */
const FILA_DE_TARJETA = 'not-print:max-xl:grid not-print:max-xl:grid-cols-[auto_1fr] not-print:max-xl:gap-x-3 not-print:max-xl:rounded-md not-print:max-xl:border not-print:max-xl:border-borde not-print:max-xl:bg-superficie-tarjeta not-print:max-xl:p-3'
const NOMBRE_DE_TARJETA = 'not-print:max-xl:static not-print:max-xl:z-auto not-print:max-xl:col-span-2 not-print:max-xl:border-b-0 not-print:max-xl:bg-transparent not-print:max-xl:p-0'
const BLOQUE_DE_TARJETA = 'not-print:max-xl:col-span-2 not-print:max-xl:block not-print:max-xl:border-b-0 not-print:max-xl:px-0'

/** Una fila de la planilla: lo que ordena y filtra lib/planilla-grupo.ts, más el alumno. */
type FilaDelGrupo = FilaDePlanilla & { alumno: AlumnoDelInforme; invitacionId?: number }

const aNumero = (valor: number | string | null) => (valor === null || valor === undefined ? null : Number(valor))

/** EQB27.3 · Quien todavía no entró con su link: ocupa su fila, sin ningún dato. */
export interface InvitadoDelGrupo {
  id: number
  nombre: string
}

const sinEntrar = ({ id, nombre }: InvitadoDelGrupo): AlumnoDelInforme & { sinEntrar: true } => ({
  sinEntrar: true,
  memberId: -id,
  userId: '',
  displayName: nombre,
  isVerified: false,
  joinedAt: '',
  attemptCount: 0,
  averageScore: null,
  bestScore: null,
  passedCount: 0,
  lastAttemptAt: null,
  weakTopics: [],
})

export function filasDelGrupo(alumnos: AlumnoDelInforme[], invitados: InvitadoDelGrupo[] = []): FilaDelGrupo[] {
  const filaDe = (alumno: AlumnoDelInforme): FilaDelGrupo => ({
    nombre: alumno.displayName,
    resueltos: Number(alumno.tareasHechas ?? 0),
    intentos: Number(alumno.attemptCount ?? 0),
    practica: Number(alumno.ejerciciosPractica ?? 0),
    promedio: aNumero(alumno.averageScore),
    mejor: aNumero(alumno.bestScore),
    ultimaActividad: alumno.lastAttemptAt,
    temasFlojos: alumno.weakTopics.length,
    alumno,
  })
  return [...alumnos.map(filaDe), ...invitados.map((i) => ({ ...filaDe(sinEntrar(i)), invitacionId: i.id }))]
}

const SIN_INVITADOS: InvitadoDelGrupo[] = []

/**
 * M3: la pestaña Alumnos de la página del grupo. Tocar el nombre abre todo lo
 * que hizo el alumno; se puede quitar a uno, sumar los de otro grupo y bajar
 * las notas.
 *
 * M4: ordenable tocando el encabezado (segundo toque invierte, `aria-sort` y
 * la flecha), con búsqueda por nombre sin tildes ni mayúsculas y los filtros
 * rápidos. Todo en la URL, y el CSV baja exactamente lo que se ve. La lógica
 * está en lib/planilla-grupo.ts.
 */
export function PlanillaDelGrupo({
  grupoId,
  nombreDelGrupo,
  codigo,
  alumnos,
  invitados = SIN_INVITADOS,
  otrosGrupos,
  alCambiar,
  cerrado = false,
  tareas = [],
  particular = false,
  vocabulario: v = vocabularioDe(null),
  permiteSueltos = true,
  sinLink = false,
}: {
  /** EQB19.1 · Docente particular: «la materia» o «tus alumnos» en lugar de «grupo». */
  particular?: boolean
  /** EQB19.1 · En curso, «curso» donde el resto dice «grupo». */
  vocabulario?: Vocabulario
  /** EQB20.2 · `permiteIndividual` del plan: false, no se importa (entran con el link); null, todavía no se sabe. */
  permiteSueltos?: boolean | null
  grupoId: number
  nombreDelGrupo: string
  codigo: string
  alumnos: AlumnoDelInforme[]
  /** EQB27.3 · Los que todavía no entraron: se listan y cuentan como en el título. */
  invitados?: InvitadoDelGrupo[]
  otrosGrupos: OtroGrupo[]
  alCambiar: () => void
  /** AG4 · Con el grupo cerrado no se ofrece copiar el link. */
  cerrado?: boolean
  /** EQB28.2 · El link de este curso no recibe (lo dice la cabecera). */
  sinLink?: boolean
  /** EQB4.2 · Las tareas del grupo: cada una es una columna de nota en el CSV. */
  tareas?: TareaDelInforme[]
}) {
  const [porQuitar, setPorQuitar] = useState<AlumnoDelInforme | null>(null)
  const [abierto, setAbierto] = useState<AlumnoDelInforme | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [linkCopiado, setLinkCopiado] = useState(false)
  async function copiarLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/aula/${codigo}`)
      setLinkCopiado(true)
    } catch {
      setLinkCopiado(false)
    }
  }
  const [ocupado, setOcupado] = useState(false)
  const { estado, cambiar } = useEstadoDePlanilla()
  const todas = useMemo(() => filasDelGrupo(alumnos, invitados), [alumnos, invitados])
  // L59 (K9): se pregunta solo cuando hay un link para copiar (lista vacía o curso que entra solo con link).
  const delCurso = useEsGrupoDelCurso(!cerrado && (permiteSueltos === false || todas.length === 0) ? codigo : undefined)
  const visibles = useMemo(() => filasVisibles(todas, estado), [todas, estado])
  const cuantas = useMemo(() => cuantasPorFiltro(todas), [todas])
  const yaEstan = useMemo(() => new Set(alumnos.map((a) => a.userId)), [alumnos])

  const sueltas = useMemo(() => (particular ? sueltasHechas(alumnos, tareas) : []), [particular, alumnos, tareas])
  const contadas = useMemo(() => [...tareasConColumna(tareas), ...sueltas], [tareas, sueltas])
  const fichaDe = (alumno: AlumnoDelInforme) =>
    `/teacher/alumnos/${encodeURIComponent(alumno.userId)}?volver=${encodeURIComponent(`/teacher/grupos/${grupoId}`)}&grupo=${encodeURIComponent(nombreDelGrupo)}`

  // EQB19.1 · `v` se aplica a la frase sin el nombre: un alumno que se llame «… grupo» no se toca.
  const conNombre = (frase: (nombre: string) => string, nombre: string) => v(frase('\u0000')).replace('\u0000', () => nombre)
  const Q = CONFIRMAR.quitarAlumno

  async function quitar(alumno: AlumnoDelInforme) {
    setOcupado(true)
    const respuesta = await pedirJson(`/api/teacher/classrooms/${grupoId}/members/${alumno.memberId}`, { method: 'DELETE' })
    setOcupado(false)
    setPorQuitar(null)
    // LS444 · Al terminar se avisa con el nombre; el foco lo rescata el marco si la fila que lo tenía ya no está.
    if ('error' in respuesta) setAviso(particular ? Q.falloParticular : v(Q.fallo))
    else setAviso(particular ? Q.listoParticular(alumno.displayName) : conNombre(Q.listo, alumno.displayName))
    alCambiar()
  }

  function descargar() {
    // Lo que se ve, en el orden en que se ve (M4). EQB4.2: el nombre sin caracteres sueltos («notas-eqb-2-a.csv»).
    descargarCsv(`notas-${nombreDeArchivo(nombreDelGrupo, 'grupo')}.csv`, filasDelCsv(visibles.map((f) => f.alumno), tareas, particular))
    setAviso(T.descargadas)
  }

  return (
    <section className="flex w-full min-w-0 max-w-full flex-col gap-3 overflow-x-clip rounded-lg border border-borde bg-superficie-tarjeta p-4 print:overflow-visible print:[&_[data-hay-mas]]:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="cuerpo font-bold text-texto">{T.titulo}</h2>
        <div className="flex flex-wrap items-center gap-2">
          {/* O7: elegir a quiénes traer, con casillas y confirmación. */}
          <TraerAlumnos
            grupoId={grupoId}
            nombreDelGrupo={nombreDelGrupo}
            otrosGrupos={otrosGrupos}
            yaEstan={yaEstan}
            particular={particular}
            vocabulario={v}
            alTraer={(r) => {
              setAviso('error' in r ? errorParaMostrar(r) : particular ? T.copiadosParticular(r.copiados) : v(T.copiados(r.copiados)))
              alCambiar()
            }}
          />
          {/* AP1: pegar o subir una lista; se crean como invitaciones del grupo. */}
          {!cerrado && permiteSueltos && (
            <ImportarAlumnos
              grupoId={grupoId}
              nombreDelGrupo={nombreDelGrupo}
              otrosGrupos={otrosGrupos}
              particular={particular}
              vocabulario={v}
              alImportar={(r) => {
                setAviso(IMPORTAR_ALUMNOS.creados(r.creados))
                alCambiar()
              }}
            />
          )}
          <Boton variante="secundario" disabled={visibles.length === 0} onClick={descargar}>
            <Download aria-hidden="true" strokeWidth={TRAZO_ICONO} />
            {T.descargar}
          </Boton>
        </div>
      </div>

      {!cerrado && permiteSueltos === false && (
        <div className="flex flex-wrap items-center gap-2" data-solo-con-link>
          <p className="cuerpo-s text-texto-suave">{IMPORTAR_ALUMNOS.soloConLink}</p>
          {/* Sin alumnos, el botón de copiar ya está en el estado vacío. */}
          {delCurso ? (
            todas.length > 0 && <MandarElLinkDelCurso />
          ) : delCurso === false && todas.length > 0 && (
            <Boton variante="secundario" onClick={() => void copiarLink()}>
              <span aria-live="polite">{linkCopiado ? T.vacio.copiado : T.vacio.copiar}</span>
            </Boton>
          )}
        </div>
      )}

      {/* LS118: errores incluidos (siguen por `status`); la región ya está montada cuando entra el texto. */}
      <Anuncio texto={aviso} />
      {aviso && (
        <p className="nota text-texto-suave" aria-hidden="true">
          {aviso}
        </p>
      )}

      {todas.length === 0 ? (
        <EstadoVacio
          titulo={T.vacio.titulo}
          detalle={cerrado ? (particular ? T.vacio.cerradoParticular : v(T.vacio.cerrado)) : delCurso ? undefined : sinLink ? T.vacio.detalleSinLink : delCurso === false ? T.vacio.detalle(codigo) : undefined}
          accion={
            !cerrado && delCurso ? (
              <MandarElLinkDelCurso />
            ) : !cerrado &&
            delCurso === false && !sinLink && (
              <Boton variante="secundario" onClick={() => void copiarLink()}>
                <span aria-live="polite">{linkCopiado ? T.vacio.copiado : T.vacio.copiar}</span>
              </Boton>
            )
          }
        />
      ) : (
        <>
          <BarraDePlanilla
            estado={estado}
            onCambiar={cambiar}
            filtros={[
              { id: 'todos', etiqueta: T.filtros.todos(cuantas.todos) },
              { id: 'nada', etiqueta: T.filtros.nada(cuantas.nada) },
              { id: 'debajo', etiqueta: T.filtros.debajo(NOTA_DE_APROBACION, cuantas.debajo) },
              { id: 'flojos', etiqueta: T.filtros.flojos(cuantas.flojos) },
            ]}
          />
          <p className="nota text-texto-suave" aria-live="polite">
            {T.mostrando(visibles.length, todas.length)}
          </p>
          <OrdenEnTarjetas
            estado={estado}
            onCambiar={cambiar}
            criterios={[
              { columna: 'alumno', etiqueta: T.alumno },
              { columna: 'resueltos', etiqueta: T.resueltos },
              { columna: 'promedio', etiqueta: T.promedio },
              { columna: 'mejor', etiqueta: T.mejor },
              { columna: 'practica', etiqueta: T.practica },
              { columna: 'temas', etiqueta: T.temasFlojos },
              { columna: 'actividad', etiqueta: T.ultimaActividad },
            ]}
          />
          <TablaConScroll etiqueta={T.titulo} className={cn(C.contenedor, 'overscroll-x-contain not-print:max-xl:max-h-none print:max-h-none print:overflow-visible')}>
            <table className={cn(C.tabla, 'not-print:max-xl:block not-print:max-xl:min-w-0', TABLA_EN_PAPEL)} role="table">
              <caption className="sr-only">{T.titulo}</caption>
              <thead className="not-print:max-xl:hidden" role="rowgroup">
                <tr role="row">
                  <EncabezadoOrdenable columna="alumno" etiqueta={T.alumno} estado={estado} onCambiar={cambiar} className={C.esquina} />
                  <EncabezadoOrdenable columna="resueltos" etiqueta={T.resueltos} estado={estado} onCambiar={cambiar} className={C.encabezado} />
                  <EncabezadoOrdenable columna="promedio" etiqueta={T.promedio} titulo={T.promedioDetalle} estado={estado} onCambiar={cambiar} className={C.encabezado} />
                  <EncabezadoOrdenable columna="mejor" etiqueta={T.mejor} estado={estado} onCambiar={cambiar} className={C.encabezado} />
                  <EncabezadoOrdenable columna="practica" etiqueta={T.practica} estado={estado} onCambiar={cambiar} className={C.encabezado} />
                  <EncabezadoOrdenable columna="temas" etiqueta={T.temasFlojos} estado={estado} onCambiar={cambiar} className={C.encabezado} />
                  <EncabezadoOrdenable columna="actividad" etiqueta={T.ultimaActividad} estado={estado} onCambiar={cambiar} className={C.encabezado} />
                  <th scope="col" role="columnheader" className={cn(C.encabezado, 'print:hidden')}>
                    <span className="sr-only">{T.acciones}</span>
                  </th>
                </tr>
              </thead>
              <tbody role="rowgroup" className="not-print:max-xl:flex not-print:max-xl:flex-col not-print:max-xl:gap-2 not-print:max-xl:p-2">
                {visibles.length === 0 && (
                  <tr role="row">
                    <td role="cell" colSpan={8} className={cn(C.celda, 'cuerpo-s text-texto-suave')}>
                      {T.ningunoCoincide}
                    </td>
                  </tr>
                )}
                {visibles.map(({ alumno, invitacionId }, posicion) => invitacionId !== undefined ? (
                  <tr key={`invitacion-${invitacionId}`} role="row" className={FILA_DE_TARJETA} data-fila-pendiente data-recorrido={posicion === 0 ? 'grupo-lista-alumnos' : undefined}>
                    <th scope="row" role="rowheader" className={cn(C.celda, C.primeraCelda, 'text-left font-normal', NOMBRE_DE_TARJETA)}>
                      <span className="flex min-h-11 flex-col justify-center">
                        <span className="break-words font-medium text-texto">{alumno.displayName}</span>
                        <span className="nota text-texto-suave">{MIS_ALUMNOS.todaviaNoEntro}</span>
                      </span>
                    </th>
                    <td role="cell" colSpan={7} className={cn(C.celda, BLOQUE_DE_TARJETA)}>
                      {!cerrado && <AccionesDelLink nombre={alumno.displayName} codigo={codigo} />}
                    </td>
                  </tr>
                ) : (
                  // AN2b: el primer renglón es el objetivo de la demo guiada («estos son los alumnos»).
                  <tr key={alumno.memberId} role="row" className={FILA_DE_TARJETA} data-recorrido={posicion === 0 ? 'grupo-lista-alumnos' : undefined}>
                    <th scope="row" role="rowheader" className={cn(C.celda, C.primeraCelda, 'text-left font-normal', NOMBRE_DE_TARJETA)}>
                      <button
                        type="button"
                        className="flex min-h-11 items-center gap-1.5 text-left text-texto hover:underline"
                        onClick={() => setAbierto(alumno)}
                      >
                        <span className="flex flex-col">
                          <span className="font-medium">{alumno.displayName}</span>
                          {!alumno.isVerified && <span className="nota text-texto-suave">{T.sinVerificar}</span>}
                          {alumno.practicasExtra && alumno.practicasExtra.cantidad > 0 && (
                            <span className="nota text-texto-suave">
                              {PRACTICA_EXTRA.resumen(alumno.practicasExtra.cantidad, alumno.practicasExtra.promedio)}
                            </span>
                          )}
                        </span>
                        {alumno.isVerified && <BadgeCheck className="size-4 shrink-0 text-logrado" aria-label={T.verificada} />}
                      </button>
                    </th>
                    <td role="cell" className={cn(C.celda, 'tabular-nums', CELDA_DE_TARJETA)}>
                      <Rotulo>{T.resueltos}</Rotulo>
                      <div>
                      {alumno.userId && sueltas.some((t) => alumno.notasPorTarea?.[String(t.id)] !== undefined) ? (
                        <Link
                          href={fichaDe(alumno)}
                          aria-label={T.verCuales(alumno.tareasHechas ?? 0, alumno.displayName)}
                          className="inline-flex min-h-11 min-w-11 items-center rounded-sm font-semibold text-accion underline hover:text-accion-hover"
                        >
                          {alumno.tareasHechas ?? 0}
                        </Link>
                      ) : (
                        (alumno.tareasHechas ?? 0)
                      )}
                      </div>
                    </td>
                    <td role="cell" className={cn(C.celda, 'font-semibold tabular-nums', CELDA_DE_TARJETA)} title={alumno.averageScore === null && (alumno.tareasHechas ?? 0) === 0 ? T.sinTareas : undefined}>
                      <Rotulo>{T.promedio}</Rotulo>
                      <div>
                      {/* EQB36.1c: quien entregó y espera corrección lo dice a la vista; un «—» con title no se lee. */}
                      {alumno.averageScore === null && (alumno.tareasHechas ?? 0) > 0 ? (
                        <span className="nota whitespace-nowrap font-normal text-texto">{FALTA_CORREGIR}</span>
                      ) : (
                        formatScore(alumno.averageScore, false)
                      )}
                      {alumno.averageScore !== null && <MarcaDeParcial n={pendientesDe(alumno, contadas)} />}
                      </div>
                    </td>
                    <td role="cell" className={cn(C.celda, 'tabular-nums text-texto-suave', CELDA_DE_TARJETA)}>
                      <Rotulo>{T.mejor}</Rotulo>
                      <div>
                      {formatScore(alumno.bestScore, false)}
                      {alumno.bestScore !== null && <MarcaDeParcial n={pendientesDe(alumno, contadas)} />}
                      </div>
                    </td>
                    <td role="cell" className={cn(C.celda, 'tabular-nums text-texto-suave', CELDA_DE_TARJETA)}>
                      <Rotulo>{T.practica}</Rotulo>
                      <div>{(alumno.ejerciciosPractica ?? 0) > 0 ? T.ejercicios(alumno.ejerciciosPractica ?? 0) : '—'}</div>
                    </td>
                    <td role="cell" className={cn(C.celda, CELDA_DE_TARJETA)}>
                      <Rotulo>{T.temasFlojos}</Rotulo>
                      {alumno.weakTopics.length === 0 ? (
                        <span className="nota text-texto-suave">—</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {alumno.weakTopics.map((tema) => (
                            <span
                              key={tema.topicName}
                              className="nota max-w-[220px] truncate rounded-sm border border-flojo bg-flojo-fondo px-1.5 text-flojo"
                              title={`${tema.correct} de ${tema.total}`}
                            >
                              {tema.topicName}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td role="cell" className={cn(C.celda, 'whitespace-nowrap text-texto-suave', CELDA_DE_TARJETA)}>
                      <Rotulo>{T.ultimaActividad}</Rotulo>
                      <div>{formatDateTime(alumno.lastAttemptAt)}</div>
                    </td>
                    <td role="cell" className={cn(C.celda, 'whitespace-nowrap text-right not-print:max-xl:text-left print:hidden', BLOQUE_DE_TARJETA)}>
                      {/* AG2: de la lista del grupo a la ficha; la miga de la ficha vuelve acá. */}
                      {alumno.userId && (
                        <Link
                          href={fichaDe(alumno)}
                          data-recorrido="grupo-ficha"
                          className="nota mr-1 inline-flex min-h-11 items-center rounded-sm px-1 font-semibold text-accion hover:text-accion-hover"
                        >
                          {/* Un solo hijo del flex y el espacio en el texto visible: si no, el nombre accesible queda «Ver fichade X». */}
                          <span>
                            {T.verFichaCorto}{' '}
                            <span className="sr-only">{T.deAlumno(alumno.displayName)}</span>
                          </span>
                        </Link>
                      )}
                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() => setPorQuitar(alumno)}
                        aria-label={T.quitar(alumno.displayName)}
                        className="inline-flex size-11 items-center justify-center rounded-md text-texto-suave hover:bg-superficie-suave hover:text-texto"
                      >
                        <UserMinus className="size-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TablaConScroll>
        </>
      )}

      {sueltas.length > 0 && <p className="nota text-texto-suave">{T.sueltasEnPantalla}</p>}
      <p className="nota text-texto-suave">{T.pie}</p>
      <p className="nota text-texto-suave">{NOTA_PARCIAL_EN_DETALLE.minimoDeTemaFlojo(MIN_ANSWERS_FOR_TOPIC_SIGNAL)}</p>

      <Dialog open={porQuitar !== null} onOpenChange={(abre) => !abre && setPorQuitar(null)}>
        <DialogContent className="rounded-lg border-borde sm:max-w-[440px]">
          <DialogTitle className="text-texto">{particular ? Q.tituloParticular(porQuitar?.displayName ?? '') : conNombre(Q.titulo, porQuitar?.displayName ?? '')}</DialogTitle>
          <DialogDescription className="text-texto-suave">{particular ? Q.detalleParticular : v(Q.detalle)}</DialogDescription>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Boton variante="secundario" autoFocus onClick={() => setPorQuitar(null)}>
              {Q.no}
            </Boton>
            <Boton variante="destructivo" disabled={ocupado} onClick={() => porQuitar && void quitar(porQuitar)}>
              {particular ? Q.siParticular : v(Q.si)}
            </Boton>
          </div>
        </DialogContent>
      </Dialog>
      <ClassroomStudentDialog classroomId={grupoId} student={abierto} onOpenChange={(abre) => !abre && setAbierto(null)} />
    </section>
  )
}
