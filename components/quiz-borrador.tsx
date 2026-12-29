'use client'

import { useEffect, useId, useMemo, useRef, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { Boton } from '@/components/sistema/boton'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useSession } from 'next-auth/react'
import { useAppStore } from '@/lib/store'
import { useViewerId } from '@/hooks/use-viewer-id'
import { useFondoInerte } from '@/hooks/use-fondo-inerte'
import { useFocoDentro } from '@/hooks/use-foco-dentro'
import { ReportarDesdeElCuestionario } from '@/components/reportar-desde-el-cuestionario'
import { cargarBorradorDelTP } from '@/lib/borrador-del-trabajo-practico'
import { CUESTIONARIO_EMPEZADO } from '@/lib/textos'
import {
  almacenDelNavegador,
  apartarSinCorregir,
  guardarBorrador,
  armarBorrador,
  cargarBorrador,
  claveDeBorrador,
  descartarBorrador,
  esPractica,
  evaluarBorrador,
  idDeBorrador,
  moverBorradorViejoDeMateria,
  reconciliarBorrador,
  resumenDeBorrador,
  type Borrador,
} from '@/lib/borrador-cuestionario'
import { isGraded } from '@/lib/answer-grading'
import { claveDeEntrega, claveDeReinicio, esDeEstasPreguntas, guardarSumando, leerEntrega, marcarReinicio, sumarDeOtraPestana } from '@/lib/dos-pestanas'
import type { Answer, Question, QuizConfig } from '@/lib/types'

/**
 * M1 · El borrador local en el motor de cuestionarios. La lógica pura está en
 * lib/borrador-cuestionario.ts; acá, sólo dónde se lee y cuándo se escribe.
 */

/**
 * EQC6.3 · Bajo qué persona se guarda, se busca y se borra: el dueño de la tarea, dicho por el servidor al abrirla (un
 * celular, dos alumnos); sin él (práctica, borrador anterior), quien la pestaña cree que es.
 */
const duenioDelBorrador = (config: QuizConfig | null | undefined, viewerId: string | null) => config?.duenio ?? viewerId

/**
 * EQC15.1 · Lo que esta pestaña tenía respondido cuando en otra se tocó «Empezar de nuevo»: no vuelve a guardarse. Por
 * corrida: un cuestionario abierto después arranca sin nada apartado.
 */
const apartadas = new Map<string, Set<string>>()
const claveDeCorrida = (duenio: string, id: string, startedAt: string | null) => `${duenio}:${id}:${startedAt}`

function sinLoApartado(duenio: string, borrador: Borrador | null, startedAt: string | null): Borrador | null {
  const fuera = borrador && apartadas.get(claveDeCorrida(duenio, borrador.id, startedAt))
  if (!borrador || !fuera) return borrador
  const answers = borrador.answers.filter((a) => !fuera.has(a.questionId))
  return answers.length > 0 ? { ...borrador, answers } : null
}

/** EQD6.2 · Con algo sin corregir se escribe tal cual: sumando lo guardado volvería a entrar. */
function escribirBorrador(duenio: string, borrador: Borrador): boolean {
  const aGuardar = apartarSinCorregir(borrador)
  return aGuardar.sinCorregir ? guardarBorrador(almacenDelNavegador(), duenio, aGuardar) : guardarSumando(almacenDelNavegador(), duenio, aGuardar)
}

/** EQD6.2 · Las corridas ya retomadas (sin respuestas, se volvería a ofrecer) y lo escrito que quedó sin corregir. */
const retomadas = new Set<string>()
const escritos = new Map<string, unknown>()
const claveDeEscrito = (startedAt: string | null, pregunta: string) => `${startedAt}:${pregunta}`
export const escritoAntes = (startedAt: string | null, pregunta: string): unknown => escritos.get(claveDeEscrito(startedAt, pregunta))

/**
 * Escribe el borrador después de cada respuesta (y al pasar de pregunta, que
 * es cuando cambia el índice). Nunca en la vista previa del docente.
 */
export function useGuardarBorrador() {
  const viewerId = useViewerId()
  const currentQuiz = useAppStore((s) => s.currentQuiz)
  const activeView = useAppStore((s) => s.activeView)

  const duenioActual = duenioDelBorrador(currentQuiz.config, viewerId)
  const idActual = idDeBorrador(currentQuiz.config)
  useEffect(() => {
    if (!duenioActual || !idActual || esPractica(idActual)) return
    const alCambiar = (e: StorageEvent) => {
      if (e.key !== claveDeReinicio(duenioActual, idActual)) return
      const { answers, startedAt } = useAppStore.getState().currentQuiz
      apartadas.set(claveDeCorrida(duenioActual, idActual, startedAt), new Set(answers.map((a) => a.questionId)))
    }
    window.addEventListener('storage', alCambiar)
    return () => window.removeEventListener('storage', alCambiar)
  }, [duenioActual, idActual])

  useEffect(() => {
    const duenio = duenioDelBorrador(currentQuiz.config, viewerId)
    if (!duenio || activeView !== 'quiz') return
    const { config, questions, answers, currentIndex, startedAt, totalEsperado, pausadoDesde, pedidas } = currentQuiz
    if (!config) return
    const borrador = sinLoApartado(duenio, armarBorrador({ config, questions, answers, currentIndex, startedAt, totalEsperado, pausadoDesde, pedidas }, { ahora: new Date() }), startedAt)
    // EQC15.1: sumando, para no borrar lo que respondió otra pestaña.
    if (borrador) escribirBorrador(duenio, borrador)
  }, [viewerId, activeView, currentQuiz])
}

/**
 * EQC15.1 · La pestaña que quedó vieja se entera (por el aviso del almacén y al volver a mirarla): suma lo respondido en la
 * otra, y si allá ya se entregó, no se sigue acá. Sólo en lo que es del docente: la práctica tiene una sola ranura.
 */
export function useOtraPestana(ofreciendoRetomar: boolean) {
  const viewerId = useViewerId()
  const config = useAppStore((s) => s.currentQuiz.config)
  const id = idDeBorrador(config)
  const duenio = duenioDelBorrador(config, viewerId)
  const [entregada, setEntregada] = useState(false)
  // La pregunta en pantalla cuando se sumó algo, para decirlo ahí.
  const [sumadasEn, setSumadasEn] = useState<string | null>(null)
  const [todas, setTodas] = useState<Answer[] | null>(null)
  // Mientras se ofrece retomar no se suma: el borrador guardado es el que se está ofreciendo, no algo de otra pestaña.
  const ofreciendo = useRef(ofreciendoRetomar)
  useEffect(() => {
    ofreciendo.current = ofreciendoRetomar
  }, [ofreciendoRetomar])

  useEffect(() => {
    if (!duenio || !id || esPractica(id)) return
    // La marca que ya estaba al abrir es de un intento anterior.
    const alAbrir = leerEntrega(almacenDelNavegador(), duenio, id)
    const mirar = () => {
      const marca = leerEntrega(almacenDelNavegador(), duenio, id)
      // Sigue a la marca: si el servidor la rechazó y se sacó, acá se puede seguir.
      const yaEntregada = marca !== null && marca !== alAbrir
      setEntregada(yaEntregada)
      if (yaEntregada || ofreciendo.current) return
      const guardado = cargarBorrador(almacenDelNavegador(), duenio, id)
      const { currentQuiz, activeView } = useAppStore.getState()
      if (!guardado || activeView !== 'quiz' || !esDeEstasPreguntas(guardado, currentQuiz.questions)) return
      const suma = sumarDeOtraPestana(currentQuiz, guardado.answers)
      if (!suma) return
      const { questions, answers, currentIndex } = suma
      // Con todo respondido allá no se entrega sola: se ofrece ver los resultados.
      if (suma.todas && !currentQuiz.answers.some((a) => a.questionId === currentQuiz.questions[currentQuiz.currentIndex]?.id)) return setTodas(answers)
      useAppStore.setState({ currentQuiz: { ...currentQuiz, questions, answers, currentIndex } })
      setSumadasEn(questions[currentIndex].id)
    }
    const alCambiar = (e: StorageEvent) => {
      if (e.key === null || e.key === claveDeBorrador(duenio, id) || e.key === claveDeEntrega(duenio, id)) mirar()
    }
    const alVolver = () => {
      if (document.visibilityState === 'visible') mirar()
    }
    window.addEventListener('storage', alCambiar)
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      window.removeEventListener('storage', alCambiar)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [duenio, id])

  const verResultados = () => {
    const { finishQuiz, setActiveView } = useAppStore.getState()
    useAppStore.setState((s) => ({ currentQuiz: { ...s.currentQuiz, answers: todas ?? s.currentQuiz.answers } }))
    finishQuiz()
    setActiveView('results')
  }
  return { entregada, sumadasEn, todas: todas !== null, verResultados }
}

/**
 * EQC1.4 · ¿Lo respondido queda en este dispositivo y hay dónde seguirlo? Se escribe el mismo borrador que escribe
 * `useGuardarBorrador` y se mira si entró: `false` donde no hay borrador (simulacro, vista previa), sin nadie a quien guardárselo o
 * con el almacenamiento bloqueado. La práctica suelta solo se ofrece en /practicar, que pide cuenta: sin cuenta tampoco.
 */
export function useQuedaGuardado(activo: boolean): boolean {
  const viewerId = useViewerId()
  const currentQuiz = useAppStore((s) => s.currentQuiz)
  const conCuenta = useSession().status === 'authenticated'
  return useMemo(() => {
    const { config } = currentQuiz
    const duenio = duenioDelBorrador(config, viewerId)
    // EQD6.2: un dueño que no es invitado es una cuenta, aunque la sesión ya figure vencida.
    if (!activo || !duenio || !config || (!conCuenta && duenio.startsWith('guest_') && idDeBorrador(config) === 'practica')) return false
    const borrador = sinLoApartado(duenio, armarBorrador({ ...currentQuiz, config }, { ahora: new Date() }), currentQuiz.startedAt)
    return borrador ? escribirBorrador(duenio, borrador) : false
  }, [activo, viewerId, currentQuiz, conCuenta])
}

/**
 * EQC1.4 · En una tarea corregida en el servidor, la primera selección de cada pregunta queda fijada (057,
 * `/api/student/assignments/[id]/corregir`). No en un diagnóstico (ahí no se llama) ni en un ensayo (queda sin calificar).
 */
export function valeLaPrimeraRespuesta(config: QuizConfig | null, answers: Answer[]): boolean {
  if (!config?.correccionEnServidor || !config.assignmentId || config.previewOnly || config.devolucion === 'al_final') return false
  return answers.some(isGraded)
}

/**
 * EQC12.3 · Queda en la pestaña que lo empezado se descartó porque la tarea cambió: el borrador viejo ya no está, y
 * recargar antes de responder no tiene que perder el aviso. Con la primera respuesta se borra.
 */
const claveDeCambio = (duenio: string, id: string) => `maestria:tarea-cambiada:${duenio}:${id}`
const hayMarcaDeCambio = (clave: string): boolean => {
  try {
    return window.sessionStorage.getItem(clave) !== null
  } catch {
    return false
  }
}
const marcarCambio = (clave: string, cambio: boolean) => {
  try {
    if (cambio) window.sessionStorage.setItem(clave, '1')
    else window.sessionStorage.removeItem(clave)
  } catch {
    // Sin almacenamiento, el aviso se ve igual esta vez.
  }
}

/**
 * El borrador que corresponde ofrecer al abrir este cuestionario, si hay uno
 * que sirva. Sólo antes de la primera respuesta, y sólo para tareas y
 * cuestionarios del docente: la práctica libre se ofrece en /practicar, antes
 * de generar otra (ver `BorradorDePractica`). Uno que ya no sirve (viejo,
 * preguntas editadas, tarea vencida) se borra. `cambiada` (EQC12.3): en una tarea, se descartó porque las preguntas
 * ya no son las que había empezado.
 */
export function useBorradorParaRetomar(): { borrador: Borrador | null; cambiada: boolean; retomando: boolean } {
  const viewerId = useViewerId()
  const currentQuiz = useAppStore((s) => s.currentQuiz)
  const { config, questions, answers, currentIndex, startedAt } = currentQuiz
  const id = idDeBorrador(config)
  const duenio = duenioDelBorrador(config, viewerId)
  const recienEmpezado = currentIndex === 0 && answers.length === 0

  // Se lee del almacén al arrancar el cuestionario (cambia `startedAt`) o
  // cuando se sabe quién mira; no en cada render.
  const revision = useMemo(() => {
    void startedAt // sólo marca un arranque nuevo del mismo cuestionario: no se lee, pero tiene que volver a evaluar
    if (!duenio || !id || esPractica(id)) return null
    const esTarea = id.startsWith('tarea-')
    const marcada = esTarea && hayMarcaDeCambio(claveDeCambio(duenio, id))
    const guardado = cargarBorrador(almacenDelNavegador(), duenio, id)
    if (!guardado) return { borrador: null, descartar: false, cambiada: marcada }
    const evaluacion = evaluarBorrador(guardado, { ahora: new Date(), preguntasActuales: questions })
    if (evaluacion.valido) return { borrador: guardado, descartar: false, cambiada: false }
    return { borrador: null, descartar: true, cambiada: esTarea && evaluacion.motivo === 'preguntas' }
  }, [duenio, id, startedAt, questions])

  // Uno que ya no sirve (viejo, preguntas editadas, tarea vencida) se borra.
  useEffect(() => {
    if (!revision?.descartar || !duenio || !id) return
    if (revision.cambiada) marcarCambio(claveDeCambio(duenio, id), true)
    descartarBorrador(almacenDelNavegador(), duenio, id)
  }, [revision, duenio, id])

  const respondio = answers.length > 0
  useEffect(() => {
    if (respondio && duenio && id) marcarCambio(claveDeCambio(duenio, id), false)
  }, [respondio, duenio, id])

  // Si ya respondió algo (empezó de nuevo, o siguió), el aviso no va más.
  // EQD6.2 · Sin ninguna respondida no hay qué preguntar: se retoma, y `retomando` evita dibujar la pregunta antes.
  const ofrecido = recienEmpezado && !(startedAt && retomadas.has(startedAt)) ? (revision?.borrador ?? null) : null
  const directo = ofrecido && ofrecido.answers.length === 0 ? ofrecido : null
  const retomar = useRetomar()
  useEffect(() => {
    if (directo) retomar(directo, questions)
  }, [directo, retomar, questions])

  return { retomando: directo !== null, borrador: directo ? null : ofrecido, cambiada: revision?.cambiada ?? false }
}

/** Pone el cuestionario donde quedó. Si ya había respondido todo, va directo al resultado. */
export function useRetomar() {
  const { retomarQuiz, finishQuiz, setActiveView, currentQuiz } = useAppStore()
  return useCallback((borrador: Borrador, preguntasActuales?: Question[]) => {
    const { questions, answers, currentIndex, completo } = reconciliarBorrador(borrador, preguntasActuales)
    if (borrador.sinCorregir && borrador.startedAt) {
      retomadas.add(borrador.startedAt)
      for (const [pregunta, seleccion] of Object.entries(borrador.sinCorregir)) escritos.set(claveDeEscrito(borrador.startedAt, pregunta), seleccion)
    }
    // EQC6.4 · El `duenio` que dio el servidor al abrir esta misma tarea vale más que un borrador que no lo tiene.
    const abierta = currentQuiz?.config
    const duenio = abierta?.assignmentId && abierta.assignmentId === borrador.config.assignmentId ? abierta.duenio : undefined
    retomarQuiz({ config: duenio ? { ...borrador.config, duenio } : borrador.config, questions, answers, currentIndex, startedAt: borrador.startedAt, ...(borrador.totalEsperado ? { retomadoDe: borrador.totalEsperado } : {}), ...(borrador.pedidas ? { pedidas: borrador.pedidas } : {}) })
    if (completo) {
      finishQuiz()
      setActiveView('results')
    }
  }, [retomarQuiz, finishQuiz, setActiveView, currentQuiz])
}

/** Borra el borrador de este cuestionario (al empezar de nuevo). */
export function useDescartarBorrador() {
  const viewerId = useViewerId()
  return (borrador: Borrador) => {
    const duenio = duenioDelBorrador(borrador.config, viewerId)
    if (!duenio) return
    descartarBorrador(almacenDelNavegador(), duenio, borrador.id)
    marcarReinicio(almacenDelNavegador(), duenio, borrador.id)
  }
}

/**
 * La pantalla "Tenés un cuestionario empezado: 12 de 20 respondidas", con
 * Seguir donde estaba y Empezar de nuevo (que pide confirmación).
 */
export function RetomarCuestionario({
  borrador,
  titulo,
  idDelDetalle,
  ademasTP = false,
  conReporte = false,
  textoSalir,
  onSalir,
  onSeguir,
  onEmpezarDeNuevo,
}: {
  borrador: Borrador
  /** Qué cuestionario es, si se sabe ("Práctica de Matemática"). */
  titulo?: string
  /** LS451: el id del texto que describe la capa que lo contiene (`aria-describedby`). */
  idDelDetalle?: string
  /** CM6b: además hay un trabajo práctico guardado de la misma materia. */
  ademasTP?: boolean
  /** EQC1.6: dentro de la capa del cuestionario (no hay botón flotante), el control de reporte va acá. */
  conReporte?: boolean
  /** EQC7.2 · Con `onSalir`, un botón para irse sin seguir ni empezar (dentro de la capa del cuestionario). */
  textoSalir?: string
  onSalir?: () => void
  onSeguir: () => void
  onEmpezarDeNuevo: () => void
}) {
  const [confirmando, setConfirmando] = useState(false)
  const { respondidas, total } = resumenDeBorrador(borrador)
  const T = CUESTIONARIO_EMPEZADO

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col justify-center gap-4 px-4" data-testid="retomar-cuestionario">
      <h1 className="titulo-l text-texto">{T.titulo}</h1>
      {titulo && <p className="cuerpo font-semibold text-texto">{titulo}</p>}
      <p className="titulo-m text-texto">{T.progreso(respondidas, total)}</p>
      <p id={idDelDetalle} className="cuerpo text-texto-suave">{T.detalle}</p>
      {ademasTP && <p className="cuerpo text-texto-suave" data-testid="retomar-ademas-tp">{T.ademasTP}</p>}
      <div className="flex flex-col gap-2">
        <Boton onClick={onSeguir} className="min-h-14 h-auto whitespace-normal text-base">
          {T.seguir}
        </Boton>
        <Boton variante="secundario" onClick={() => setConfirmando(true)} className="min-h-12 h-auto whitespace-normal">
          {T.empezarDeNuevo}
        </Boton>
        {onSalir && (
          <Boton variante="secundario" onClick={onSalir} className="min-h-12 h-auto whitespace-normal">
            {textoSalir ?? T.salir}
          </Boton>
        )}
      </div>

      <Dialog open={confirmando} onOpenChange={setConfirmando}>
        <DialogContent className="rounded-lg border-borde sm:max-w-[420px]">
          <DialogTitle className="text-texto">{T.confirmar.titulo}</DialogTitle>
          <DialogDescription className="text-texto-suave">
            {valeLaPrimeraRespuesta(borrador.config, borrador.answers) ? T.confirmar.detalleEnTarea : T.confirmar.detalle}
          </DialogDescription>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Boton variante="secundario" autoFocus onClick={() => setConfirmando(false)}>
              {T.confirmar.no}
            </Boton>
            <Boton
              variante="destructivo"
              onClick={() => {
                setConfirmando(false)
                onEmpezarDeNuevo()
              }}
            >
              {T.confirmar.si}
            </Boton>
          </div>
        </DialogContent>
      </Dialog>
      {/* Al final del DOM: el foco inicial de la capa sigue yendo a «Seguir donde estaba». */}
      {conReporte && <ReportarDesdeElCuestionario className="fixed right-3 top-3 z-30" />}
    </div>
  )
}

/** La práctica libre a medio hacer que todavía sirve. `descartar`: la que ya no sirve y hay que borrar. */
function revisarPractica(viewerId: string, id: string) {
  moverBorradorViejoDeMateria(almacenDelNavegador(), viewerId, id)
  const guardado = cargarBorrador(almacenDelNavegador(), viewerId, id)
  if (!guardado) return null
  // CL1: en /practicar no se ofrece uno de «Me preparo solo» (ranura vieja anterior a CL1): esa práctica se retoma en su materia.
  if (id === 'practica' && guardado.config.autodidacta) return null
  return evaluarBorrador(guardado, { ahora: new Date() }).valido ? { borrador: guardado, descartar: false } : { borrador: null, descartar: true }
}

export const hayPracticaAMedias = (viewerId: string, id = 'practica') => Boolean(revisarPractica(viewerId, id)?.borrador)

/**
 * /practicar: la práctica libre a medio hacer se ofrece ANTES de generar otra
 * (sus preguntas las generó la IA para este alumno y sólo existen en el
 * borrador). Devuelve `null` si no hay ninguna que sirva.
 */
export function BorradorDePractica({
  id = 'practica',
  titulo,
  onDescartado,
  alCerrar,
  conSalir = false,
  callado = false,
  alSalir,
}: {
  /** CL1: el borrador que se lee: `practica` (/practicar) o `materia-<id>` («Me preparo solo»). */
  id?: string
  /** CL1: el título de la capa; por defecto, «Práctica de {materia}» (o el diagnóstico, si lo era). */
  titulo?: string
  onDescartado?: () => void
  /** EQC15.4 · Se cerró, eligiendo cualquiera de las opciones. */
  alCerrar?: () => void
  /** EQC15.4 · Se abrió por haber tocado otra práctica: se puede salir sin elegir. */
  conSalir?: boolean
  /** L53 (C651): no ofrece nada (ya lo está ofreciendo otro). */
  callado?: boolean
  /** L53-r2 · Solo cuando se salió sin elegir (no al seguir ni al empezar de nuevo). */
  alSalir?: () => void
}) {
  const viewerId = useViewerId()
  const [cerrado, setCerrado] = useState(false)
  const retomar = useRetomar()

  const revision = useMemo(() => (viewerId ? revisarPractica(viewerId, id) : null), [viewerId, id])

  useEffect(() => {
    if (revision?.descartar && viewerId) descartarBorrador(almacenDelNavegador(), viewerId, id)
  }, [revision, viewerId, id])

  const borrador = revision?.borrador
  // CM6b · «Me preparo solo»: si además quedó un trabajo práctico vigente de la materia, la capa lo avisa (se ofrece después; no cambia cuál va primero).
  const ademasTP = useMemo(() => {
    const materiaId = /^materia-(\d+)$/.exec(id)?.[1]
    if (!borrador || !viewerId || !materiaId) return false
    return cargarBorradorDelTP(almacenDelNavegador(), viewerId, Number(materiaId)) !== null
  }, [borrador, viewerId, id])
  const visible = Boolean(borrador && viewerId && !cerrado && !callado)

  // LS400 · Es una capa a pantalla completa: modal de verdad. El foco entra en ella, el fondo queda inerte (Tab no llega
  // a lo que está tapado) y se anuncia como diálogo.
  const capa = useRef<HTMLDivElement>(null)
  const idDelDetalle = useId()
  useFondoInerte(capa, visible)
  useFocoDentro(capa, visible)
  const previo = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (!visible) return
    previo.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null
    capa.current?.focus({ preventScroll: true })
    // Al cerrarse el foco vuelve adonde estaba (o, si ya no existe, al h1 de la página), igual que el borrador del trabajo práctico.
    return () => {
      const destino = previo.current?.isConnected ? previo.current : document.querySelector<HTMLElement>('h1')
      if (!destino) return
      if (!destino.hasAttribute('tabindex') && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(destino.tagName)) destino.setAttribute('tabindex', '-1')
      destino.focus({ preventScroll: true })
    }
  }, [visible])

  if (!borrador || !viewerId || cerrado || callado) return null

  const salir = () => {
    setCerrado(true)
    alCerrar?.()
    alSalir?.()
  }

  // CM6b · En `document.body`: ningún ancestro de la página la ata a su bloque (sólo se dibuja con `viewerId`, o sea, en el cliente).
  return createPortal(
    <div ref={capa} role="dialog" aria-modal="true" aria-label={CUESTIONARIO_EMPEZADO.titulo} aria-describedby={idDelDetalle} tabIndex={-1} onKeyDown={(e) => conSalir && e.key === 'Escape' && !e.defaultPrevented && salir()} className="fixed inset-0 z-40 overflow-y-auto bg-superficie-base outline-none">
      <RetomarCuestionario
        borrador={borrador}
        idDelDetalle={idDelDetalle}
        ademasTP={ademasTP}
        titulo={titulo ?? tituloDelBorrador(borrador)}
        onSalir={conSalir ? salir : undefined}
        onSeguir={() => {
          setCerrado(true)
          alCerrar?.()
          retomar(borrador)
        }}
        onEmpezarDeNuevo={() => {
          descartarBorrador(almacenDelNavegador(), viewerId, id)
          setCerrado(true)
          alCerrar?.()
          onDescartado?.()
        }}
      />
    </div>,
    document.body,
  )
}

function tituloDelBorrador(borrador: Borrador): string {
  const materia = borrador.config.subjectName || borrador.config.subject
  return borrador.config.autodidacta?.tipo === 'diagnostico' ? CUESTIONARIO_EMPEZADO.diagnostico(materia) : CUESTIONARIO_EMPEZADO.practica(materia)
}
