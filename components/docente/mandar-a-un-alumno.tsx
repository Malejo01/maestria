'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useCargaInicial, type Vigencia } from '@/lib/use-carga-inicial'
import Link from 'next/link'
import { Send } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { Insignia } from '@/components/sistema/insignia'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { EVENTO_TAREA_MANDADA } from '@/lib/eventos'
import { fechaCortaAR, horaAR } from '@/lib/fecha-ar'
import { tareasMandables } from '@/lib/elegir-alumnos'
import { destinatarioDeFila, esDelGrupo, type DestinatarioDeAsignacion } from '@/lib/destinatario'
import { leLlega, type DestinoDeLaTarea } from '@/components/docente/le-llega'
import { CopiarLinkPersonal } from '@/components/docente/copiar-link-personal'
import { textoDelError } from '@/lib/mensaje-de-error'
import { errorParaLaParticular, esTextoFijoAlMandar } from '@/lib/destinatarios-pedido'
import { MANDAR_A_ALUMNOS as T, vocabularioDe, PLAN } from '@/lib/textos'
import type { Modalidad } from '@/lib/modalidad'
import { fetchCompartido, pedirJson } from '@/lib/pedir-json'
import type { PlanDelPanel } from '@/components/docente/use-plan-docente'
import { CODIGO_SIN_APROBAR } from '@/lib/revisa-y-aproba'
import { FaltaAprobar } from '@/components/docente/falta-aprobar'

interface GrupoDelAlumno {
  classroomId: number
  nombre: string
  materiaId: number
  materia: string
}

interface TareaGuardada {
  id: number
  title: string
  teacher_program_id: number
  question_count: number
  status?: string | null
  tipo?: string | null
  borrador?: string | null
}

export type { DestinoDeLaTarea }

/** EQC10.3 · Los botones con nombres parten en renglones (el primitivo trae `whitespace-nowrap` y `shrink-0`), sin bajar de 44 px. */
const PARTE_EN_RENGLONES = 'h-auto min-h-11 min-w-0 max-w-full shrink whitespace-normal py-2 text-left [overflow-wrap:anywhere]'
/** Se pregunta al mandar, no al dibujar (`react-hooks/purity`). */
const todaviaNoAbre = (abre: string) => new Date(abre).getTime() > Date.now()
/** El título, además, deja lugar a la «×». */
const TITULO = 'pr-6 text-texto [overflow-wrap:anywhere]'

/**
 * AS2 · «Mandarle una tarea» desde la ficha: elegir una tarea guardada (o armar
 * una nueva con la materia ya elegida) y mandarla SÓLO a esta persona, en su
 * grupo. Sin la migración 052 el botón de mandar no aparece.
 *
 * AS7b · También dibuja «Armarle una tarea nueva» (un solo nombre para esa acción):
 * la principal es «Mandarle una tarea» si hay tareas guardadas de la materia; si no
 * hay ninguna, la principal es armar y mandar no aparece. `armarHref` es el destino
 * cuando todavía no se sabe el grupo (o no se puede mandar).
 */
export function MandarAUnAlumno({
  destino,
  nombre,
  armarHref,
  tareasHechas = [],
  inicial,
  linkPersonal = null,
  alCrearLink,
  alApagarLink,
}: {
  destino: DestinoDeLaTarea
  nombre: string
  armarHref?: string
  /** AS8b · Los ids de las tareas guardadas que el alumno ya hizo (los sabe la ficha): se marcan «Ya la hizo». */
  tareasHechas?: readonly number[]
  /** BD4 · Lo que la ficha ya leyó en el servidor: los botones están desde el primer pintado y no corren a los demás. */
  inicial?: { disponible: boolean; permitido: boolean; vencido?: boolean; grupos: GrupoDelAlumno[]; tareas: TareaGuardada[] }
  /** BS0b1 · Con la 075 y un alumno invitado: al mandar la tarea se ofrece «Copiar link para {nombre}». */
  linkPersonal?: { classroomId: number } | null
  alCrearLink?: (link: string) => void
  alApagarLink?: () => void
}) {
  const contenido = useRef<HTMLDivElement>(null)
  const [abierto, setAbierto] = useState(false)
  const [estado, setEstado] = useState<'cargando' | 'error' | 'listo'>(inicial ? 'listo' : 'cargando')
  const [disponible, setDisponible] = useState<boolean | null>(inicial ? inicial.disponible : null)
  const [permitido, setPermitido] = useState(inicial ? inicial.permitido : true)
  const [vencido, setVencido] = useState(Boolean(inicial?.vencido))
  const [grupos, setGrupos] = useState<GrupoDelAlumno[]>(inicial?.grupos ?? [])
  const [tareas, setTareas] = useState<TareaGuardada[]>(inicial?.tareas ?? [])
  // EQC9.1 · Lo elegido a mano; sin eso, el grupo de la materia que pidió la ficha (`armarHref`) y, sin eso, el primero.
  const [elegidoId, setGrupoId] = useState<number | null>(null)
  const materiaPedida = Number(new URLSearchParams(armarHref?.split('?')[1] ?? '').get('materia')) || null
  // EQC9.4: si cambió el alumno sin remontar, lo elegido vale solo si está entre sus grupos.
  const elegidoSuyo = grupos.some((g) => g.classroomId === elegidoId) ? elegidoId : null
  const grupoId = elegidoSuyo ?? (grupos.find((g) => g.materiaId === materiaPedida) ?? grupos[0])?.classroomId ?? null
  const delServidor = useRef(Boolean(inicial))
  const [tareaMarcada, setTareaId] = useState<number | null>(null)
  const [mandando, setMandando] = useState(false)
  const [error, setError] = useState<{ texto: string; codigo: string | null } | null>(null)
  const [hecho, setHecho] = useState(false)
  // EQB19.2: cuándo abre la tarea recién mandada, si todavía no abrió.
  const [abreEl, setAbreEl] = useState<string | null>(null)
  // LS229d: el servidor dijo que la tarea elegida sigue sin aprobar (la lista estaba vieja): se ofrece «Revisá y aprobá».
  const [sinAprobar, setSinAprobar] = useState<number | null>(null)

  const consulta = 'userId' in destino ? `userId=${encodeURIComponent(destino.userId)}` : `invitacionId=${destino.invitacionId}`

  // Se sabe si hay 052 desde el principio, para no mostrar un botón que no va a andar.
  useEffect(() => {
    if (delServidor.current) return
    let vigente = true
    fetch(`/api/teacher/mandar-a-alumno?${consulta}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((datos) => {
        if (!vigente) return
        setDisponible(Boolean(datos?.disponible))
        setPermitido(datos?.permitido !== false)
        setVencido(Boolean(datos?.vencido))
        setGrupos(datos?.grupos ?? [])
      })
      .catch(() => {
        if (vigente) setDisponible(false)
      })
    return () => {
      vigente = false
    }
  }, [consulta])

  // EQB16.4 · Decisión 20: la modalidad se lee recién al abrir el diálogo. Sin leerla, los textos de siempre.
  const [modalidad, setModalidad] = useState<Modalidad | null>(null)
  const particular = modalidad === 'particular'
  // EQC10.3: con modalidad curso, «grupo» se lee «curso».
  const v = vocabularioDe(modalidad)
  useEffect(() => {
    if (!abierto) return
    let vigente = true
    void pedirJson<PlanDelPanel>('/api/teacher/plan').then((respuesta) => {
      if (vigente && 'data' in respuesta) setModalidad(respuesta.data.plan?.modalidad ?? null)
    })
    return () => {
      vigente = false
    }
  }, [abierto])

  const puedeMandar = Boolean(disponible) && permitido && grupos.length > 0

  // LS8: la lista de tareas se lee al poder mandar y cada vez que se abre el diálogo.
  const leerTareas = useCallback(
    async ({ vigente }: Required<Vigencia>) => {
      // La primera lectura de las tareas ya vino con la página; al abrir el diálogo se vuelven a leer.
      if (delServidor.current && !abierto) return
      if (abierto) {
        setHecho(false)
        setSinAprobar(null)
        setError(null)
        setTareaId(null)
      }
      try {
        const res = await fetchCompartido('/api/teacher/quizzes?resumen=1')
        const datos = await res.json().catch(() => null)
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        if (!vigente()) return
        setTareas((datos?.quizzes ?? []) as TareaGuardada[])
        setEstado('listo')
      } catch {
        if (vigente()) setEstado('error')
      }
    },
    [abierto],
  )
  useCargaInicial(leerTareas, { activo: puedeMandar })

  // EQB14.3 / EQB15.3: las tareas que esta persona ya tiene, sea porque van a todo el grupo o porque está entre
  // los destinatarios. Si no se pueden leer, el servidor igual frena al mandar.
  const [asignadas, setAsignadas] = useState<{ classroomId: number; filas: { tareaId: number; destino: DestinatarioDeAsignacion }[] } | null>(null)
  useEffect(() => {
    if (!abierto || grupoId === null) return
    let vigente = true
    fetch(`/api/teacher/classrooms/${grupoId}/assignments`)
      .then((res) => (res.ok ? res.json() : null))
      .then((datos) => {
        const filas = (datos?.assignments ?? []) as Record<string, unknown>[]
        if (vigente) setAsignadas({ classroomId: grupoId, filas: filas.map((f) => ({ tareaId: Number(f.teacher_quiz_id), destino: destinatarioDeFila(f) })) })
      })
      // Sin la lista no se marca ninguna como «Ya la tiene»: se ofrecen todas y el servidor frena al mandar (con su mensaje).
      .catch(() => {
        if (vigente) setAsignadas({ classroomId: grupoId, filas: [] })
      })
    return () => {
      vigente = false
    }
  }, [abierto, grupoId])

  const grupo = useMemo(() => grupos.find((g) => g.classroomId === grupoId) ?? null, [grupos, grupoId])
  const mandables = useMemo(() => (grupo ? tareasMandables(tareas, grupo.materiaId) : []), [tareas, grupo])
  // EQC9.4: por lo mismo, la tarea marcada vale solo si está en la lista de ese grupo.
  const tareaId = mandables.some((t) => t.id === tareaMarcada) ? tareaMarcada : null
  const hechas = useMemo(() => new Set(tareasHechas.map(Number)), [tareasHechas])
  /** Por qué no se puede elegir (el texto de la opción), o null si todavía no la tiene. */
  const avisoDeQueLaTiene = (id: number) => {
    if (asignadas?.classroomId !== grupoId) return null
    const suyas = asignadas.filas.filter((f) => f.tareaId === id && leLlega(f.destino, destino))
    if (suyas.length === 0) return null
    if (!suyas.some((f) => esDelGrupo(f.destino))) return T.ficha.yaLaTieneElla
    return particular ? T.ficha.yaLaTieneParticular : v(T.ficha.yaLaTiene)
  }
  const yaLaTiene = (id: number) => avisoDeQueLaTiene(id) !== null
  const hayParaElegir = mandables.some((t) => !yaLaTiene(t.id))

  // CE2: con el grupo ya sabido cambia solo la materia; el alumno y los temas que trae `armarHref` (desde la ficha) se conservan.
  const hrefDeArmar = grupo ? conMateriaDelGrupo(armarHref, grupo.materiaId) : armarHref
  const hayTareas = grupos.some((g) => tareasMandables(tareas, g.materiaId).length > 0)
  // Mientras se leen las tareas, y si no se pudieron leer, la principal es armar; con error mandar aparece como secundaria (el diálogo explica).
  const mandarEsLaPrincipal = estado === 'listo' ? hayTareas : false
  const mostrarMandar = estado === 'listo' ? hayTareas : estado === 'error'

  if (!puedeMandar) {
    // EQB17.3: solo cuando lo que oculta el botón es el plan (con la 052 y con grupo). Sin `order-*`: se ve donde está en el DOM (LS453).
    const loOcultaElPlan = Boolean(disponible) && !permitido && !vencido && grupos.length > 0
    return (
      <>
        {hrefDeArmar && (
          <Boton asChild>
            <Link href={hrefDeArmar}>{T.ficha.armarNueva}</Link>
          </Boton>
        )}
        {loOcultaElPlan && <p className="nota w-full text-texto-suave">{T.ficha.soloPlanParticular}</p>}
        {/* L59 (K11) */}
        {vencido && <p className="nota w-full text-texto-suave">{PLAN.vencimiento.lineaResumida}</p>}
      </>
    )
  }

  async function mandar() {
    if (!grupo || tareaId === null || yaLaTiene(tareaId)) return
    setMandando(true)
    setError(null)
    let codigo: string | null = null
    try {
      const res = await fetch(`/api/teacher/classrooms/${grupo.classroomId}/assignments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teacherQuizId: tareaId, destinatarios: [destino], sumar: true }),
      })
      const datos = await res.json().catch(() => null)
      if (!res.ok) {
        if (res.status === 409 && datos?.codigo === CODIGO_SIN_APROBAR) {
          setSinAprobar(tareaId)
          return
        }
        codigo = datos?.codigo ?? null
        throw new Error(datos?.error || T.errores.otro)
      }
      const filas = (datos?.assignments ?? []) as { teacher_quiz_id?: unknown; opens_at?: string | null }[]
      const abre = filas.find((f) => Number(f.teacher_quiz_id) === tareaId)?.opens_at
      setAbreEl(abre && todaviaNoAbre(abre) ? abre : null)
      setHecho(true)
      window.dispatchEvent(new Event(EVENTO_TAREA_MANDADA))
    } catch (causa) {
      setError({ texto: textoDelError(causa, T.errores.otro), codigo })
    } finally {
      setMandando(false)
    }
  }

  return (
    <>
      {mostrarMandar && (
        <Boton variante={mandarEsLaPrincipal ? 'principal' : 'secundario'} onClick={() => setAbierto(true)}>
          <Send aria-hidden="true" strokeWidth={TRAZO_ICONO} />
          {T.ficha.boton}
        </Boton>
      )}
      {hrefDeArmar && (
        <Boton variante={mandarEsLaPrincipal ? 'secundario' : 'principal'} asChild>
          <Link href={hrefDeArmar}>{T.ficha.armarNueva}</Link>
        </Boton>
      )}

      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent
          className="max-h-[92dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto rounded-lg border-borde sm:max-w-[520px]"
          onOpenAutoFocus={(evento) => {
            // El foco empieza en la primera opción de «Qué tarea», no en la «×».
            const primera = contenido.current?.querySelector<HTMLElement>('input[type="radio"]')
            if (primera) {
              evento.preventDefault()
              primera.focus()
            }
          }}
        >
          {sinAprobar !== null ? (
            <div className="flex flex-col gap-4" data-falta-aprobar>
              <FaltaAprobar tareaId={sinAprobar} alIr={() => setAbierto(false)} />
            </div>
          ) : hecho ? (
            <div className="flex flex-col gap-4">
              <div>
                <DialogTitle className={TITULO}>{abreEl ? T.ficha.hechoProgramada(nombre) : T.ficha.hecho(nombre)}</DialogTitle>
                <DialogDescription className="mt-1 text-texto-suave">
                  {abreEl ? T.ficha.hechoProgramadaDetalle(fechaCortaAR(abreEl), horaAR(abreEl)) : T.ficha.hechoDetalle}
                </DialogDescription>
              </div>
              {linkPersonal && 'userId' in destino && (
                <CopiarLinkPersonal classroomId={linkPersonal.classroomId} userId={destino.userId} nombre={nombre} alCrear={alCrearLink} alApagar={alApagarLink} />
              )}
              <Boton variante="secundario" onClick={() => setAbierto(false)}>
                {T.ficha.cerrar}
              </Boton>
            </div>
          ) : (
            <div className="flex flex-col gap-4" ref={contenido}>
              <div>
                <DialogTitle className={TITULO}>{T.ficha.titulo(nombre)}</DialogTitle>
                <DialogDescription className="mt-1 text-texto-suave">{particular ? T.ficha.detalleParticular : v(T.ficha.detalle)}</DialogDescription>
              </div>

              {estado === 'cargando' && (
                <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
                  <Cargando />
                  {particular ? T.ficha.cargandoParticular : v(T.ficha.cargando)}
                </p>
              )}
              {estado === 'error' && (
                <p className="cuerpo-s text-flojo" role="alert">
                  {T.ficha.noSeLeyo}
                </p>
              )}

              {estado === 'listo' && (
                <>
                  {grupos.length > 1 && (
                    <fieldset className="min-w-0">
                      <legend className="nota mb-2 block font-semibold text-texto-suave">{particular ? T.ficha.materia : v(T.ficha.grupo)}</legend>
                      <div className="flex flex-wrap gap-2">
                        {grupos.map((g) => (
                          <Boton
                            key={g.classroomId}
                            variante="secundario"
                            aria-pressed={grupoId === g.classroomId}
                            className={`${PARTE_EN_RENGLONES} aria-pressed:border-texto`}
                            onClick={() => {
                              setGrupoId(g.classroomId)
                              setTareaId(null)
                            }}
                          >
                            {g.materia === g.nombre ? g.materia : `${g.materia} · ${g.nombre}`}
                          </Boton>
                        ))}
                      </div>
                    </fieldset>
                  )}

                  {grupo && (
                    <fieldset className="min-w-0">
                      <legend className="nota mb-2 block font-semibold text-texto-suave">{T.ficha.tarea}</legend>
                      {mandables.length === 0 ? (
                        <p className="cuerpo-s text-texto-suave">{T.ficha.sinTareas}</p>
                      ) : (
                        <ul role="list" className="flex max-h-64 flex-col gap-2 overflow-y-auto p-1">
                          {mandables.map((t) => (
                            <li key={t.id}>
                              <label className="cuerpo-s flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-borde bg-superficie-tarjeta px-3 py-2 text-texto has-[[aria-disabled=true]]:cursor-default has-[[aria-disabled=true]]:bg-superficie-suave has-[:checked]:border-texto has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2">
                                <input
                                  type="radio"
                                  name="tarea-para-el-alumno"
                                  checked={tareaId === t.id && !yaLaTiene(t.id)}
                                  // `aria-disabled` y no `disabled`: el foco puede llegar y se escucha por qué no se elige.
                                  aria-disabled={yaLaTiene(t.id) || undefined}
                                  onChange={() => {
                                    if (!yaLaTiene(t.id)) setTareaId(t.id)
                                  }}
                                  className="size-5 shrink-0 accent-accion"
                                />
                                <span className="min-w-0">
                                  <span className="block break-words font-semibold">{t.title}</span>
                                  <span className="nota block text-texto-suave">{T.ficha.preguntas(t.question_count)}</span>
                                  {yaLaTiene(t.id) && <span className="nota block text-texto-suave">{avisoDeQueLaTiene(t.id)}</span>}
                                </span>
                                {hechas.has(t.id) && (
                                  <Insignia className="ml-auto">
                                    {T.ficha.yaLaHizo}
                                  </Insignia>
                                )}
                              </label>
                            </li>
                          ))}
                        </ul>
                      )}
                      {/* AS8b: con tareas para elegir, «Armarle una tarea nueva» queda sólo en la ficha (no dos veces a la vista). */}
                      {!hayParaElegir && (
                        <>
                          <Boton asChild className="mt-3">
                            <Link href={`/teacher?seccion=tareas&armar=1&materia=${grupo.materiaId}`} onClick={() => setAbierto(false)}>
                              {T.ficha.armarNueva}
                            </Link>
                          </Boton>
                          <p className="nota mt-1 text-texto-suave">{T.ficha.armarNuevaAyuda}</p>
                        </>
                      )}
                    </fieldset>
                  )}

                  {hayParaElegir && (
                    <>
                      <Boton ancho className={PARTE_EN_RENGLONES} onClick={mandar} disabled={mandando || tareaId === null || yaLaTiene(tareaId) || !grupo} aria-describedby="mandar-a-uno-ayuda">
                        {mandando && <Cargando />}
                        {mandando ? T.ficha.mandando : T.ficha.mandar(nombre)}
                      </Boton>
                      {tareaId === null && (
                        <p id="mandar-a-uno-ayuda" className="nota -mt-2 text-texto-suave">
                          {T.ficha.elegirTarea}
                        </p>
                      )}
                    </>
                  )}
                  {error && (
                    <p className="cuerpo-s text-flojo" role="alert">
                      {particular ? errorParaLaParticular(error.texto, error.codigo) : esTextoFijoAlMandar(error.texto) ? v(error.texto) : error.texto}
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

/**
 * CE2 · El destino de «Armarle una tarea nueva» con la materia del grupo, sin perder el alumno ni los temas que pidió la ficha.
 * EQC9.5 · Con otra materia que la pedida, los temas no van: son de la otra.
 */
export function conMateriaDelGrupo(armarHref: string | undefined, materiaId: number): string {
  const base = `/teacher?seccion=tareas&armar=1&materia=${materiaId}`
  if (!armarHref) return base
  const consulta = new URLSearchParams(armarHref.split('?')[1] ?? '')
  if (!consulta.get('alumno')) return base
  if (consulta.has('materia') && consulta.get('materia') !== String(materiaId)) consulta.delete('temas')
  consulta.set('materia', String(materiaId))
  return `/teacher?${consulta.toString()}`
}
