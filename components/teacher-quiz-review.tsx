'use client'

import { ExplicacionMarkdown } from '@/components/explicacion-markdown'
import { cantidadDeHuecos, correctaEnTexto, ETIQUETA_DE_TIPO } from '@/lib/tipos-moodle'
import { clavesCambiadas, type ResumenDelRecalculo } from '@/lib/clave-cambiada'
import { calculadaValida, instanciarCalculada } from '@/lib/calculada'
import { AVISOS_DE_EXITO, ETIQUETAS_ACCESIBLES, ENSAYO, TIPOS_MOODLE_TEXTOS, CONFIRMAR, CORREGIR_TIPOS, TECLADO_MATEMATICO, TIPO_INCOHERENTE, ERRORES, VALORACIONES, REVISA_Y_APROBA, REVISAR_CUESTIONARIO, REVISION_DEL_CUESTIONARIO as RC, vocabularioDe } from '@/lib/textos'
import { usePlanDocente } from '@/components/docente/use-plan-docente'
import { limpiarRubrica, MAXIMO_CRITERIOS, MINIMO_CRITERIOS, rubricaValida } from '@/lib/ensayo'
import { Cargando } from '@/components/sistema/cargando'
import { GraficoFuncion } from '@/components/grafico-funcion'


import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { faltanteDe, type FaltanteDePregunta } from '@/lib/pregunta-completa'
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ListChecks,
  Pencil,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Boton, BOTONES_QUE_PARTEN } from '@/components/sistema/boton'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { LaTeXRenderer } from '@/components/latex-renderer'
import { useBarraDeAccion } from '@/hooks/use-barra-de-accion'
import { useToast } from '@/hooks/use-toast'
import { useAprobadasLocales } from '@/hooks/use-borrador-local'
import { cn } from '@/lib/utils'
import { stableStringify } from '@/lib/stable-json'
import { formatearNumero, respuestaCorrectaNumerica } from '@/lib/numeros'
import { NotacionDeLaMateria, TextoDecimal } from '@/components/notacion-decimal'
import { leerRespuesta, type Fraccion } from '@/lib/fraccion'
import type { Question, TeacherQuiz } from '@/lib/types'
import { leerBloqueo, type CuerpoDeBloqueo } from '@/lib/planes'
import { DialogoDeLimite } from '@/components/docente/pantalla-de-limite'
import { textoDelError } from '@/lib/mensaje-de-error'
import { problemaDeTipo } from '@/lib/validar-tipo-de-pregunta'
import { AvisoDeClave, enfocarEditor } from '@/components/docente/aviso-de-clave'
import { contarMarcadas, preguntasMarcadas } from '@/lib/corregir-tipos'
import { CorregirTiposDialog } from '@/components/docente/corregir-tipos-dialog.lazy'
import { ValorarPregunta } from '@/components/docente/valorar-pregunta'
import { GuardarEnMiBanco } from '@/components/docente/guardar-en-mi-banco'
import { pedirJson } from '@/lib/pedir-json'
import type { Motivo, Valoracion } from '@/lib/valoraciones'
import { conIdsUnicos } from '@/lib/ids-de-preguntas'
import { aprobarTodas, clavesDePreguntas, contarRevisadas, necesitaRevision, textoDelContador } from '@/lib/revisa-y-aproba'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { useCambiosSinGuardar } from '@/hooks/use-cambios-sin-guardar'
import { anunciarControlEnPantalla } from '@/lib/reserva-del-reporte'
import { BorradorDeRevision, type ControlDelBorrador } from '@/components/docente/borrador-de-revision'
import { ReportarDesdeElCuestionario } from '@/components/reportar-desde-el-cuestionario'

/** EQB21.2 · El primario al 90 % del `Button` no llega a 4,5:1 en claro: los botones llenos de acá usan el token de hover. */
const HOVER_LLENO = 'hover:bg-accion-hover'

/**
 * Revisión y edición de un cuestionario guardado, pregunta por pregunta.
 *
 * ─── Por qué existe ─────────────────────────────────────────────────────────
 *
 * Hasta ahora "Previsualizar" reusaba el motor del cuestionario: para leer la
 * pregunta 12 había que contestar once. Eso sirve para probar la experiencia
 * del alumno y no sirve para revisar. Si de 20 preguntas hay 2 que no
 * convencen, las opciones eran asignar algo que no gusta o descartar las 20.
 *
 * ─── Lo que NO hace, y es a propósito ───────────────────────────────────────
 *
 * No guarda solo. Nada de autosave: un cuestionario asignado se sirve a los
 * alumnos por JOIN en vivo, así que un guardado que el docente no pidió puede
 * cambiarle el examen a alguien que lo está rindiendo. Guardar es siempre un
 * acto explícito, y el servidor además vuelve a chequearlo.
 */

interface ImpactAssignment {
  assignmentId: number
  classroomId: number
  classroomName: string
  studentsStarted: number
  attempts: number
}

interface QuizImpact {
  assignments: ImpactAssignment[]
  totalAttempts: number
  totalStudents: number
  requiresDecision: boolean
}

interface TeacherQuizReviewProps {
  quiz: TeacherQuiz
  onClose: () => void
  /** Se llama con el cuestionario que devolvió el servidor: puede ser una copia. */
  onSaved: (quiz: TeacherQuiz, info: { copiado: boolean; reasignadas: number; original?: { id: number; title: string } }) => void
  /**
   * AB7: «Aprobar y mandar». Con cambios sin guardar, primero guarda (y
   * si el servidor pide decidir por intentos ya hechos, no manda). Sin esto,
   * el botón no aparece.
   */
  onAprobarYMandar?: (quiz: TeacherQuiz) => void
  /**
   * LS371b: quien recibe `onAprobarYMandar` avisa que el envío está en curso.
   * Apaga «Aprobar y mandar» (disabled + aria-busy) para que un segundo
   * clic no mande dos veces.
   */
  mandando?: boolean
  /**
   * LS162: el título es el h1 solo cuando la revisión es la página entera
   * (/teacher/tareas/[id]/revisar). En «Mis tareas» y en los diálogos ya hay un
   * h1 o un DialogTitle: ahí queda como texto.
   */
  tituloComoPagina?: boolean
  /** EQB17.2b · Adentro de un diálogo cuyo DialogTitle ya lo dice: el rótulo queda como texto. */
  enDialogo?: boolean
  /**
   * EQB9.7b · Al entrar, el foco va al título de la pantalla («Revisá y aprobá» o, en modo página, el h1). Es opt-in: sólo lo
   * piden Mis tareas y revisar-tarea. Dentro de un Dialog de Radix el foco es del diálogo (su FocusScope corre después de este efecto).
   */
  enfocarTitulo?: boolean
  /** EQE5 · Al entrar, esta pregunta (su índice) ya está en edición y con el foco: se llegó por «¿La clave está mal?». */
  editarPregunta?: number
}

/** EQB3.5 · ¿La editaron respecto de lo último guardado? Por id: sin id, no se marca. */
function editadaDesdeLoGuardado(question: Question, guardadoComo: string): boolean {
  if (question.id === undefined || question.id === null || question.id === '' || origenDe(question) !== 'editada') return false
  const antes = (JSON.parse(guardadoComo) as Question[]).find((q) => String(q.id) === String(question.id))
  return stableStringify(antes) !== stableStringify(question)
}

/** Etiqueta legible del tipo, para el badge de cada pregunta. */
const TIPO_LABEL: Record<Question['type'], string> = ETIQUETA_DE_TIPO

function origenDe(question: Question): 'ai' | 'ai_regenerada' | 'editada' {
  return question.origin ?? 'ai'
}

/** EQC12.2 · Qué hace «Guardar como copia», con el vocabulario de la docente. Se monta con el diálogo: el plan se lee solo ahí. */
function DetalleDeLaCopia({ conNotasQuietas }: { conNotasQuietas: boolean }) {
  const { datos, cargado } = usePlanDocente()
  // Hasta saber la modalidad no se escribe: a la docente de curso le decía «grupos» un instante.
  if (!cargado) return <Cargando />
  const modalidad = datos?.plan?.modalidad
  return <p className="cuerpo-s text-texto-suave">{modalidad === 'particular' ? RC.copiaDetalleParticular : vocabularioDe(modalidad)(RC.copiaDetalle)}{conNotasQuietas ? ` ${RC.notasQuietas}` : ''}</p>
}

/** EQE5.5 · Toda la revisión escribe los números según la materia de la tarea. */
export function TeacherQuizReview(props: TeacherQuizReviewProps) {
  return (
    <NotacionDeLaMateria materia={props.quiz.subjectName}>
      <RevisionDelCuestionario {...props} />
    </NotacionDeLaMateria>
  )
}

function RevisionDelCuestionario({ quiz, onClose, onSaved, onAprobarYMandar, mandando = false, tituloComoPagina = false, enDialogo = false, enfocarTitulo = false, editarPregunta }: TeacherQuizReviewProps) {
  const { toast } = useToast()

  /**
   * Instantánea de lo último guardado, contra la que se compara para saber si
   * quedan cambios pendientes.
   *
   * Es ESTADO y no un ref: con un ref, después de guardar se actualiza
   * `.current` pero `questions` no cambia, así que el memo no se recalcula.
   *
   * Y se compara con `stableStringify`, no con `JSON.stringify`. Ese fue el
   * segundo intento de arreglar el mismo síntoma: Postgres reordena las claves
   * del `jsonb`, así que la instantánea que volvía del PATCH nunca coincidía
   * con el estado local aunque el dato fuera idéntico, y el cartel de "cambios
   * sin guardar" no se apagaba jamás. Ver lib/stable-json.ts.
   */
  // EQB16.1 · con los mismos ids que el servidor guarda y el alumno ve (una tarea vieja puede traer dos q1).
  const [guardadoComo, setGuardadoComo] = useState<string>(() => stableStringify(conIdsUnicos(quiz.questions)))
  const [questions, setQuestions] = useState<Question[]>(() => structuredClone(conIdsUnicos(quiz.questions)))
  const [editando, setEditando] = useState<number | null>(() => (editarPregunta !== undefined && quiz.questions[editarPregunta] ? editarPregunta : null))
  // L47 · C587: cuántas veces se quiso cerrar o guardar con la pregunta abierta sin terminar (0: todavía ninguna).
  const [intento, setIntento] = useState(0)
  useEffect(() => {
    if (intento > 0 && editando !== null) enfocarFaltante(document.querySelector(`[data-editor-de="${editando}"]`))
    // Al escribir no cambia ninguna: el foco solo se mueve con cada intento (al abrir otra, `intento` vuelve a 0).
  }, [intento, editando])
  // EQD5.1: lo editado sin guardar también queda en el equipo.
  const borradorLocal = useRef<ControlDelBorrador>(null)
  const preguntasGuardadas = useMemo(() => JSON.parse(guardadoComo) as Question[], [guardadoComo])
  // CL6a: «Editar» desde el aviso de clave lleva el foco al editor (el aviso se desmonta y el foco caería en el h1).
  const focoAlEditor = useRef(editando !== null)
  useEffect(() => {
    if (editando === null || !focoAlEditor.current) return
    focoAlEditor.current = false
    enfocarEditor(document.querySelector<HTMLElement>(`[data-editor-de="${editando}"]`))
  }, [editando])
  // EQB9.7 · Al entrar (si se pide), el foco va al título de la pantalla y no al h1 «Mis tareas». Modo página: el h1; embebido: el rótulo «Revisá y aprobá».
  const refDeLaPantalla = useRef<HTMLDivElement>(null)
  // EQC8.5 · Acá el reporte se pide desde la barra fija: el flotante no se dibuja (en un diálogo queda detrás, como siempre).
  useEffect(() => (enDialogo ? undefined : anunciarControlEnPantalla()), [enDialogo])
  const refDelRotulo = useRef<HTMLHeadingElement & HTMLParagraphElement>(null)
  const refDelH1 = useRef<HTMLHeadingElement>(null)
  // Lo que se pidió al montar: los cambios de props después no mueven el foco.
  const alEntrar = useRef({ enfocarTitulo, tituloComoPagina })
  useEffect(() => {
    if (!alEntrar.current.enfocarTitulo) return
    const destino = alEntrar.current.tituloComoPagina ? refDelH1.current : refDelRotulo.current
    if (!destino || destino.closest('[role="dialog"]')) return
    // Si la docente ya está en un control de la pantalla, no se le mueve el foco.
    const actual = document.activeElement
    if (actual && actual !== document.body && refDeLaPantalla.current?.contains(actual)) return
    destino.focus({ preventScroll: true })
  }, [])
  const [guardando, setGuardando] = useState(false)
  /** AM5: mientras sea borrador no se manda; «Listo: guardar» lo pasa a listo (la parte 2 reemplaza esto). */
  const [esBorrador, setEsBorrador] = useState(Boolean(quiz.borrador))
  /** AB7: las preguntas que el docente aprobó (lib/revisa-y-aproba.ts). EQB15.1: sobreviven a una recarga. */
  const claves = useMemo(() => clavesDePreguntas(questions), [questions])
  const { aprobadas, setAprobadas, alternar, desaprobar, soltar, olvidar } = useAprobadasLocales(questions, claves)

  /** Índice que se está regenerando, para el spinner de esa fila. */
  const [regenerando, setRegenerando] = useState<number | null>(null)
  /** La pregunta que volvió de la IA, esperando que el docente la acepte. */
  const [propuesta, setPropuesta] = useState<{ index: number; question: Question } | null>(null)
  /** Diálogo de motivo antes de pedir la regeneración. */
  const [pidiendoMotivo, setPidiendoMotivo] = useState<number | null>(null)
  const [motivo, setMotivo] = useState('')
  /** Un 402 del plan (vencido o tope del gratis): la pantalla de límite. */
  const [bloqueoPlan, setBloqueoPlan] = useState<CuerpoDeBloqueo | null>(null)

  const [conflicto, setConflicto] = useState<QuizImpact | null>(null)
  /** N2: el diálogo de corregir en lote lo marcado. */
  const [corrigiendo, setCorrigiendo] = useState(false)
  const marcadas = useMemo(() => contarMarcadas(questions), [questions])
  const numerosMarcadas = useMemo(() => preguntasMarcadas(questions).map((m) => m.indice + 1), [questions])
  /** EQB11.2 · Al aplicar, el aviso y su botón se van: el foco pasa a «Guardar», que queda activo. */
  const botonGuardar = useRef<HTMLButtonElement>(null)
  const focoPendiente = useRef(false)
  /** EQE3 · Cuántas notas cambiaron con el último guardado: el aviso emergente se va, esto queda. */
  const [notasRecalculadas, setNotasRecalculadas] = useState('')
  /** Radix devuelve el foco al cerrar (tras la animación de salida): si Aplicar lo pidió, va a «Guardar» y no al botón «Corregir». */
  const alCerrarFoco = (e: Event) => {
    if (!focoPendiente.current) return
    focoPendiente.current = false
    e.preventDefault()
    botonGuardar.current?.focus()
  }

  // O8: el pulgar del docente en cada pregunta (lo guardado, por índice).
  const [valoraciones, setValoraciones] = useState<Map<number, Valoracion>>(new Map())
  useEffect(() => {
    let vigente = true
    void pedirJson<{ valoraciones: Valoracion[] }>(`/api/teacher/quizzes/${quiz.id}/valoraciones`).then((r) => {
      if (vigente && !('error' in r) && Array.isArray(r.data?.valoraciones)) {
        setValoraciones(new Map(r.data.valoraciones.map((v) => [v.indice, v])))
      }
    })
    return () => {
      vigente = false
    }
  }, [quiz.id])

  const valorar = useCallback(
    async (indice: number, valor: 1 | -1, motivo: Motivo | null) => {
      const r = await pedirJson(`/api/teacher/quizzes/${quiz.id}/valoraciones`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ indice, valor, motivo }),
      })
      if ('error' in r) {
        if (errorParaMostrar(r) !== null) toast({ variant: 'destructive', title: VALORACIONES.noSeGuardo, description: r.error })
        return false
      }
      setValoraciones((prev) => new Map(prev).set(indice, { indice, valor, motivo }))
      if (valor === -1) toast({ title: VALORACIONES.guardada })
      return true
    },
    [quiz.id, toast],
  )

  const sacarValoracion = useCallback(
    async (indice: number) => {
      const r = await pedirJson(`/api/teacher/quizzes/${quiz.id}/valoraciones?indice=${indice}`, { method: 'DELETE' })
      if ('error' in r) return false
      setValoraciones((prev) => {
        const sig = new Map(prev)
        sig.delete(indice)
        return sig
      })
      return true
    },
    [quiz.id],
  )
  const [salidaPendiente, setSalidaPendiente] = useState(false)

  const sucio = useMemo(() => stableStringify(questions) !== guardadoComo, [questions, guardadoComo])

  // EQE5.2 (J10) · «No contar» es solo para una tarea ya rendida (también la de un grupo cerrado, que no figura en `mandadas`).
  const [rendida, setRendida] = useState(false)
  const [cambiandoCuenta, setCambiandoCuenta] = useState<string | null>(null)
  useEffect(() => {
    let vigente = true
    void pedirJson<{ rendida: boolean }>(`/api/teacher/quizzes/${quiz.id}/no-contar`).then((r) => {
      if (vigente && !('error' in r)) setRendida(r.data?.rendida === true)
    })
    return () => {
      vigente = false
    }
  }, [quiz.id])

  async function cambiarSiCuenta(preguntaId: string, noContar: boolean) {
    setCambiandoCuenta(preguntaId)
    const r = await pedirJson<{ questions: Question[]; recalculo: ResumenDelRecalculo }>(`/api/teacher/quizzes/${quiz.id}/no-contar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preguntaId, noContar }),
    })
    setCambiandoCuenta(null)
    if ('error' in r) {
      if (errorParaMostrar(r) !== null) toast({ variant: 'destructive', title: RC.noSePudoGuardar, description: r.error })
      return
    }
    setQuestions(r.data.questions)
    setGuardadoComo(stableStringify(r.data.questions))
    borradorLocal.current?.limpiar()
    onSaved({ ...quiz, questions: r.data.questions }, { copiado: false, reasignadas: 0 })
    const aviso = `${noContar ? RC.noContar.ahoraNoCuenta : RC.noContar.ahoraCuenta} ${AVISOS_DE_EXITO.tareaGuardadaComoCopia.notas(r.data.recalculo)}`
    setNotasRecalculadas(aviso)
    toast({ duration: 15_000, title: aviso })
  }

  const editadas = useMemo(
    () => questions.filter((q) => origenDe(q) !== 'ai').length,
    [questions],
  )
  const revisadas = contarRevisadas(questions, aprobadas)
  /** EQB3.5 · Una tarea ya mandada a algún grupo no ofrece «mandar»: solo guardar los cambios. */
  const yaMandada = (quiz.mandadas?.length ?? 0) > 0
  const [confirmandoSinRevisar, setConfirmandoSinRevisar] = useState(false)

  async function aprobarTodasYMandar() {
    if (!onAprobarYMandar) return
    setConfirmandoSinRevisar(false)
    setAprobadas(aprobarTodas(questions))
    // Con cambios sin guardar, primero se guardan: lo que se manda es lo que se ve.
    // AC2: y si la tarea estaba sin aprobar, queda aprobada.
    const listo = sucio || necesitaRevision(quiz) ? await guardar('in_place', 'saved') : { ...quiz, questions }
    if (listo) {
      olvidar(listo.questions)
      onAprobarYMandar(listo)
    }
  }

  // ─── Guardas de salida ─────────────────────────────────────────────────────
  //
  // Con 20 preguntas editables es fácil perder trabajo. Dos guardas distintas
  // porque son dos salidas distintas: cerrar la pestaña la atrapa el navegador,
  // y volver atrás dentro de la app la atrapamos nosotros.
  // LS446: el aviso al cerrar la pestaña vive en el hook compartido (que además frena los links de la app).
  useCambiosSinGuardar(sucio)

  const intentarSalir = useCallback(() => {
    if (sucio) {
      setSalidaPendiente(true)
      return
    }
    onClose()
  }, [sucio, onClose])

  // ─── Edición ───────────────────────────────────────────────────────────────

  const actualizar = useCallback((index: number, cambios: Partial<Question>) => {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === index
          ? // `origin: 'editada'` en cuanto se toca un campo. Una pregunta
            // regenerada que después se edita a mano queda como editada: lo
            // último que le pasó al texto es lo que describe de dónde salió.
            ({ ...q, ...cambios, origin: 'editada' } as Question)
          : q,
      ),
    )
  }, [])

  const eliminar = useCallback((index: number) => {
    // Las claves de las repetidas dependen del lugar: lo aprobado se pasa a las nuevas.
    const restantes = questions.filter((_, i) => i !== index)
    const anteriores = claves.filter((_, i) => i !== index)
    const nuevas = clavesDePreguntas(restantes)
    setAprobadas((antes) => new Set(nuevas.filter((_, i) => antes.has(anteriores[i]))))
    soltar(questions[index], restantes)
    setQuestions(restantes)
    setEditando(null)
  }, [questions, claves, setAprobadas, soltar])
  // AG5: quitar una pregunta se confirma antes (dice qué va a pasar).
  const [porQuitar, setPorQuitar] = useState<number | null>(null)

  /** EQB17.2 · Lo editado cuenta como revisado al dejar el editor («Listo» o «Editar» otra). Si se sale sin guardar, se pierde con el cambio. */
  const editar = (siguiente: number | null) => {
    // L47 · C587: la que se editó no se deja sin enunciado o sin la correcta.
    if (editando !== null && editadaDesdeLoGuardado(questions[editando], guardadoComo) && faltanteDe(questions[editando])) {
      setIntento((n) => n + 1)
      return
    }
    setIntento(0)
    if (editando !== null && editadaDesdeLoGuardado(questions[editando], guardadoComo)) {
      setAprobadas((actuales) => new Set([...actuales, claves[editando]]))
    }
    setEditando(siguiente)
  }

  // ─── Regeneración ──────────────────────────────────────────────────────────

  const pedirRegeneracion = useCallback(
    async (index: number, nota: string, convertirA?: 'multiple_choice') => {
      setPidiendoMotivo(null)
      setRegenerando(index)
      try {
        const res = await fetch(`/api/teacher/quizzes/${quiz.id}/regenerate-question`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          // M2: `convertirA` arma la MISMA consigna como opción múltiple.
          body: JSON.stringify({ questionIndex: index, rejectionNote: nota.trim() || undefined, convertirA }),
        })
        const data = await res.json().catch(() => ({}))

        const frenado = res.status === 402 ? leerBloqueo(data) : null
        if (frenado) {
          setBloqueoPlan(frenado)
          return
        }

        if (!res.ok || !data?.question) {
          toast({
            variant: 'destructive',
            title: REVISAR_CUESTIONARIO.noSePudoRehacer,
            description: data?.error || ERRORES.generico,
          })
          return
        }

        // No se aplica sola: se muestra al lado de la vieja para que el docente
        // compare y decida. La ruta devuelve sin guardar justamente para esto.
        setPropuesta({ index, question: data.question as Question })
      } catch (err) {
        toast({
          variant: 'destructive',
          title: REVISAR_CUESTIONARIO.noSePudoRehacer,
          description: textoDelError(err, ERRORES.generico),
        })
      } finally {
        setRegenerando(null)
      }
    },
    [quiz.id, toast],
  )

  const aceptarPropuesta = useCallback(() => {
    if (!propuesta) return
    const anterior = questions[propuesta.index]
    desaprobar(claves[propuesta.index])
    soltar(anterior, questions.filter((_, i) => i !== propuesta.index))
    // Conserva el id: la generación vuelve a numerar desde «q1» y quedaría repetido.
    const nueva = { ...propuesta.question, id: anterior.id }
    setQuestions((prev) => prev.map((q, i) => (i === propuesta.index ? nueva : q)))
    setPropuesta(null)
    setMotivo('')
  }, [propuesta, questions, claves, desaprobar, soltar])

  // ─── Guardado ──────────────────────────────────────────────────────────────

  const guardar = useCallback(
    async (strategy: 'in_place' | 'copy', status?: 'saved', listo?: boolean): Promise<TeacherQuiz | null> => {
      // L47 · C587: lo tocado (o todo, al pasar un borrador a listo) tiene que estar completo.
      const incompleta = questions.findIndex((q) => (listo || editadaDesdeLoGuardado(q, guardadoComo)) && faltanteDe(q))
      if (incompleta >= 0) {
        setEditando(incompleta)
        setIntento((n) => n + 1)
        return null
      }
      setGuardando(true)
      try {
        const res = await fetch(`/api/teacher/quizzes/${quiz.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          // AC2: aprobar todas deja la tarea aprobada (`saved`): ya se puede mandar.
          body: JSON.stringify({ questions, strategy, ...(status ? { status } : {}), ...(listo ? { borrador: false } : {}) }),
        })
        const data = await res.json().catch(() => ({}))

        // 409 con `requiresDecision`: ya hay alumnos que rindieron. No es un
        // error — es la pregunta que el servidor devuelve en vez de pisar algo.
        if (res.status === 409 && data?.requiresDecision) {
          setConflicto(data.impact as QuizImpact)
          return null
        }

        if (!res.ok || !data?.quiz) {
          toast({
            variant: 'destructive',
            title: RC.noSePudoGuardar,
            description: data?.error || ERRORES.generico,
          })
          return null
        }

        const guardado = data.quiz as Record<string, unknown>
        const cambiaronClaves = clavesCambiadas(JSON.parse(guardadoComo) as Question[], questions).recorregibles.size > 0
        const delServidor = (guardado.questions as Question[]) ?? questions
        const normalizado: TeacherQuiz = {
          ...quiz,
          status: (guardado.status as TeacherQuiz['status']) ?? quiz.status,
          id: Number(guardado.id),
          questionCount: Number(guardado.question_count),
          questions: delServidor,
          // AM5: «Listo: guardar» pasó el borrador a listo.
          ...(listo ? { borrador: false } : {}),
        }
        if (listo) setEsBorrador(false)

        // Se adopta lo que devolvió el servidor como estado local Y como
        // instantánea, del mismo valor. Antes sólo se movía la instantánea, y
        // como Postgres reordena las claves del `jsonb`, el baseline quedaba
        // con un orden y el estado local con otro: `sucio` no volvía a false
        // nunca, el cartel de "cambios sin guardar" no se apagaba y salir pedía
        // confirmación sobre un cuestionario ya guardado.
        //
        // La comparación además usa `stableStringify`, así que el orden de
        // claves deja de importar aunque en el futuro los dos valores no salgan
        // de la misma fuente.
        // EQB3.5 · Guardar una edición la da por revisada: la leíste para cambiarla.
        const cambiadas = questions.flatMap((q, i) => (editadaDesdeLoGuardado(q, guardadoComo) ? [claves[i]] : []))
        if (cambiadas.length > 0) setAprobadas((actuales) => new Set([...actuales, ...cambiadas]))
        setQuestions(delServidor)
        setGuardadoComo(stableStringify(delServidor))
        borradorLocal.current?.limpiar()
        setConflicto(null)
        onSaved(normalizado, {
          copiado: Boolean(data.copiado),
          reasignadas: Number(data.reasignadas ?? 0),
          // EQC12.2: cómo quedó llamado el original, para la lista.
          ...(data.original ? { original: data.original as { id: number; title: string } } : {}),
        })

        const notas = data.copiado && cambiaronClaves && data.recalculo ? AVISOS_DE_EXITO.tareaGuardadaComoCopia.notas(data.recalculo as ResumenDelRecalculo) : ''
        setNotasRecalculadas(notas)
        toast({
          ...(notas ? { duration: 15_000 } : {}),
          title: data.copiado ? AVISOS_DE_EXITO.tareaGuardadaComoCopia.titulo : AVISOS_DE_EXITO.tareaGuardada.titulo,
          description: data.copiado
            ? `${AVISOS_DE_EXITO.tareaGuardadaComoCopia.detalle(Number(data.reasignadas ?? 0))}${notas ? ` ${notas}` : ''}`
            : AVISOS_DE_EXITO.tareaGuardada.detalle(normalizado.questions.length),
        })
        return normalizado
      } catch (err) {
        toast({
          variant: 'destructive',
          title: RC.noSePudoGuardar,
          description: textoDelError(err, ERRORES.generico),
        })
        return null
      } finally {
        setGuardando(false)
      }
    },
    [quiz, questions, claves, guardadoComo, onSaved, toast, setAprobadas],
  )

  // ─── Render ────────────────────────────────────────────────────────────────

  const cambiadas = conflicto ? clavesCambiadas(JSON.parse(guardadoComo) as Question[], questions) : null
  const Rotulo = tituloComoPagina || enDialogo ? 'p' : 'h2'
  const refDeLaBarraFija = useBarraDeAccion('--alto-barra-fija')
  /** EQB19.3 · La que acompaña al contador en la barra fija. */
  const accionFija = esBorrador ? 'listo' : onAprobarYMandar && !yaMandada ? 'mandar' : 'guardar'
  const botonDeGuardar = (
    <Button ref={botonGuardar} size="sm" className={cn('min-h-11', !((onAprobarYMandar && !yaMandada) || esBorrador) && HOVER_LLENO)} variant={(onAprobarYMandar && !yaMandada) || esBorrador ? 'outline' : 'default'} disabled={!sucio || guardando} onClick={() => guardar('in_place')}>
      {guardando ? <Cargando className="mr-1 h-4 w-4" /> : <Save className="mr-1 h-4 w-4" />}
      {yaMandada ? REVISA_Y_APROBA.guardarCambios : RC.guardar}
    </Button>
  )

  return (
    <div ref={refDeLaPantalla} className="space-y-4">
      {/* EQB19.3 · La cabecera se va con la página: a 390 la barra fija medía unos 230 px. */}
      <div data-cabecera-de-revision className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" className="min-h-11" onClick={intentarSalir}>
          <ArrowLeft className="mr-1 h-4 w-4" />
          {RC.volver}
        </Button>
        {/* LS230 · A 390 px «Volver» va solo en su fila (este separador fuerza el salto); desde sm todo sigue en una fila. */}
        <span aria-hidden="true" data-salto-de-cabecera className="basis-full sm:hidden" />

        {/* LS230 · Debajo de sm este bloque «desaparece» (contents): el rótulo y el título ocupan su línea. Desde sm es un bloque. */}
        <div data-titulo-de-cabecera className="contents sm:block sm:min-w-0 sm:flex-1">
          {/* AB7: el paso se llama «Revisá y aprobá»: nada le llega al alumno sin tu OK. */}
          {/* EQB17.2 · En Mis tareas es un h2; como página (va antes del h1) y en un diálogo (ya está el DialogTitle) queda como texto. */}
          <Rotulo ref={refDelRotulo} tabIndex={-1} data-titulo-de-la-pantalla className="etiqueta basis-full uppercase text-texto-suave outline-none sm:basis-auto">{yaMandada ? REVISA_Y_APROBA.tituloMandada : REVISA_Y_APROBA.titulo}</Rotulo>
          {/* AU6c · A 390 px el título pasa a dos líneas (con «…» sólo si es muy largo): «Diagnóstico…» cortado no decía qué se revisa. */}
          {tituloComoPagina ? (
            <h1 ref={refDelH1} tabIndex={-1} className="line-clamp-2 mt-1 basis-full break-words cuerpo-s font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco sm:basis-auto">{quiz.title}</h1>
          ) : (
            <p className="line-clamp-2 basis-full break-words cuerpo-s font-semibold sm:basis-auto">{quiz.title}</p>
          )}
        </div>

        {/* EQB19.3b · Sin cambios, el estado y «Guardar» quedan acá; con cambios pasan a la barra fija. */}
        {!sucio && (
          <Badge variant="outline" className="text-texto-suave">
            <Check className="mr-1 h-3 w-3" />
            {RC.todoGuardado}
          </Badge>
        )}

        {!sucio && accionFija !== 'guardar' && botonDeGuardar}
      </div>
      {notasRecalculadas && (
        <p className="cuerpo-s rounded-md border border-borde bg-superficie-suave p-3 text-texto" data-notas-recalculadas="">
          {notasRecalculadas}
        </p>
      )}

      {/* EQB19.3 · Lo único fijo: el contador y la acción principal (decisión 22: en todos los tamaños). Con cambios sin guardar,
          además el aviso y «Guardar». Hijo directo de la columna larga, para que siga a la vista. */}
      <div ref={refDeLaBarraFija} data-barra-fija className={cn('sticky z-20 -mx-2 flex flex-wrap items-center gap-2 border-b border-borde bg-superficie-base px-2 py-2', enDialogo ? '-top-6 pr-10' : 'top-[var(--alto-barra,0px)]')}>
        {/* EQC8.5: el flotante tapaba «Aprobar y mandar» a 390; acá se reporta desde la barra, que sigue a la vista. */}
        {!enDialogo && <ReportarDesdeElCuestionario className="-ml-2" />}
        <p className="nota min-w-[10rem] flex-1 text-texto-suave">
          {/* C496 · Una tarea ya mandada se edita: no hay nada que contar como revisado. */}
          {!yaMandada && <span data-contador-revisadas>{textoDelContador(revisadas, questions.length)}</span>}
          {editadas > 0 && `${yaMandada ? '' : ' · '}${REVISA_Y_APROBA.editadas(editadas)}`}
        </p>

        {sucio && (
          <Badge variant="outline" className="border-flojo/50 text-flojo">
            <AlertTriangle className="mr-1 h-3 w-3" />
            {RC.cambiosSinGuardar}
          </Badge>
        )}

        {/* EQB20.3 · A 390 y con cambios, el contador y el aviso van arriba y los dos botones abajo, mitad y mitad; si no entran (320), uno por renglón. Desde sm, en la misma fila. */}
        <div data-acciones-de-la-barra className={sucio && accionFija !== 'guardar' ? 'flex w-full flex-wrap gap-2 max-sm:[&>*]:flex-1 sm:contents' : 'contents'}>
          {(sucio || accionFija === 'guardar') && botonDeGuardar}

          {accionFija === 'listo' && (
            <Button size="sm" className={cn('min-h-11', HOVER_LLENO)} disabled={guardando || questions.length === 0} onClick={() => void guardar('in_place', undefined, true)}>
              <Check className="mr-1 h-4 w-4" />
              {REVISAR_CUESTIONARIO.guardar}
            </Button>
          )}

          {accionFija === 'mandar' && (
            <Button
              size="sm"
              className={cn('min-h-11', HOVER_LLENO)}
              disabled={guardando || mandando || questions.length === 0}
              aria-busy={mandando}
              // AG · Sin haber revisado todas (ninguna o solo algunas), antes de aprobar se pide confirmación.
              onClick={() => (revisadas < questions.length ? setConfirmandoSinRevisar(true) : void aprobarTodasYMandar())}
            >
              <Check className="mr-1 h-4 w-4" />
              {REVISA_Y_APROBA.aprobarYMandar}
            </Button>
          )}
        </div>
      </div>

      {confirmandoSinRevisar && onAprobarYMandar && (
        <div role="alert" data-confirmar-sin-revisar className="flex flex-wrap items-center gap-2 rounded-md border border-flojo/50 p-3">
          <AlertTriangle className="h-4 w-4 text-flojo" aria-hidden="true" />
          <p className="flex-1 cuerpo-s">{revisadas === 0 ? REVISA_Y_APROBA.sinRevisar.pregunta(questions.length) : REVISA_Y_APROBA.sinRevisar.parcial(revisadas, questions.length)}</p>
          <Button size="sm" variant="outline" autoFocus onClick={() => setConfirmandoSinRevisar(false)}>
            {REVISA_Y_APROBA.sinRevisar.volver}
          </Button>
          <Button size="sm" className={HOVER_LLENO} disabled={guardando || mandando} aria-busy={mandando} onClick={() => void aprobarTodasYMandar()}>
            {revisadas === 0 ? REVISA_Y_APROBA.sinRevisar.aprobar(questions.length) : REVISA_Y_APROBA.sinRevisar.aprobarIgual}
          </Button>
        </div>
      )}

      {/* N2: lo marcado, de una vez y con antes → después. Lo aplicado queda
          en pantalla sin guardar: Guardar sigue siendo el único camino de
          escritura (y respeta los intentos ya hechos). */}
      {marcadas > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-flojo/50 p-3">
          <AlertTriangle className="h-4 w-4 text-flojo" aria-hidden="true" />
          <p className="flex-1 cuerpo-s">{CORREGIR_TIPOS.resumen(marcadas, numerosMarcadas)}</p>
          <Button size="sm" variant="outline" onClick={() => setCorrigiendo(true)}>
            {CORREGIR_TIPOS.boton(marcadas)}
          </Button>
        </div>
      )}
      {corrigiendo && (
        <CorregirTiposDialog
          quizId={quiz.id}
          preguntas={questions}
          abierto={corrigiendo}
          guarda={false}
          onOpenChange={setCorrigiendo}
          alCerrarFoco={alCerrarFoco}
          alBloquear={setBloqueoPlan}
          alAplicar={(nuevas, cambios) => {
            setQuestions(nuevas)
            focoPendiente.current = true
            toast({ title: CORREGIR_TIPOS.aplicado(cambios), description: CORREGIR_TIPOS.aplicadoSinGuardar })
          }}
        />
      )}

      {questions.length === 0 && (
        <p className="py-12 text-center cuerpo-s text-texto-suave">
          {RC.borrasteTodas}
        </p>
      )}

      <BorradorDeRevision ref={borradorLocal} clave={`revision-${quiz.id}`} guardadas={preguntasGuardadas} preguntas={questions} alAplicar={setQuestions} />

      <ol role="list" className="space-y-3">
        {questions.map((q, index) => {
          const origen = origenDe(q)
          const enEdicion = editando === index
          // M2: la consigna no encaja con su tipo (lib/validar-tipo-de-pregunta.ts).
          const problema = problemaDeTipo(q)
          const clave = claves[index]
          const aprobada = aprobadas.has(clave)

          return (
            <li key={`${q.id}-${index}`}>
              <Card className={cn('space-y-3 p-4', enEdicion && 'border-accion', aprobada && !enEdicion && 'border-logrado')}>
                <div className="flex flex-wrap items-start gap-2">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-superficie-base nota font-bold">
                    {index + 1}
                  </span>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="secondary" className="text-[0.625rem]">
                        {TIPO_LABEL[q.type]}
                      </Badge>
                      <span className="nota text-texto-suave">{q.topicName}</span>
                      {origen === 'editada' && (
                        <Badge variant="outline" className="text-[0.625rem]">
                          <Pencil className="mr-1 h-2.5 w-2.5" />
                          {RC.editada}
                        </Badge>
                      )}
                      {origen === 'ai_regenerada' && (
                        <Badge variant="outline" className="text-[0.625rem]">
                          <Sparkles className="mr-1 h-2.5 w-2.5" />
                          {RC.regenerada}
                        </Badge>
                      )}
                    </div>
                  </div>

                  {/* Con texto visible, no sólo el ícono. Un lápiz y un tacho
                      se adivinan; el de "regenerar" no — son flechas en
                      círculo, que en otras apps significa deshacer, recargar o
                      sincronizar. Son tres acciones y hay lugar, así que el
                      texto no cuesta nada. En pantallas chicas queda sólo el
                      ícono, y ahí el aria-label y el title siguen puestos. */}
                  {/* AU6c · En el celular los botones van en su propia fila, con rótulo: ícono solo no decía qué hacía cada uno. */}
                  <div className="grid w-full grid-cols-2 gap-1 sm:flex sm:w-auto sm:shrink-0">
                    {/* AB7: aprobar en un clic. */}
                    <Button
                      size="sm"
                      className={cn('min-h-11 h-auto whitespace-normal', aprobada && HOVER_LLENO)}
                      variant={aprobada ? 'default' : 'outline'}
                      aria-pressed={aprobada}
                      onClick={() => alternar(q, clave)}
                      title={aprobada ? REVISA_Y_APROBA.desaprobar : REVISA_Y_APROBA.aprobarTitulo}
                      aria-label={REVISA_Y_APROBA.aprobarEtiqueta(index + 1, aprobada)}
                    >
                      <Check className="h-4 w-4" />
                      <span className="ml-1">{aprobada ? REVISA_Y_APROBA.aprobada : REVISA_Y_APROBA.aprobar}</span>
                    </Button>
                    <Button
                      size="sm"
                      className={cn('min-h-11 h-auto whitespace-normal', enEdicion && HOVER_LLENO)}
                      variant={enEdicion ? 'default' : 'outline'}
                      onClick={() => editar(enEdicion ? null : index)}
                      title={enEdicion ? RC.terminarDeEditar : RC.editarElTexto}
                      aria-label={enEdicion ? REVISA_Y_APROBA.terminarEdicionEtiqueta(index + 1) : REVISA_Y_APROBA.editarEtiqueta(index + 1)}
                    >
                      {enEdicion ? <Check className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
                      <span className="ml-1">{enEdicion ? RC.listo : RC.editar}</span>
                    </Button>
                    <Button
                      size="sm"
                      className="min-h-11 h-auto whitespace-normal"
                      variant="outline"
                      disabled={regenerando !== null}
                      onClick={() => {
                        setMotivo('')
                        setPidiendoMotivo(index)
                      }}
                      title={RC.pedirOtraPregunta}
                      aria-label={REVISA_Y_APROBA.regenerarEtiqueta(index + 1)}
                    >
                      {regenerando === index ? (
                        <Cargando className="h-4 w-4" />
                      ) : (
                        <RefreshCw className="h-4 w-4" />
                      )}
                      <span className="ml-1">{RC.regenerar}</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="min-h-11 h-auto whitespace-normal text-flojo hover:text-flojo"
                      onClick={() => setPorQuitar(index)}
                      title={RC.quitarEstaPregunta}
                      aria-label={REVISA_Y_APROBA.quitarEtiqueta(index + 1)}
                    >
                      <Trash2 className="h-4 w-4" />
                      <span className="ml-1">{RC.quitar}</span>
                    </Button>
                  </div>
                </div>

                {problema && !enEdicion && (
                  <div
                    role="note"
                    className="flex flex-col gap-2 rounded-md border border-flojo/40 bg-flojo-fondo p-3 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 cuerpo-s font-semibold text-texto">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-flojo" aria-hidden="true" />
                        {TIPO_INCOHERENTE.aviso}
                      </p>
                      <p className="nota text-texto">{TIPO_INCOHERENTE.detalle[problema]}</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-1">
                      {q.type !== 'multiple_choice' && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={regenerando !== null}
                          onClick={() => pedirRegeneracion(index, '', 'multiple_choice')}
                        >
                          {regenerando === index ? <Cargando className="mr-1 h-4 w-4" /> : <ListChecks className="mr-1 h-4 w-4" />}
                          {regenerando === index ? TIPO_INCOHERENTE.convirtiendo : TIPO_INCOHERENTE.pasarAOpcionMultiple}
                        </Button>
                      )}
                      <Button size="sm" variant="outline" aria-label={ETIQUETAS_ACCESIBLES.conContexto(TIPO_INCOHERENTE.editar, ETIQUETAS_ACCESIBLES.deLaPregunta(index + 1))} onClick={() => editar(index)}>
                        <Pencil className="mr-1 h-4 w-4" />
                        {TIPO_INCOHERENTE.editar}
                      </Button>
                    </div>
                  </div>
                )}

                {/* CL6a: mientras se edita el aviso sigue a la vista (sin «Editar») y se recalcula con lo que se escribe. */}
                <AvisoDeClave
                  pregunta={q}
                  numero={index + 1}
                  onEditar={enEdicion ? undefined : () => {
                    focoAlEditor.current = true
                    editar(index)
                  }}
                />

                {q.noCuenta && (
                  <Badge variant="outline" className="border-borde text-texto" data-no-cuenta="">
                    {RC.noContar.marca}
                  </Badge>
                )}

                {enEdicion ? (
                  <div data-editor-de={index} tabIndex={-1} className="outline-none">
                    <EditorDePregunta question={q} onChange={(cambios) => actualizar(index, cambios)} faltante={intento > 0 ? faltanteDe(q) : null} />
                  </div>
                ) : (
                  <VistaDePregunta question={q} />
                )}

                {(rendida || q.noCuenta) && (
                  <div className="flex flex-col items-start gap-1" data-no-contar="">
                    <Button
                      size="sm"
                      variant="outline"
                      className="min-h-11 h-auto whitespace-normal"
                      disabled={sucio || guardando}
                      aria-disabled={cambiandoCuenta !== null || undefined}
                      aria-label={RC.noContar.conNumero(q.noCuenta ? RC.noContar.volver : RC.noContar.boton, index + 1)}
                      onClick={() => cambiandoCuenta === null && void cambiarSiCuenta(String(q.id), !q.noCuenta)}
                    >
                      {cambiandoCuenta === String(q.id) && <Cargando className="mr-1 h-4 w-4" />}
                      {q.noCuenta ? RC.noContar.volver : RC.noContar.boton}
                    </Button>
                    <p className="nota text-texto-suave">{sucio ? RC.noContar.guardaPrimero : RC.noContar.ayuda}</p>
                  </div>
                )}

                <ValorarPregunta
                  numero={index + 1}
                  valoracion={valoraciones.get(index) ?? null}
                  deshabilitado={sucio}
                  titleDeshabilitado={VALORACIONES.guardaPrimero}
                  alValorar={(valor, motivo) => valorar(index, valor, motivo)}
                  alSacar={() => sacarValoracion(index)}
                />

                {/* AP3: una copia en el banco; sólo con lo guardado (con cambios sin guardar, primero guardá). */}
                {!sucio && !enEdicion && <GuardarEnMiBanco pregunta={q} numero={index + 1} quizId={quiz.id} materiaId={quiz.teacherProgramId} />}
              </Card>
            </li>
          )
        })}
      </ol>

      <DialogoDeLimite bloqueo={bloqueoPlan} onCerrar={() => setBloqueoPlan(null)} />

      {/* ─── Motivo del rechazo (opcional) ─────────────────────────────────── */}
      <Dialog open={pidiendoMotivo !== null} onOpenChange={(open) => !open && setPidiendoMotivo(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{RC.regenerarEstaPregunta}</DialogTitle>
            <DialogDescription>
              {RC.regenerarDetalle}
            </DialogDescription>
          </DialogHeader>

          <Textarea autoComplete="off"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder={RC.motivoEjemplo}
            aria-label={ETIQUETAS_ACCESIBLES.motivoDeRegeneracion}
            rows={3}
          />

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPidiendoMotivo(null)}>
              {RC.cancelar}
            </Button>
            <Button
              className={HOVER_LLENO}
              onClick={() => pidiendoMotivo !== null && pedirRegeneracion(pidiendoMotivo, motivo)}
            >
              <RefreshCw className="mr-1 h-4 w-4" />
              {RC.regenerar}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── Propuesta: la nueva al lado de la vieja ───────────────────────── */}
      <Dialog open={propuesta !== null} onOpenChange={(open) => !open && setPropuesta(null)}>
        {/* Ancho de verdad en desktop: dos columnas con LaTeX necesitan
            lugar, y a max-w-3xl el texto se apilaba como en mobile. El
            max-height del base sigue actuando —no se toca acá— así que el
            diálogo scrollea igual cuando la pregunta es larga. */}
        <DialogContent className="w-[95vw] max-w-3xl lg:max-w-5xl xl:max-w-6xl">
          <DialogHeader>
            <DialogTitle>{RC.preguntaNueva}</DialogTitle>
            <DialogDescription>
              {RC.todaviaNoSeAplico}
            </DialogDescription>
          </DialogHeader>

          {propuesta && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <p className="etiqueta uppercase text-texto-suave">{RC.actual}</p>
                <Card className="p-3 opacity-70">
                  <VistaDePregunta question={questions[propuesta.index]} />
                </Card>
              </div>
              <div className="space-y-2">
                <p className="etiqueta uppercase text-accion">{RC.propuesta}</p>
                <Card className="border-accion p-3">
                  <VistaDePregunta question={propuesta.question} />
                </Card>
              </div>
            </div>
          )}
          {propuesta && questions[propuesta.index]?.noCuenta && <p className="cuerpo-s text-texto">{RC.noContar.laNuevaTampoco}</p>}

          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => setPropuesta(null)}>
              <Undo2 className="mr-1 h-4 w-4" />
              {RC.descartar}
            </Button>
            <Button
              variant="outline"
              disabled={regenerando !== null}
              onClick={() => {
                const index = propuesta?.index
                setPropuesta(null)
                if (index !== undefined) pedirRegeneracion(index, motivo)
              }}
            >
              <RefreshCw className="mr-1 h-4 w-4" />
              {RC.pedirOtra}
            </Button>
            <Button className={HOVER_LLENO} onClick={aceptarPropuesta}>
              <Check className="mr-1 h-4 w-4" />
              {RC.usarLaNueva}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── Conflicto: ya hay alumnos que rindieron ───────────────────────── */}
      <Dialog open={conflicto !== null} onOpenChange={(open) => !open && setConflicto(null)}>
        <DialogContent
          className="max-w-lg"
          onCloseAutoFocus={(e) => {
            // EQE3 · Al pedir el guardado «Guardar» queda apagado y pierde el foco: al cancelar se le devuelve.
            if (!botonGuardar.current || botonGuardar.current.disabled) return
            e.preventDefault()
            botonGuardar.current.focus()
          }}
        >
          <DialogHeader className="min-w-0 [overflow-wrap:anywhere]">
            <DialogTitle>{RC.yaFueRendido}</DialogTitle>
            <DialogDescription>
              {conflicto && (
                <>
                  <strong>
                    {RC.alumnos(conflicto.totalStudents)}
                  </strong>{' '}
                  {RC.yaLoRindieron(conflicto.totalStudents)} {RC.intentos(conflicto.totalAttempts)} {RC.enTotal}
                </>
              )}
              {/* EQE2.3 (G4) · Corregir una clave rehace las notas ya puestas. EQE3: en la descripción, para que un lector lo diga al abrir. */}
              {cambiadas && cambiadas.recorregibles.size > 0 && <span className="mt-2 block font-semibold text-texto">{RC.seRecalculan}</span>}
              {cambiadas && cambiadas.distintas > 0 && <span className="mt-2 block font-semibold text-texto">{RC.noSeRecalculan(cambiadas.distintas)}</span>}
            </DialogDescription>
          </DialogHeader>

          {conflicto && conflicto.assignments.length > 0 && (
            <ul role="list" className="space-y-1 rounded-lg bg-superficie-base/40 p-3 cuerpo-s">
              {conflicto.assignments.map((a) => (
                <li key={a.assignmentId} className="flex justify-between gap-2">
                  <span title={a.classroomName} className="min-w-0 break-words">{a.classroomName}</span>
                  <span className="shrink-0 text-texto-suave">
                    {RC.alumnos(a.studentsStarted)} · {RC.intentos(a.attempts)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <DetalleDeLaCopia conNotasQuietas={cambiadas === null || cambiadas.recorregibles.size + cambiadas.distintas === 0} />

          <div className={cn('flex min-w-0 flex-wrap justify-end gap-2 [&_button]:h-auto', BOTONES_QUE_PARTEN)}>
            <Button variant="outline" onClick={() => setConflicto(null)}>
              {RC.cancelar}
            </Button>
            <Button className={HOVER_LLENO} disabled={guardando} onClick={() => guardar('copy')}>
              {guardando ? <Cargando className="mr-1 h-4 w-4" /> : <Save className="mr-1 h-4 w-4" />}
              {RC.guardarComoCopia}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ─── Salir con cambios sin guardar ─────────────────────────────────── */}
      <Dialog open={salidaPendiente} onOpenChange={setSalidaPendiente}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{RC.tenesCambios}</DialogTitle>
            <DialogDescription>
              {RC.siSalisAhora}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" autoFocus onClick={() => setSalidaPendiente(false)}>
              {RC.seguirEditando}
            </Button>
            <Boton
              variante="destructivo"
              onClick={() => {
                setSalidaPendiente(false)
                borradorLocal.current?.descartar()
                onClose()
              }}
            >
              <X className="mr-1 h-4 w-4" />
              {RC.salirSinGuardar}
            </Boton>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={porQuitar !== null} onOpenChange={(abre) => !abre && setPorQuitar(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{CONFIRMAR.quitarPregunta.titulo((porQuitar ?? 0) + 1)}</DialogTitle>
            <DialogDescription>{CONFIRMAR.quitarPregunta.detalle}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" autoFocus onClick={() => setPorQuitar(null)}>
              {CONFIRMAR.quitarPregunta.no}
            </Button>
            <Boton
              variante="destructivo"
              onClick={() => {
                if (porQuitar !== null) eliminar(porQuitar)
                setPorQuitar(null)
              }}
            >
              {CONFIRMAR.quitarPregunta.si}
            </Boton>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ─── Vista de una pregunta ───────────────────────────────────────────────────

export function VistaDePregunta({ question }: { question: Question }) {
  return (
    <div className="space-y-2 cuerpo-s">
      <LaTeXRenderer content={question.question} className="font-medium" />
      {question.grafico && <GraficoFuncion grafico={question.grafico} alto={180} />}

      {question.type === 'multiple_choice' && (
        <ul role="list" className="space-y-1">
          {question.options.map((opcion, i) => (
            <li
              key={i}
              className={cn(
                'flex items-start gap-2 rounded-md px-2 py-1',
                i === question.correctAnswer && 'bg-logrado/10 font-semibold',
              )}
            >
              <span className="shrink-0 nota text-texto">
                {String.fromCharCode(65 + i)}.
              </span>
              <LaTeXRenderer content={opcion} />
              {i === question.correctAnswer && <span className="sr-only">{ETIQUETAS_ACCESIBLES.correccion.correcta}</span>}
              {i === question.correctAnswer && <Check className="ml-auto h-4 w-4 shrink-0 text-logrado" />}
            </li>
          ))}
        </ul>
      )}

      {question.type === 'multiple_response' && (
        <ul role="list" className="space-y-1">
          {question.options.map((opcion, i) => (
            <li
              key={i}
              className={cn('flex items-start gap-2 rounded-md px-2 py-1', question.correctAnswers.includes(i) && 'bg-logrado/10 font-semibold')}
            >
              <span className="shrink-0 nota text-texto">{String.fromCharCode(65 + i)}.</span>
              <LaTeXRenderer content={opcion} />
              {question.correctAnswers.includes(i) && <span className="sr-only">{ETIQUETAS_ACCESIBLES.correccion.correcta}</span>}
              {question.correctAnswers.includes(i) && <Check className="ml-auto h-4 w-4 shrink-0 text-logrado" />}
            </li>
          ))}
        </ul>
      )}

      {question.type === 'matching' && (
        <ul role="list" className="space-y-1">
          {question.pairs.map((par, i) => (
            <li key={i} className="flex flex-wrap items-start gap-2 rounded-md bg-logrado/10 px-2 py-1">
              <LaTeXRenderer content={par.left} />
              <span aria-hidden="true">→</span>
              <strong>{par.right}</strong>
            </li>
          ))}
          {(question.distractors ?? []).length > 0 && (
            <li className="px-2 nota text-texto-suave">
              {TIPOS_MOODLE_TEXTOS.emparejamiento.distractores}: {(question.distractors ?? []).join(' · ')}
            </li>
          )}
        </ul>
      )}

      {question.type === 'ordering' && (
        <ol className="list-decimal space-y-1 pl-6">
          {question.items.map((item, i) => (
            <li key={i}>
              <LaTeXRenderer content={item} />
            </li>
          ))}
        </ol>
      )}

      {question.type === 'calculated' && (
        <div className="space-y-1 cuerpo-s">
          <p>
            {TIPOS_MOODLE_TEXTOS.calculada.correcta}: <strong>{correctaEnTexto(question)}</strong> ({TIPOS_MOODLE_TEXTOS.calculada.tolerancia(question.tolerance)})
          </p>
          <p className="px-2 nota text-texto-suave">
            {TIPOS_MOODLE_TEXTOS.calculada.plantilla}: {question.plantilla} · {TIPOS_MOODLE_TEXTOS.calculada.formula}: <code>{question.formula}</code> ·{' '}
            {question.variables.map((v) => `{${v.name}} ${v.min}–${v.max}`).join(' · ')}
          </p>
        </div>
      )}

      {question.type === 'missing_word' && (
        <div className="space-y-1">
          <p className="rounded-md bg-logrado/10 px-2 py-1">{correctaEnTexto(question)}</p>
          <p className="px-2 nota text-texto-suave">{question.options.map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`).join(' · ')}</p>
        </div>
      )}

      {(question.type === 'gapselect' || question.type === 'ddwtos') && (
        <div className="space-y-1">
          <p className="rounded-md bg-logrado/10 px-2 py-1">{correctaEnTexto(question)}</p>
          {question.choices.length > cantidadDeHuecos(question.text) && (
            <p className="px-2 nota text-texto-suave">
              {TIPOS_MOODLE_TEXTOS.emparejamiento.distractores}: {question.choices.slice(cantidadDeHuecos(question.text)).join(' · ')}
            </p>
          )}
        </div>
      )}

      {question.type === 'true_false' && (
        <p className="cuerpo-s">
          {RC.correcta} <strong>{question.correctAnswer ? RC.verdadero : RC.falso}</strong>
        </p>
      )}

      {question.type === 'numeric' && (
        <p className="cuerpo-s">
          {RC.correcta} <strong><LaTeXRenderer content={respuestaCorrectaNumerica(question)} /></strong>
          {question.exigeIrreducible ? RC.soloIrreducible : ''}
        </p>
      )}

      {question.type === 'essay' && (
        <div className="space-y-1 cuerpo-s">
          <p className="font-semibold">{ENSAYO.rubrica.titulo}</p>
          <ul className="list-disc space-y-0.5 pl-6">
            {question.rubrica.map((c, i) => (
              <li key={i}>{c.criterio}</li>
            ))}
          </ul>
        </div>
      )}

      {question.type === 'short_answer' && (
        <p className="cuerpo-s">
          {RC.acepta} <strong><TextoDecimal>{question.acceptedAnswers.join(' · ')}</TextoDecimal></strong>
        </p>
      )}

      {question.explanation && (
        <div className="rounded-md bg-superficie-base/40 p-2 nota text-texto-suave">
          <ExplicacionMarkdown content={question.explanation} tamano="compacto" nivelBase={2} />
        </div>
      )}
    </div>
  )
}

// ─── Editor de una pregunta ──────────────────────────────────────────────────

/** L47 · C587: el foco va al campo que falta; si no es un campo de texto (marcar la correcta), al primer control. */
export function enfocarFaltante(contenedor: Element | null) {
  const destino = contenedor?.querySelector<HTMLElement>('[data-faltante]') ?? contenedor?.querySelector<HTMLElement>('input, button')
  destino?.focus()
}

export function EditorDePregunta({
  question,
  onChange,
  faltante = null,
}: {
  question: Question
  onChange: (cambios: Partial<Question>) => void
  /** L47 · C587: lo que impidió aplicar; se dice junto a su campo, que recibe el foco (`enfocarFaltante`). */
  faltante?: FaltanteDePregunta | null
}) {
  const idError = useId()
  const marcas = (campo: string) =>
    faltante?.campo === campo ? { 'data-faltante': true, 'aria-invalid': true, 'aria-describedby': idError } : {}
  const error = (campo: string) =>
    faltante?.campo === campo ? (
      <p id={idError} role="alert" className="nota font-semibold text-flojo">
        {faltante.mensaje}
      </p>
    ) : null
  return (
    // L47 (C593): los campos del editor, a 44 px.
    <div className="space-y-3 [&_input:not([type=radio],[type=checkbox])]:min-h-11 [&_textarea]:min-h-11">
      <Campo label={RC.enunciado}>
        <Textarea autoComplete="off"
          {...marcas('enunciado')}
          value={question.question}
          rows={3}
          onChange={(e) => onChange({ question: e.target.value } as Partial<Question>)}
        />
      </Campo>
      {error('enunciado')}

      {question.type === 'multiple_choice' && (
        <Campo grupo label={RC.opcionesMarcaLaCorrecta}>
          <div className="space-y-2">
            {question.options.map((opcion, i) => (
              <div key={i} className="flex items-center gap-2">
                <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
                  <input
                    type="radio"
                    name={`correcta-${question.id}`}
                    checked={question.correctAnswer === i}
                    onChange={() => onChange({ correctAnswer: i } as Partial<Question>)}
                    className="size-5 shrink-0 accent-accion"
                    aria-label={ETIQUETAS_ACCESIBLES.opcion.marcarCorrecta(String.fromCharCode(65 + i))}
                  />
                </label>
                <Input autoComplete="off"
                  {...marcas(`opcion-${i}`)}
                  value={opcion}
                  onChange={(e) => {
                    const options = [...question.options]
                    options[i] = e.target.value
                    onChange({ options } as Partial<Question>)
                  }}
                />
              </div>
            ))}
            {question.options.map((_, i) => <Fragment key={i}>{error(`opcion-${i}`)}</Fragment>)}
            {error('correcta')}
          </div>
        </Campo>
      )}

      {question.type === 'multiple_response' && (
        <Campo grupo label={TIPOS_MOODLE_TEXTOS.variasCorrectas.editor}>
          <div className="space-y-2">
            {question.options.map((opcion, i) => (
              <div key={i} className="flex items-center gap-2">
                <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 accent-accion"
                    checked={question.correctAnswers.includes(i)}
                    onChange={(e) => {
                      const correctAnswers = e.target.checked
                        ? [...question.correctAnswers, i].sort((a, b) => a - b)
                        : question.correctAnswers.filter((x) => x !== i)
                      onChange({ correctAnswers } as Partial<Question>)
                    }}
                    aria-label={ETIQUETAS_ACCESIBLES.opcion.marcarCorrecta(String.fromCharCode(65 + i))}
                  />
                </label>
                <Input autoComplete="off"
                  {...marcas(`opcion-${i}`)}
                  value={opcion}
                  onChange={(e) => {
                    const options = [...question.options]
                    options[i] = e.target.value
                    onChange({ options } as Partial<Question>)
                  }}
                />
              </div>
            ))}
            {question.options.map((_, i) => <Fragment key={i}>{error(`opcion-${i}`)}</Fragment>)}
            {error('correcta')}
          </div>
        </Campo>
      )}

      {question.type === 'matching' && (
        <>
          <Campo label={TIPOS_MOODLE_TEXTOS.emparejamiento.editor}>
            <div className="space-y-2">
              {question.pairs.map((par, i) => (
                <div key={i} className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <Input autoComplete="off"
                    {...marcas(`par-${i}-left`)}
                    value={par.left}
                    aria-label={TIPOS_MOODLE_TEXTOS.emparejamiento.izquierda(i + 1)}
                    onChange={(e) => {
                      const pairs = question.pairs.map((p, j) => (j === i ? { ...p, left: e.target.value } : p))
                      onChange({ pairs } as Partial<Question>)
                    }}
                  />
                  <span aria-hidden="true">→</span>
                  <Input autoComplete="off"
                    {...marcas(`par-${i}-right`)}
                    value={par.right}
                    aria-label={TIPOS_MOODLE_TEXTOS.emparejamiento.derecha(i + 1)}
                    onChange={(e) => {
                      const pairs = question.pairs.map((p, j) => (j === i ? { ...p, right: e.target.value } : p))
                      onChange({ pairs } as Partial<Question>)
                    }}
                  />
                </div>
              ))}
            </div>
          </Campo>
          {faltante?.campo.startsWith('par') && error(faltante.campo)}
          <Campo label={TIPOS_MOODLE_TEXTOS.emparejamiento.distractoresEditor}>
            <Textarea autoComplete="off"
              rows={2}
              value={(question.distractors ?? []).join('\n')}
              onChange={(e) => onChange({ distractors: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean) } as Partial<Question>)}
            />
          </Campo>
        </>
      )}

      {question.type === 'ordering' && (
        <Campo label={TIPOS_MOODLE_TEXTOS.ordenamiento.editor}>
          <Textarea autoComplete="off"
            rows={5}
            {...marcas('items')}
            value={question.items.join('\n')}
            onChange={(e) => onChange({ items: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean) } as Partial<Question>)}
          />
        </Campo>
      )}

      {question.type === 'ordering' && error('items')}

      {question.type === 'calculated' && <EditorDeCalculada question={question} onChange={onChange} />}
      {question.type === 'calculated' && error('formula')}

      {question.type === 'essay' && <EditorDeRubrica question={question} onChange={onChange} />}

      {question.type === 'missing_word' && (
        <>
          <Campo label={TIPOS_MOODLE_TEXTOS.palabraFaltante.editorTexto}>
            <Textarea autoComplete="off" {...marcas('texto')} rows={2} value={question.text} onChange={(e) => onChange({ text: e.target.value } as Partial<Question>)} />
          </Campo>
          {error('texto')}
          <Campo grupo label={RC.opcionesMarcaLaCorrecta}>
            <div className="space-y-2">
              {question.options.map((opcion, i) => (
                <div key={i} className="flex items-center gap-2">
                  <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center">
                    <input
                      type="radio"
                      name={`correcta-${question.id}`}
                      checked={question.correctAnswer === i}
                      onChange={() => onChange({ correctAnswer: i } as Partial<Question>)}
                      className="size-5 shrink-0 accent-accion"
                      aria-label={ETIQUETAS_ACCESIBLES.opcion.marcarCorrecta(String.fromCharCode(65 + i))}
                    />
                  </label>
                  <Input autoComplete="off"
                    {...marcas(`opcion-${i}`)}
                    value={opcion}
                    onChange={(e) => {
                      const options = [...question.options]
                      options[i] = e.target.value
                      onChange({ options } as Partial<Question>)
                    }}
                  />
                </div>
              ))}
              {question.options.map((_, i) => <Fragment key={i}>{error(`opcion-${i}`)}</Fragment>)}
              {error('correcta')}
            </div>
          </Campo>
        </>
      )}

      {(question.type === 'gapselect' || question.type === 'ddwtos') && (
        <>
          <Campo label={TIPOS_MOODLE_TEXTOS.huecos.editorTexto}>
            <Textarea autoComplete="off" {...marcas('texto')} rows={4} value={question.text} onChange={(e) => onChange({ text: e.target.value } as Partial<Question>)} />
          </Campo>
          {error('texto')}
          <Campo label={TIPOS_MOODLE_TEXTOS.huecos.editorPalabras}>
            <Textarea autoComplete="off"
              rows={5}
              {...marcas('palabras')}
              value={question.choices.join('\n')}
              onChange={(e) => onChange({ choices: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean) } as Partial<Question>)}
            />
          </Campo>
        </>
      )}

      {question.type === 'true_false' && (
        <Campo grupo label={RC.respuestaCorrecta}>
          <div className="flex gap-2">
            {[true, false].map((valor) => (
              <Button
                key={String(valor)}
                type="button"
                size="sm"
                variant={question.correctAnswer === valor ? 'default' : 'outline'}
                className={cn('min-h-11', question.correctAnswer === valor && HOVER_LLENO)}
                onClick={() => onChange({ correctAnswer: valor } as Partial<Question>)}
              >
                {valor ? RC.verdadero : RC.falso}
              </Button>
            ))}
          </div>
        </Campo>
      )}

      {question.type === 'true_false' && error('correcta')}

      {question.type === 'numeric' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo label={RC.respuestaNumerica}>
            <CampoNumerico
              {...marcas('respuesta')}
              valor={question.correctAnswer}
              fraccion={question.fraccion}
              onValor={(valor, _vacio, fraccion) => {
                // K2: escribir una fracción la guarda como fracción; un decimal la saca.
                // L47: vaciada o ilegible queda sin respuesta; si no, se aplicaría el número anterior.
                onChange({ correctAnswer: valor, fraccion: fraccion ?? undefined } as Partial<Question>)
              }}
            />
          </Campo>
          <Campo label={RC.tolerancia}>
            <CampoNumerico
              valor={question.tolerance ?? null}
              onValor={(valor, vacio) => {
                if (vacio) return onChange({ tolerance: undefined } as Partial<Question>)
                if (valor !== null) onChange({ tolerance: valor } as Partial<Question>)
              }}
            />
          </Campo>
          {question.fraccion && (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 cuerpo-s sm:col-span-2">
              <input
                type="checkbox"
                checked={question.exigeIrreducible === true}
                onChange={(e) => onChange({ exigeIrreducible: e.target.checked } as Partial<Question>)}
                className="size-5 shrink-0 accent-accion"
              />
              {RC.soloFraccionIrreducible}
            </label>
          )}
          {/* L3: la respuesta es el producto de primos; la correcta sigue siendo el número. */}
          {!question.fraccion && Number.isInteger(question.correctAnswer) && question.correctAnswer > 1 && (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 cuerpo-s sm:col-span-2">
              <input
                type="checkbox"
                checked={question.forma === 'factorizacion'}
                onChange={(e) => onChange({ forma: e.target.checked ? 'factorizacion' : undefined } as Partial<Question>)}
                className="size-5 shrink-0 accent-accion"
              />
              {TECLADO_MATEMATICO.editor.factorizacion}
            </label>
          )}
        </div>
      )}

      {question.type === 'numeric' && error('respuesta')}

      {question.type === 'short_answer' && (
        <Campo label={RC.respuestasAceptadas}>
          <Textarea autoComplete="off"
            {...marcas('respuesta')}
            rows={3}
            value={question.acceptedAnswers.join('\n')}
            onChange={(e) =>
              onChange({
                acceptedAnswers: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean),
              } as Partial<Question>)
            }
          />
        </Campo>
      )}

      {question.type === 'short_answer' && error('respuesta')}

      <Campo label={RC.explicacion}>
        <Textarea autoComplete="off"
          rows={2}
          value={question.explanation}
          onChange={(e) => onChange({ explanation: e.target.value } as Partial<Question>)}
        />
      </Campo>
    </div>
  )
}

/**
 * Ronda T · F7 — Editar una calculada: la plantilla, la fórmula y el rango de
 * cada comodín. Cada cambio que cierra (lib/calculada.ts) vuelve a sortear los
 * valores y recalcula la correcta; uno que no cierra se muestra, sin tocar la
 * pregunta guardada hasta que se arregle.
 */
/**
 * W5: la rúbrica del ensayo, un criterio por renglón (de 3 a 5). La IA puede
 * proponerlos a partir de la consigna; el docente los edita igual.
 */
function EditorDeRubrica({
  question,
  onChange,
}: {
  question: Extract<Question, { type: 'essay' }>
  onChange: (cambios: Partial<Question>) => void
}) {
  const [texto, setTexto] = useState(question.rubrica.map((c) => c.criterio).join('\n'))
  const [estado, setEstado] = useState<'quieto' | 'proponiendo' | 'error'>('quieto')
  const criterios = limpiarRubrica(texto.split('\n'))
  const fueraDeRango = criterios.length < MINIMO_CRITERIOS || criterios.length > MAXIMO_CRITERIOS

  function aplicar(nuevo: string) {
    setTexto(nuevo)
    const rubrica = limpiarRubrica(nuevo.split('\n'))
    if (rubricaValida(rubrica)) onChange({ rubrica } as Partial<Question>)
  }

  async function proponer() {
    setEstado('proponiendo')
    const r = await pedirJson<{ rubrica: { criterio: string }[] }>('/api/teacher/ensayos/rubrica', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ consigna: question.question, guia: question.explanation, materia: question.topicName }),
    })
    if ('error' in r) return setEstado('error')
    setEstado('quieto')
    aplicar(r.data.rubrica.map((c) => c.criterio).join('\n'))
  }

  return (
    <div className="space-y-2">
      <Campo label={ENSAYO.rubrica.titulo}>
        <Textarea autoComplete="off" rows={5} value={texto} onChange={(e) => aplicar(e.target.value)} aria-describedby={`rubrica-ayuda-${question.id}`} />
      </Campo>
      <p id={`rubrica-ayuda-${question.id}`} className="nota text-texto-suave">
        {fueraDeRango ? ENSAYO.rubrica.faltan : ENSAYO.rubrica.ayuda}
      </p>
      <Button type="button" variant="outline" size="sm" onClick={proponer} disabled={estado === 'proponiendo'}>
        {estado === 'proponiendo' ? ENSAYO.rubrica.proponiendo : ENSAYO.rubrica.proponer}
      </Button>
      {estado === 'error' && <p role="alert" className="nota">{ENSAYO.rubrica.noSePudo}</p>}
    </div>
  )
}

function EditorDeCalculada({
  question,
  onChange,
}: {
  question: Extract<Question, { type: 'calculated' }>
  onChange: (cambios: Partial<Question>) => void
}) {
  const [borrador, setBorrador] = useState({ plantilla: question.plantilla, formula: question.formula, variables: question.variables })
  const [noCierra, setNoCierra] = useState(false)

  function aplicar(nuevo: typeof borrador) {
    setBorrador(nuevo)
    const candidata = { ...question, ...nuevo, question: nuevo.plantilla }
    const instanciada = calculadaValida(candidata) ? instanciarCalculada(candidata) : null
    setNoCierra(!instanciada)
    if (instanciada) {
      onChange({
        plantilla: instanciada.plantilla,
        formula: instanciada.formula,
        variables: instanciada.variables,
        valores: instanciada.valores,
        correctAnswer: instanciada.correctAnswer,
        question: instanciada.question,
      } as Partial<Question>)
    }
  }

  return (
    <div className="space-y-3">
      <Campo label={TIPOS_MOODLE_TEXTOS.calculada.editorPlantilla}>
        <Textarea autoComplete="off" rows={3} value={borrador.plantilla} onChange={(e) => aplicar({ ...borrador, plantilla: e.target.value })} />
      </Campo>
      <Campo label={TIPOS_MOODLE_TEXTOS.calculada.editorFormula}>
        <Input autoComplete="off" value={borrador.formula} onChange={(e) => aplicar({ ...borrador, formula: e.target.value })} className="font-mono" />
      </Campo>
      {borrador.variables.map((v, i) => (
        <Campo key={v.name} label={TIPOS_MOODLE_TEXTOS.calculada.editorRango(v.name)}>
          <div className="grid grid-cols-2 gap-2">
            {(['min', 'max'] as const).map((lado) => (
              <CampoNumerico
                key={lado}
                nombre={ETIQUETAS_ACCESIBLES.rangoDeVariable[lado === 'min' ? 'minimo' : 'maximo'](v.name)}
                valor={v[lado]}
                onValor={(valor) => {
                  if (valor === null) return
                  aplicar({ ...borrador, variables: borrador.variables.map((x, j) => (j === i ? { ...x, [lado]: valor } : x)) })
                }}
              />
            ))}
          </div>
        </Campo>
      ))}
      <Button type="button" size="sm" variant="outline" onClick={() => aplicar({ ...borrador })}>
        {TIPOS_MOODLE_TEXTOS.calculada.otrosValores}
      </Button>
      {noCierra && (
        <p role="alert" className="cuerpo-s text-flojo">
          {TIPOS_MOODLE_TEXTOS.calculada.noCierra}
        </p>
      )}
    </div>
  )
}

/**
 * Un número que edita el docente. `text` y no `number`: en es-AR el input
 * numérico del navegador descarta la coma decimal (el mismo bug que se arregló
 * en el campo del alumno). El texto crudo es del campo: si se reescribiera
 * desde el número, al tipear `0,` se volvería `0` y no se podría seguir.
 * Lee igual que el campo del alumno (coma, punto, fracción, miles con punto).
 */
function CampoNumerico({
  nombre,
  valor,
  fraccion,
  onValor,
  ...marcas
}: {
  'data-faltante'?: boolean
  'aria-invalid'?: boolean
  'aria-describedby'?: string
  /** Nombre accesible propio, cuando el <Campo> que lo envuelve rotula a más de un campo. */
  nombre?: string
  valor: number | null
  fraccion?: Fraccion
  onValor: (valor: number | null, vacio: boolean, fraccion: Fraccion | null) => void
}) {
  const [texto, setTexto] = useState(() =>
    fraccion ? `${fraccion.numerador}/${fraccion.denominador}` : valor === null ? '' : formatearNumero(valor),
  )
  return (
    <Input autoComplete="off"
      type="text"
      inputMode="decimal"
      aria-label={nombre}
      value={texto}
      aria-invalid={texto.trim() !== '' && leerRespuesta(texto) === null}
      {...marcas}
      onChange={(e) => {
        setTexto(e.target.value)
        const lectura = leerRespuesta(e.target.value)
        onValor(lectura?.valor ?? null, e.target.value.trim() === '', lectura?.fraccion ?? null)
      }}
    />
  )
}

function Campo({ label, children, grupo = false }: { label: string; children: React.ReactNode; /** L47: varios controles con su propia etiqueta. */ grupo?: boolean }) {
  const id = useId()
  if (grupo) {
    return (
      <div role="group" aria-labelledby={id} className="space-y-1">
        <span id={id} className="nota font-semibold text-texto-suave">
          {label}
        </span>
        {children}
      </div>
    )
  }
  return (
    <label className="block space-y-1">
      <span className="nota font-semibold text-texto-suave">{label}</span>
      {children}
    </label>
  )
}
