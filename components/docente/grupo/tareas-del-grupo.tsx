'use client'

import { fechaCortaAR } from '@/lib/fecha-ar'
import { CODIGO_CIERRE_ANTES_DE_APERTURA, assignmentState, estaCerrada } from '@/lib/classrooms'
import { puedeEntregarDiagnostico } from '@/lib/diagnostico-alumnos'
import type { TeacherQuiz } from '@/lib/types'
import { tareaDesdeFila } from '@/lib/tarea-docente'
import { tareaDeLaUrl } from '@/lib/quien-hizo'
import { exportarParaMoodleAlPedirlo } from '@/lib/exportar-moodle-perezoso'
import { avisoSinMoodle } from '@/lib/puede-exportar'
import { textoDelError } from '@/lib/mensaje-de-error'
import { useToast } from '@/hooks/use-toast'
import type { FormatoMoodle } from '@/lib/moodle-xml'
import { ShareQuizDialog } from '@/components/share-quiz-dialog'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useReducedMotion } from 'framer-motion'
import { Trash2, Users } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { Anuncio } from '@/components/sistema/anuncio'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { Cargando } from '@/components/sistema/cargando'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { formatDateTime, formatScore } from '@/components/classroom-report-parts'
import { tamanoDeTarea } from '@/lib/diagnostico'
import { pedirJson } from '@/lib/pedir-json'
import { linkParaRecordar } from '@/lib/compartir-tarea'
import { useEsGrupoDelCurso } from '@/components/docente/grupo-del-curso'
import { useOrigen } from '@/hooks/use-origen'
import { ASIGNACIONES_INDIVIDUALES, AVISOS_DE_EXITO, DUPLICAR_TAREA, ERRORES, ETIQUETAS_ACCESIBLES, FECHA_DE_LA_TAREA, NOTA_PARCIAL, PAGINA_DEL_GRUPO, SIN_DESTINATARIOS, type Vocabulario } from '@/lib/textos'
import type { TareaDelInforme } from './use-informe-del-grupo'
import { PlanillaDeTarea } from './planilla-de-tarea'
import { CambiarLaFecha } from './cambiar-la-fecha'
import { cn } from '@/lib/utils'
import { QuienFalta } from './quien-falta'
import { useQuienFaltaDelGrupo } from './use-quien-falta'
import { RindiendoAhora } from './rindiendo-ahora'

/** AO7 · Hasta cuántas tarjetas abiertas se mira «rindiendo ahora» a la vez (una lectura liviana por tarjeta). */
const MAX_TARJETAS_EN_VIVO = 8

/** CE5 · Para cuántas tarjetas (las primeras) se piden los nombres de «Quién falta»: un solo pedido por grupo, no uno por tarea. */
const MAX_TARJETAS_CON_NOMBRES = 6

/** Las tareas armadas para un solo alumno. */
function individualesDe(tareas: TareaDelInforme[]): TareaDelInforme[] {
  return tareas.filter((t) => t.individual)
}

/** «29/11». */
function diaYMes(iso: string): string {
  return fechaCortaAR(iso)
}

/** EQB14.1 · La fecha en que abre una tarea programada; si ya abrió (o no tiene fecha), nada. */
function abreEl(tarea: TareaDelInforme, ahora: number): string | undefined {
  return tarea.opensAt && assignmentState(tarea, 0, new Date(ahora)) === 'programada' ? diaYMes(tarea.opensAt) : undefined
}

const T0 = PAGINA_DEL_GRUPO.tareas
const sinCambios: Vocabulario = (texto) => texto
/** EQB2.2b · La planilla abierta va después de las tarjetas: el botón de la tarjeta dice a cuál región controla. */
const ID_PLANILLA = 'planilla-de-la-tarea-abierta'

/** Un error sin mensaje legible (vacío, «HTTP 404» o el genérico de `pedirJson` cuando el servidor no dijo nada) se dice con el texto propio; el del servidor se respeta. */
function mensajeLegible(error: string, propio: string): string {
  return !error.trim() || /^HTTP \d{3}$/.test(error.trim()) || error === ERRORES.generico ? propio : error
}

/** EQD6.1 · Un diagnóstico cerrado hace poco todavía recibe la entrega de quien lo estaba haciendo. */
const aunEntrega = (tarea: TareaDelInforme, ahora: number) => tarea.tipo === 'diagnostico' && puedeEntregarDiagnostico('vencida', tarea.dueAt, new Date(ahora), 0, null)

/**
 * M3: la pestaña Tareas. Lo mandado al grupo, con su estado y cuántos lo
 * hicieron. M4: cada tarea abre su planilla (quién la hizo), con `?tarea=ID`
 * en la URL.
 */
export function TareasDelGrupo({
  grupoId,
  codigo,
  tareas,
  alCambiar,
  alMandarTarea,
  materiaId,
  cerrado = false,
  mandarSecundario = false,
  particular = false,
  vocabulario: v = sinCambios,
  hayAlumnos = false,
  huecoDeQuienHizo,
}: {
  /** EQB24.1 · Dónde se dibuja el panel «Quién hizo» (arriba de la página). Sin pasarlo, va donde siempre; `null`, todavía no está. */
  huecoDeQuienHizo?: HTMLElement | null
  grupoId: number
  /** EQB1.2 · Docente particular (o el grupo oculto de su materia): el texto habla de alumnos, no de «grupo». */
  particular?: boolean
  /** EQB18.3 · En curso, «curso» donde el resto dice «grupo» (`vocabularioDe`). */
  vocabulario?: Vocabulario
  /** EQB29.1b · El grupo tiene alumnos (o invitados), aunque una tarea no tenga destinatarios. */
  hayAlumnos?: boolean
  /** AO5 · El código del grupo: arma el link que va en los mensajes de WhatsApp. */
  codigo?: string
  /** CI4 · La materia del grupo, para «Armarle una tarea» del menú de cada fila. */
  materiaId?: number
  tareas: TareaDelInforme[]
  alCambiar: () => void
  /** AG4 · El primer paso del vacío: abre «Mandar tarea» de la página del grupo. */
  alMandarTarea?: () => void
  /** EQB27.2b · Sin alumnos el primario es «Copiar link» (cabecera): el «Mandar tarea» del vacío acompaña. */
  mandarSecundario?: boolean
  /** AG4 · Con el grupo cerrado el vacío dice por qué no hay botón. */
  cerrado?: boolean
}) {
  // EQB1.2 · Para el particular, los textos que dicen «grupo» se cambian; el resto es el mismo.
  const T = particular ? { ...T0, titulo: T0.particular.titulo, quitar: T0.particular.quitar, noSePudoCerrarAntesDeAbrir: T0.particular.noSePudoCerrarAntesDeAbrir, vacio: { ...T0.vacio, detalle: T0.particular.vacioDetalle }, quitarDialogo: { ...T0.quitarDialogo, titulo: T0.particular.quitarTitulo, detalle: T0.particular.quitarDetalle } } : { ...T0, titulo: v(T0.titulo), quitar: v(T0.quitar), noSePudoCerrarAntesDeAbrir: v(T0.noSePudoCerrarAntesDeAbrir), vacio: { ...T0.vacio, detalle: v(T0.vacio.detalle), cerrado: v(T0.vacio.cerrado) }, quitarDialogo: { ...T0.quitarDialogo, titulo: (tarea: string) => v(T0.quitarDialogo.titulo('\u0000')).replace('\u0000', () => tarea), detalle: v(T0.quitarDialogo.detalle) } }
  const [error, setError] = useState<string | null>(null)
  const [ocupada, setOcupada] = useState<number | null>(null)
  // W2: la copia que se está mandando a otro grupo.
  const [copia, setCopia] = useState<TeacherQuiz | null>(null)
  const { toast } = useToast()
  // L59 (K13): en el gratis no hay Moodle, como en «Mis tareas».
  async function exportar(formato: FormatoMoodle) {
    if (!copia) return
    try {
      const sinMoodle = await avisoSinMoodle(copia.teacherProgramId)
      if (sinMoodle) return void toast(sinMoodle)
      const archivo = await exportarParaMoodleAlPedirlo(copia, formato)
      toast({ title: AVISOS_DE_EXITO.exportacion.titulo, description: AVISOS_DE_EXITO.exportacion.archivo(archivo) })
    } catch (error) {
      toast({ title: ERRORES.exportarMoodle.titulo, description: textoDelError(error, ERRORES.exportarMoodle.detalle) })
    }
  }
  // EQB6.2 · La tarea que se está duplicando (el pedido tarda unos segundos) y adónde vuelve el foco al cerrar el diálogo.
  const [duplicando, setDuplicando] = useState<number | null>(null)
  const duplicandoRef = useRef(false)
  const focoAlCerrar = useRef<{ original: number; copiaQuizId: number | null } | null>(null)
  // AF1: cerrar una tarea pregunta antes; la fecha que tenía se guarda para poder deshacer.
  // «Ahora» se fija al abrir y se renueva cuando una tarea cambia: leer el reloj en el render no es puro.
  const [ahora, setAhora] = useState(() => Date.now())
  // Cada minuto, para que «Cerrada» aparezca sin recargar cuando pasa la fecha límite.
  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), 60_000)
    return () => clearInterval(reloj)
  }, [])
  const [porQuitar, setPorQuitar] = useState<TareaDelInforme | null>(null)
  const [porCerrar, setPorCerrar] = useState<TareaDelInforme | null>(null)
  const [aviso, setAviso] = useState<{ tareaId: number; texto: string; deshacer?: { tareaId: number; dueAt: string | null; titulo: string } } | null>(null)

  /** Cambia sólo la fecha límite de UNA tarea; el servidor valida que sea del docente. */
  async function cambiarLimite(tarea: TareaDelInforme, dueAt: string | null, extra?: { cerrar?: true; restaurar?: true }): Promise<boolean> {
    setOcupada(tarea.id)
    const respuesta = await pedirJson(`/api/teacher/classrooms/${grupoId}/assignments/${tarea.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dueAt, ...extra }),
    })
    setOcupada(null)
    if ('error' in respuesta) {
      // El 400 de «la fecha límite tiene que ser posterior a la apertura» (una tarea que abrió
      // mientras tanto, o una pantalla vieja) se dice con texto propio; el resto, como lo dio el servidor.
      setError(respuesta.codigo === CODIGO_CIERRE_ANTES_DE_APERTURA ? T.noSePudoCerrarAntesDeAbrir : mensajeLegible(respuesta.error, T.noSePudoCerrar))
      return false
    }
    setError(null)
    setAhora(() => Date.now())
    alCambiar()
    return true
  }

  async function cerrarTarea(tarea: TareaDelInforme) {
    const anterior = tarea.dueAt
    const bien = await cambiarLimite(tarea, new Date().toISOString(), { cerrar: true })
    setPorCerrar(null)
    if (bien) setAviso({ tareaId: tarea.id, texto: T.cerroAviso(tarea.title), deshacer: { tareaId: tarea.id, dueAt: anterior, titulo: tarea.title } })
  }

  async function reabrirTarea(tarea: TareaDelInforme) {
    if (await cambiarLimite(tarea, null)) setAviso({ tareaId: tarea.id, texto: T.reabrioAviso(tarea.title) })
  }

  async function deshacerCierre(deshacer: { tareaId: number; dueAt: string | null; titulo: string }) {
    const tarea = tareas.find((t) => t.id === deshacer.tareaId)
    // Deshacer repone lo que había, aunque esa fecha haya pasado entretanto (sin mirar el reloj del celular).
    if (tarea && (await cambiarLimite(tarea, deshacer.dueAt, { restaurar: true }))) setAviso({ tareaId: deshacer.tareaId, texto: T.deshizoAviso(deshacer.titulo) })
  }

  // EQC12.1 · La tarea a la que se le está cambiando la fecha.
  const [porFechar, setPorFechar] = useState<TareaDelInforme | null>(null)
  const botonDeFecha = useRef<number | null>(null)

  async function duplicar(tarea: TareaDelInforme) {
    // EQB6.2 · Un segundo Enter mientras espera no crea otra copia (el botón sigue recibiendo el foco, por eso no es `disabled`).
    if (!tarea.teacherQuizId || duplicandoRef.current || ocupada === tarea.id) return
    duplicandoRef.current = true
    setDuplicando(tarea.id)
    setError(null)
    const res = await pedirJson<{ quiz: Record<string, unknown> }>(`/api/teacher/quizzes/${tarea.teacherQuizId}/duplicar`, { method: 'POST' })
    duplicandoRef.current = false
    setDuplicando(null)
    if ('error' in res) {
      setError(DUPLICAR_TAREA.noSePudo)
      return
    }
    focoAlCerrar.current = { original: tarea.id, copiaQuizId: null }
    setCopia(tareaDesdeFila(res.data.quiz))
  }

  /** EQB6.2 · Al cerrar el diálogo de la copia, el foco vuelve a «Duplicar» de la tarea original; si la copia aparece en la lista, a la suya. */
  function irAlBotonDuplicar(selector: string) {
    document.querySelector<HTMLElement>(selector)?.focus()
  }
  function alCerrarLaCopia() {
    const quizDeLaCopia = copia?.id ?? null
    const destino = focoAlCerrar.current
    setCopia(null)
    alCambiar()
    if (destino) {
      focoAlCerrar.current = { ...destino, copiaQuizId: quizDeLaCopia }
      // Radix devuelve el foco al desmontar el diálogo; esto va después, para que gane el botón correcto.
      setTimeout(() => irAlBotonDuplicar(`[data-duplicar-de="${destino.original}"]`), 0)
    }
  }
  // La copia mandada aparece en la lista cuando el grupo se vuelve a leer: el foco pasa a su tarjeta.
  useEffect(() => {
    const destino = focoAlCerrar.current
    if (!destino || destino.copiaQuizId === null) return
    const propia = tareas.find((t) => t.teacherQuizId === destino.copiaQuizId)
    if (!propia) return
    focoAlCerrar.current = null
    irAlBotonDuplicar(`[data-duplicar-de="${propia.id}"]`)
  }, [tareas])
  const delGrupo = tareas.filter((t) => !t.individual)
  const faltanPorTarea = useQuienFaltaDelGrupo(
    grupoId,
    delGrupo.filter((t) => t.pendingCount > 0).slice(0, MAX_TARJETAS_CON_NOMBRES).map((t) => t.id),
    delGrupo.map((t) => `${t.id}:${t.submittedCount}`).join(','),
  )
  // EQB22.2 · Sin el dominio todavía no se arma el mensaje: los botones que lo usan llegan con la lista, ya hidratados.
  const origen = useOrigen()
  // L59 (K9): en un grupo de un curso del instituto el recordatorio lleva el link de la tarea.
  const delCurso = useEsGrupoDelCurso(codigo)
  const recordatorioDe = (tarea: TareaDelInforme) =>
    codigo && origen && delCurso !== undefined
      ? { tarea: tarea.title, hasta: tarea.dueAt ? new Date(tarea.dueAt) : null, link: linkParaRecordar(origen, { codigo, asignacionId: tarea.id, delCurso }) ?? '' }
      : undefined
  const router = useRouter()
  const ruta = usePathname()
  const consulta = useSearchParams()
  // `?tarea=` es la asignación; `?tareaDe=` (desde «Ver quién la hizo» de Mis tareas) es la tarea guardada.
  const pedida = tareaDeLaUrl(tareas, consulta)
  const tareaAbierta = delGrupo.find((t) => t.id === pedida?.id) ?? null
  const individualAbierta = individualesDe(tareas).find((t) => t.id === pedida?.id) ?? null
  const planillaRef = useRef<HTMLDivElement>(null)
  // EQB6.3b · H06: la región se nombra con el título visible de la planilla; Escape la oculta y vuelve a «Ocultar».
  const idTituloPlanilla = useId()
  const botonOcultarRef = useRef<HTMLButtonElement>(null)
  function escapeOculta(e: KeyboardEvent<HTMLElement>) {
    if (e.key !== 'Escape' || e.defaultPrevented) return
    // Un menú o un diálogo abierto desde la planilla cierra con su propio Escape.
    if ((e.target as HTMLElement).closest('[role="menu"], [role="dialog"], [role="alertdialog"]')) return
    e.preventDefault()
    const boton = botonOcultarRef.current
    verQuienes(null)
    boton?.focus()
  }
  const sinMovimiento = useReducedMotion()
  const idAbierta = tareaAbierta?.id ?? individualAbierta?.id ?? null
  // AT6b · «Ver quién» de «Esta semana» llega con `&faltan=<tarea>`: se abre «Quién falta» de esa tarea y la página va hasta ella.
  const faltanDeEntrada = Number(consulta?.get('faltan') ?? 0)
  const quienFaltaRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (faltanDeEntrada > 0) quienFaltaRef.current?.scrollIntoView?.({ block: 'center', behavior: sinMovimiento ? 'auto' : 'smooth' })
  }, [faltanDeEntrada, sinMovimiento, tareas.length])

  // AO7: al abrir el panel de una tarea, la página va hasta él (en vivo no puede quedar enterrado).
  useEffect(() => {
    if (idAbierta !== null) {
      // EQB24.1 · Arriba de la página se muestra el título junto con el panel, y sólo se mueve si el panel no está a la vista.
      const arriba = planillaRef.current?.getBoundingClientRect().top ?? 0
      const destino = huecoDeQuienHizo ? (arriba < 0 || arriba > window.innerHeight / 2 ? huecoDeQuienHizo.closest('header') : null) : planillaRef.current
      destino?.scrollIntoView?.({ block: 'start', behavior: sinMovimiento ? 'auto' : 'smooth' })
      // EQB2.2b · El foco va a la planilla (su región lleva el nombre de la tarea): quien usa teclado no queda en un botón que quedó arriba.
      planillaRef.current?.focus?.({ preventScroll: true })
    }
  }, [idAbierta, sinMovimiento, huecoDeQuienHizo])

  // Las tarjetas que miran «rindiendo ahora»: abiertas de verdad (ya empezaron y no se cerraron), con tope.
  const conEnVivo = new Set(
    delGrupo
      .filter((t) => !estaCerrada(t, ahora) && assignmentState(t, 0, new Date(ahora)) !== 'programada')
      .slice(0, MAX_TARJETAS_EN_VIVO)
      .map((t) => t.id),
  )

  function verQuienes(id: number | null) {
    const params = new URLSearchParams(consulta?.toString() ?? '')
    if (id) params.set('tarea', String(id))
    else params.delete('tarea')
    // `tareaDe` (de «Ver quién la hizo» en Mis tareas) también se va: si no, la planilla se reabre sola.
    params.delete('tareaDe')
    for (const clave of [...params.keys()]) if (clave.startsWith('t-')) params.delete(clave)
    const texto = params.toString()
    router.replace(`${ruta}${texto ? `?${texto}` : ''}`, { scroll: false })
  }
  const individuales = individualesDe(tareas)
  const textoYaNoEsta = (tarea: TareaDelInforme) =>
    tarea.deVarios && tarea.destinatariosElegidos !== 1
      ? particular ? SIN_DESTINATARIOS.losAlumnosNoEstanParticular : SIN_DESTINATARIOS.losAlumnosNoEstan(v)
      : particular ? SIN_DESTINATARIOS.elAlumnoNoEstaParticular : SIN_DESTINATARIOS.elAlumnoNoEsta(v)
  /** EQB29.1 · Qué decir de una tarea que no recibe nadie; con alumnos en el grupo, es que los elegidos se fueron. */
  const textoSinDestinatarios = (tarea: TareaDelInforme) =>
    tarea.sinDestinatariosActivos
      ? textoYaNoEsta(tarea)
      : (tarea.deVarios || tarea.individual) && hayAlumnos
      ? particular ? SIN_DESTINATARIOS.seFueronParticular : SIN_DESTINATARIOS.seFueron(v)
      : particular ? SIN_DESTINATARIOS.particular : SIN_DESTINATARIOS.grupo(v)
  /** EQB24.1 · El panel abierto va al hueco de arriba cuando la página lo pide. */
  const enElHueco = (panel: ReactNode) => (huecoDeQuienHizo === undefined ? panel : huecoDeQuienHizo && createPortal(panel, huecoDeQuienHizo))
  const codigoParaElLink = cerrado ? undefined : codigo

  async function quitar(tarea: TareaDelInforme) {
    setOcupada(tarea.id)
    const respuesta = await pedirJson(`/api/teacher/classrooms/${grupoId}/assignments/${tarea.id}`, { method: 'DELETE' })
    setOcupada(null)
    setPorQuitar(null)
    setError('error' in respuesta ? mensajeLegible(respuesta.error, T.noSePudoQuitar) : null)
    alCambiar()
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
      {/* CA3 · Quien rinde ahora va primero: arriba de todo, no enterrado en la tarjeta de su tarea. */}
      {conEnVivo.size > 0 && (
        <div data-rindiendo-arriba="" className="contents">
          {delGrupo
            .filter((t) => conEnVivo.has(t.id) && tareaAbierta?.id !== t.id)
            .map((t) => (
              <RindiendoAhora key={t.id} grupoId={grupoId} tareaId={t.id} titulo={t.title} alTocar={() => verQuienes(t.id)} />
            ))}
        </div>
      )}
      <h2 className="cuerpo font-bold text-texto">{T.titulo}</h2>
      {error && (
        <p className="nota text-flojo" role="alert">
          {error}
        </p>
      )}
      {delGrupo.length === 0 && (
        <EstadoVacio
          titulo={T.vacio.titulo}
          detalle={cerrado ? T.vacio.cerrado : T.vacio.detalle}
          accion={
            alMandarTarea && (
              <Boton variante={mandarSecundario ? 'secundario' : 'principal'} onClick={alMandarTarea}>
                {T.vacio.mandar}
              </Boton>
            )
          }
        />
      )}

      {/* CE7b · Todas las tarjetas del mismo ancho (la abierta no se ensancha a toda la fila): `auto-fit` reparte la fila entre las que hay. */}
      <ul role="list" className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(260px,1fr))]">
        {delGrupo.map((tarea) => {
          const cerrada = estaCerrada(tarea, ahora)
          // Un diagnóstico se cierra desde su pestaña (tiene su propio margen); una tarea que
          // todavía no abrió no se puede cerrar: su fecha límite quedaría antes de la apertura.
          const esDiagnostico = tarea.tipo === 'diagnostico'
          // EQB9.3 · El estado sale de `assignmentState` (el mismo que ve el alumno), no de fechas sueltas.
          const sinAbrir = assignmentState(tarea, 0, new Date(ahora)) === 'programada'
          const destinatarios = tarea.submittedCount + tarea.pendingCount
          // EQC8.2 · Quienes entraron después del vencimiento no van en «X de N», pero la tarea sí tiene a quién mostrar.
          const llegaronTarde = tarea.lateCount ?? 0
          return (
          <li
            key={tarea.id}
            className="flex min-w-0 flex-col gap-2 self-start rounded-md border border-borde p-3"
          >
            <div>
              <p className="cuerpo-s break-words font-semibold text-texto">{tarea.title}</p>
              <p className="nota text-texto-suave">{tamanoDeTarea(tarea.questionCount)}</p>
            </div>
            <p className="flex flex-wrap gap-2">
              {/* EQB29.1 · Sin destinatarios no hay «0 de 0» que contar ni nadie que la haya entregado. */}
              {/* EQB36.3d · Sin destinatarios activos se dice también antes de abrir: no la va a recibir nadie. */}
              {tarea.sinDestinatariosActivos || (destinatarios + llegaronTarde === 0 && !sinAbrir) ? (
                <span className="nota text-texto-suave" data-sin-destinatarios>
                  {textoSinDestinatarios(tarea)}
                </span>
              ) : destinatarios === 0 && !sinAbrir ? null : (
              /* «Entregaron X de N» ya dice cuántos faltan: con alguien pendiente y la tarea abierta, va con el aviso del token. */
              <span
                className={
                  tarea.pendingCount > 0 && !cerrada && !sinAbrir
                    ? 'nota rounded-sm border border-flojo bg-flojo-fondo px-2 py-0.5 text-flojo'
                    : 'nota rounded-sm bg-superficie-suave px-2 py-0.5 text-texto'
                }
              >
                {sinAbrir && tarea.opensAt ? T.programadaAbre(diaYMes(tarea.opensAt)) : T.entregaronDe(tarea.submittedCount, destinatarios)}
              </span>
              )}
              {cerrada && <span className="nota rounded-sm border border-borde px-2 py-0.5 text-texto">{T.cerrada}</span>}
            </p>
            {esDiagnostico && !cerrada && <p className="nota text-texto-suave">{T.seCierraDesdeDiagnosticos}</p>}
            {/* AO7: con la tarea ya cerrada o vencida no se recuerda lo que ya no se puede hacer. */}
            {/* EQB9.3 · Una tarea que todavía no abrió no tiene a nadie «faltando». */}
            {!sinAbrir && destinatarios + llegaronTarde > 0 && (
            <div ref={faltanDeEntrada === tarea.id ? quienFaltaRef : undefined} className="scroll-mt-24" data-quien-falta-de={tarea.id}>
              <QuienFalta
                key={`${tarea.id}-${tarea.submittedCount}-${cerrada}`}
                entraronDespues={llegaronTarde}
                conSumados={tarea.lateGuests}
                grupoId={grupoId}
                tareaId={tarea.id}
                cantidad={tarea.pendingCount}
                recordatorio={recordatorioDe(tarea)}
                cerradaEl={cerrada && tarea.dueAt ? diaYMes(tarea.dueAt) : undefined}
                abiertoDeEntrada={faltanDeEntrada === tarea.id}
                nombresDeEntrada={faltanPorTarea.get(tarea.id)}
              />
            </div>
            )}
            <ul role="list" className="nota flex flex-col gap-0.5 text-texto-suave">
              {/* EQB24.1 · Sin dato no hay fila. */}
              {!esDiagnostico && tarea.averageScore !== null && (
                <li>
                  {T.promedio(formatScore(tarea.averageScore))}
                  {tarea.porCorregir ? ` · ${NOTA_PARCIAL.porCorregir(tarea.porCorregir)}` : null}
                </li>
              )}
              {tarea.opensAt && <li>{T.desde(formatDateTime(tarea.opensAt))}</li>}
              {tarea.dueAt && <li>{T.hasta(formatDateTime(tarea.dueAt))}</li>}
              <li>{T.intentos(tarea.maxAttempts, tarea.attemptCount)}</li>
            </ul>
            <Anuncio texto={aviso && aviso.tareaId === tarea.id ? aviso.texto : null} />
            {aviso && aviso.tareaId === tarea.id && (
              <p className="cuerpo-s flex flex-wrap items-center gap-2 rounded-md border border-borde bg-superficie-suave p-3 text-texto">
                <span aria-hidden="true">{aviso.texto}</span>
                {aviso.deshacer && (
                  <Boton variante="secundario" disabled={ocupada !== null} onClick={() => void deshacerCierre(aviso.deshacer!)}>
                    {T.deshacer}
                  </Boton>
                )}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Boton
                data-recorrido="grupo-quienes"
                ref={tareaAbierta?.id === tarea.id ? botonOcultarRef : undefined}
                // EQB26.1 · Con «Quién hizo» arriba, «Ocultar» no compite en azul con «Mandarle el link».
                variante={tareaAbierta?.id === tarea.id && huecoDeQuienHizo === undefined ? 'principal' : 'secundario'}
                aria-expanded={tareaAbierta?.id === tarea.id}
                aria-controls={tareaAbierta?.id === tarea.id ? ID_PLANILLA : undefined}
                aria-label={ETIQUETAS_ACCESIBLES.conContexto(tareaAbierta?.id === tarea.id ? T0.ocultarQuienes : T0.verQuienes, tarea.title)}
                onClick={() => verQuienes(tareaAbierta?.id === tarea.id ? null : tarea.id)}
              >
                <Users aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                {tareaAbierta?.id === tarea.id ? T0.ocultarQuienes : T0.verQuienes}
              </Boton>
              {esDiagnostico || (sinAbrir && !cerrada) ? null : cerrada ? (
                <Boton variante="secundario" aria-label={ETIQUETAS_ACCESIBLES.conContexto(T.reabrir, tarea.title)} disabled={ocupada === tarea.id} onClick={() => void reabrirTarea(tarea)}>
                  {T.reabrir}
                </Boton>
              ) : (
                <Boton variante="secundario" aria-label={ETIQUETAS_ACCESIBLES.conContexto(T.cerrar, tarea.title)} disabled={ocupada === tarea.id} onClick={() => setPorCerrar(tarea)}>
                  {T.cerrar}
                </Boton>
              )}
            </div>
            {/* Lo menos frecuente y lo que borra, aparte y sin peso: dos botones fantasma. */}
            <div className="flex flex-wrap gap-1 border-t border-borde pt-2">
              {!esDiagnostico && (
                <Button
                  variant="ghost"
                  className="min-h-11 px-3 font-semibold text-texto hover:bg-superficie-suave hover:text-texto focus-visible:outline focus-visible:outline-2 focus-visible:outline-foco"
                  data-fecha-de={tarea.id}
                  aria-label={ETIQUETAS_ACCESIBLES.conContexto(FECHA_DE_LA_TAREA.cambiar, tarea.title)}
                  disabled={ocupada === tarea.id}
                  onClick={() => {
                    botonDeFecha.current = tarea.id
                    setPorFechar(tarea)
                  }}
                >
                  {FECHA_DE_LA_TAREA.cambiar}
                </Button>
              )}
              {tarea.teacherQuizId && (
                <Button
                  variant="ghost"
                  className="min-h-11 px-3 font-semibold text-texto hover:bg-superficie-suave hover:text-texto focus-visible:outline focus-visible:outline-2 focus-visible:outline-foco aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
                  data-duplicar-de={tarea.id}
                  aria-label={ETIQUETAS_ACCESIBLES.conContexto(duplicando === tarea.id ? DUPLICAR_TAREA.duplicando : particular ? T0.particular.duplicar : v(DUPLICAR_TAREA.botonGrupo), tarea.title)}
                  aria-disabled={duplicando !== null || ocupada === tarea.id || undefined}
                  onClick={() => void duplicar(tarea)}
                >
                  {duplicando === tarea.id ? DUPLICAR_TAREA.duplicando : particular ? T0.particular.duplicar : v(DUPLICAR_TAREA.botonGrupo)}
                </Button>
              )}
              <Button
                variant="ghost"
                className="min-h-11 px-3 font-semibold text-texto hover:bg-superficie-suave hover:text-texto focus-visible:outline focus-visible:outline-2 focus-visible:outline-foco"
                aria-label={ETIQUETAS_ACCESIBLES.conContexto(T.quitar, tarea.title)}
                disabled={ocupada === tarea.id}
                onClick={() => setPorQuitar(tarea)}
              >
                <Trash2 aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                {T.quitar}
              </Button>
            </div>
          </li>
          )
        })}
      </ul>

      {/* EQB2.2 · La planilla abierta ocupa todo el ancho de la sección, debajo de las tarjetas: dentro de una tarjeta de la grilla quedaba en 360 px. */}
      {tareaAbierta && enElHueco(
        <div
          ref={planillaRef}
          id={ID_PLANILLA}
          role="region"
          aria-label={T0.planilla.titulo(tareaAbierta.title)}
          aria-labelledby={idTituloPlanilla}
          onKeyDown={escapeOculta}
          tabIndex={-1}
          data-planilla-abierta=""
          className={cn(
            'flex min-w-0 scroll-mt-24 flex-col gap-2 rounded-md border border-borde p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-foco sm:p-4',
            // EQB25.1 · Dentro de la tarjeta de cabecera, en celular no suma su borde ni su padding.
            // EQB26.1 · El margen negativo compensa el padding: mismo lugar, con aire para el contorno de foco.
            huecoDeQuienHizo !== undefined && 'max-sm:-mx-2 max-sm:border-0 max-sm:p-2',
          )}
        >
          <PlanillaDeTarea
            key={tareaAbierta.id}
            idTitulo={idTituloPlanilla}
            grupoId={grupoId}
            tareaId={tareaAbierta.id}
            titulo={tareaAbierta.title}
            esDiagnostico={tareaAbierta.tipo === 'diagnostico'}
            mensaje={recordatorioDe(tareaAbierta)}
            materiaId={materiaId ?? null}
            particular={particular}
            vocabulario={v}
            cerrada={estaCerrada(tareaAbierta, ahora)}
            aunEntrega={aunEntrega(tareaAbierta, ahora)}
            abreEl={abreEl(tareaAbierta, ahora)}
            codigo={codigoParaElLink}
            tituloH2={huecoDeQuienHizo !== undefined}
            sinDestinatarios={textoSinDestinatarios(tareaAbierta)}
          />
        </div>
      )}

      <Dialog open={porQuitar !== null} onOpenChange={(abre) => !abre && ocupada === null && setPorQuitar(null)}>
        <DialogContent className="rounded-lg border-borde sm:max-w-[440px]">
          <DialogTitle className="text-texto">{T.quitarDialogo.titulo(porQuitar?.title ?? '')}</DialogTitle>
          <DialogDescription className="text-texto-suave">{T.quitarDialogo.detalle}</DialogDescription>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Boton variante="secundario" autoFocus disabled={ocupada !== null} onClick={() => setPorQuitar(null)}>
              {T.quitarDialogo.cancelar}
            </Boton>
            <Boton variante="destructivo" disabled={ocupada !== null} onClick={() => porQuitar && void quitar(porQuitar)}>
              {ocupada !== null && <Cargando />}
              {ocupada !== null ? T.quitarDialogo.quitando : T.quitarDialogo.confirmar}
            </Boton>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={porCerrar !== null} onOpenChange={(abre) => !abre && ocupada === null && setPorCerrar(null)}>
        <DialogContent className="rounded-lg border-borde sm:max-w-[440px]">
          <DialogTitle className="text-texto">{T.cerrarDialogo.titulo(porCerrar?.title ?? '')}</DialogTitle>
          <DialogDescription className="text-texto-suave">{T.cerrarDialogo.detalle}</DialogDescription>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Boton variante="secundario" disabled={ocupada !== null} onClick={() => setPorCerrar(null)}>
              {T.cerrarDialogo.cancelar}
            </Boton>
            <Boton disabled={ocupada !== null} onClick={() => porCerrar && void cerrarTarea(porCerrar)}>
              {ocupada !== null && <Cargando />}
              {ocupada !== null ? T.cerrarDialogo.cerrando : T.cerrarDialogo.confirmar}
            </Boton>
          </div>
        </DialogContent>
      </Dialog>

      {porFechar && (
        <CambiarLaFecha
          grupoId={grupoId}
          tarea={porFechar}
          cerrada={estaCerrada(porFechar, ahora)}
          seReabre={particular ? FECHA_DE_LA_TAREA.seReabreParticular : v(FECHA_DE_LA_TAREA.seReabre)}
          cancelar={FECHA_DE_LA_TAREA.cancelar}
          alCerrar={() => setPorFechar(null)}
          legible={mensajeLegible}
          devolverElFoco={() => document.querySelector<HTMLElement>(`[data-fecha-de="${botonDeFecha.current}"]`)?.focus()}
          alGuardar={(texto) => {
            setAviso({ tareaId: porFechar.id, texto })
            setError(null)
            setAhora(() => Date.now())
            setPorFechar(null)
            alCambiar()
          }}
        />
      )}

      {/* L0: lo armado para un solo alumno va aparte y no cuenta para el grupo. */}
      {individuales.length > 0 && (
        <div className="flex flex-col gap-2 pt-2">
          <h3 className="cuerpo-s font-semibold text-texto">{ASIGNACIONES_INDIVIDUALES.titulo}</h3>
          <p className="nota text-texto-suave">{ASIGNACIONES_INDIVIDUALES.detalle}</p>
          <ul role="list" className="flex flex-col rounded-md border border-borde">
            {individuales.map((tarea) => (
              <li
                key={tarea.id}
                className="flex flex-wrap items-baseline justify-between gap-2 border-b border-borde p-3 cuerpo-s last:border-b-0"
              >
                <span className="min-w-0 break-words text-texto">
                  {tarea.title}
                  <span className="nota block text-texto-suave">
                    {ASIGNACIONES_INDIVIDUALES.para(tarea.destinatario ?? ASIGNACIONES_INDIVIDUALES.sinNombre)}
                  </span>
                </span>
                <span className="nota text-texto-suave">
                  {tarea.sinDestinatariosActivos
                    ? textoYaNoEsta(tarea)
                    : tarea.submittedCount > 0 ? ASIGNACIONES_INDIVIDUALES.entregado : ASIGNACIONES_INDIVIDUALES.pendiente}
                </span>
                {/* EQB1.2 · «Ver quién la hizo» de Mis tareas también llega a una tarea armada para un solo alumno. */}
                {individualAbierta?.id === tarea.id && enElHueco(
                  <div ref={planillaRef} role="region" tabIndex={-1} aria-label={T0.planilla.titulo(tarea.title)} aria-labelledby={idTituloPlanilla} onKeyDown={escapeOculta} className={huecoDeQuienHizo ? 'flex w-full scroll-mt-24 flex-col gap-3 rounded-md border border-borde p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-foco sm:p-4 max-sm:-mx-2 max-sm:w-auto max-sm:border-0 max-sm:p-2' : 'flex w-full flex-col gap-3 border-t border-borde pt-4'}>
                    <Boton
                      ref={botonOcultarRef}
                      variante={huecoDeQuienHizo === undefined ? 'principal' : 'secundario'}
                      className="self-start"
                      aria-expanded
                      aria-label={ETIQUETAS_ACCESIBLES.conContexto(T0.ocultarQuienes, tarea.title)}
                      onClick={() => verQuienes(null)}
                    >
                      <Users aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                      {T0.ocultarQuienes}
                    </Boton>
                    <PlanillaDeTarea
                      key={tarea.id}
                      idTitulo={idTituloPlanilla}
                      grupoId={grupoId}
                      tareaId={tarea.id}
                      titulo={tarea.title}
                      esDiagnostico={tarea.tipo === 'diagnostico'}
                      materiaId={materiaId ?? null}
                      particular={particular}
                      vocabulario={v}
                      cerrada={estaCerrada(tarea, ahora)}
                      aunEntrega={aunEntrega(tarea, ahora)}
                      abreEl={abreEl(tarea, ahora)}
                      codigo={codigoParaElLink}
                      recordatorioDelLink={recordatorioDe(tarea)}
                      tituloH2={huecoDeQuienHizo !== undefined}
                      sinDestinatarios={textoSinDestinatarios(tarea)}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {/* EQB6.2 · La región de estado del grupo: dice «Duplicando…» mientras espera (ya estaba en la página, así que se anuncia). */}
      <Anuncio texto={duplicando !== null ? DUPLICAR_TAREA.duplicando : null} data-anuncio-duplicar="" />
      <ShareQuizDialog
        open={copia !== null}
        onOpenChange={(abre) => {
          if (!abre) alCerrarLaCopia()
        }}
        quiz={copia}
        onExportMoodle={(formato) => void exportar(formato)}
      />
    </section>
  )
}
