'use client'

import { fechaCompletaAR } from '@/lib/fecha-ar'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useUltimo } from '@/hooks/use-ultimo'
import { registroDeCambios } from '@/lib/cambios-sin-guardar'
import { ArrowLeft } from 'lucide-react'
import { RevisarCuestionario } from '@/components/docente/revisar-cuestionario'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import type { GeneracionEnVivo } from '@/hooks/use-generar-en-vivo'
import { useToast } from '@/hooks/use-toast'
import { useAppStore } from '@/lib/store'
import type { PreguntaEnVivo } from '@/lib/generacion-en-vivo'
import { leerBloqueo, type CuerpoDeBloqueo } from '@/lib/planes'
import {
  cuerpoDelBorrador,
  estadoDeLaPantalla,
  firmaDeLasPreguntas,
  leerBorradorCreado,
  paraLaPantalla,
  cuerpoParaAgregarUna,
  nombreSugeridoDeLaTarea,
} from '@/lib/revision-en-vivo'
import { stableStringify } from '@/lib/stable-json'
import { idDePregunta } from '@/lib/stream-generacion'
import { tareaDesdeFila } from '@/lib/tarea-docente'
import { REVISAR_CUESTIONARIO as T } from '@/lib/textos'
import type { Question, TeacherQuiz } from '@/lib/types'
import { useMateriasSoloImprimir } from '@/components/docente/use-solo-imprimir'

/** Cuánto tiempo se puede deshacer un «Borrar» antes de que se borre y se guarde. */
export const ESPERA_DE_DESHACER_MS = 6000

/** Cuánto se espera sin cambios para guardar el borrador: una vez por tanda, no una por pregunta. */
export const ESPERA_DEL_BORRADOR_MS = 800

type Modo = 'teorico' | 'practico' | 'mixto'

export type FuenteDeRevision =
  /** Generar ahora. `cuerpo` en null: todo salió del banco, no hay nada que pedirle a la IA. */
  | { tipo: 'generar'; cuerpo: Record<string, unknown> | null; delBanco: Question[]; materia: string; mode: Modo; topics: { id: string; name: string }[]; pedagogyContext?: string; /** CE6 · El nombre del alumno si la tarea se arma para él. */ paraAlumno?: string }
  /** Retomar un borrador ya guardado. */
  | { tipo: 'borrador'; quiz: TeacherQuiz }

export interface RevisionEnVivoProps {
  /**
   * La generación en vivo. Vive en quien abre la pantalla: el pedido se hace ahí, en
   * la acción del usuario (no en un efecto, que en StrictMode se correría dos veces).
   */
  vivo: GeneracionEnVivo
  fuente: FuenteDeRevision
  /** El id de la materia del docente (se resuelve recién cuando llega la primera pregunta). */
  resolverMateria: () => Promise<number>
  /** El pedido de «+ Agregar otra pregunta» (el de generar, o el armado desde el borrador). */
  cuerpoParaAgregar: Record<string, unknown> | null
  alCerrar: () => void
  /** Se creó el borrador (para que Mis cuestionarios lo vea). */
  alCrearBorrador?: (quiz: TeacherQuiz) => void
  /** Cada vez que el servidor confirma un cambio del cuestionario (para que la lista no quede con datos viejos). */
  alCambiar?: (quiz: TeacherQuiz) => void
  /** «Listo: guardar» terminó: el cuestionario ya es de verdad. */
  alGuardar: (quiz: TeacherQuiz) => void
  alBloquear: (bloqueo: CuerpoDeBloqueo) => void
  /** AS5: «Mandar la tarea» (une asignar y compartir: abrían lo mismo). */
  alMandar: (quiz: TeacherQuiz) => void
  alProbar: (quiz: TeacherQuiz) => void
}

/** El cuestionario como lo confirmó el servidor, con `borrador` explícito (false si ya no lo es: la lista lo pisa). */
function aQuiz(fila: Record<string, unknown>): TeacherQuiz {
  const quiz = tareaDesdeFila(fila)
  return { ...quiz, borrador: Boolean(quiz.borrador) }
}

function enVivoDesdeBorrador(quiz: TeacherQuiz): PreguntaEnVivo[] {
  const vistos = new Set<string>()
  return quiz.questions.map((pregunta, indice) => {
    // Un borrador viejo puede traer dos con el mismo id: la repetida toma uno propio (siempre el mismo, para no guardar de más).
    if (pregunta.id && vistos.has(pregunta.id)) {
      const id = `${pregunta.id}-${indice}`
      return { id, indice, pregunta: { ...pregunta, id } }
    }
    if (pregunta.id) vistos.add(pregunta.id)
    return { id: pregunta.id || idDePregunta(), indice, pregunta }
  })
}

/**
 * AM5 · «Primero revisar, después guardar». Conecta la pantalla de revisión con
 * la generación en vivo y con el borrador en la base:
 *
 *  - al llegar la primera pregunta se crea el borrador (POST con borrador: true);
 *  - editar, rehacer, borrar y agregar actualizan el borrador con un PATCH,
 *    juntando los cambios (no uno por pregunta);
 *  - «Listo: guardar» hace PATCH con borrador: false y recién ahí aparecen
 *    asignar, compartir y probar.
 *
 * Sin la migración 058 el POST devuelve `borrador: null`: el cuestionario quedó
 * guardado como listo y la pantalla lo avisa. No se rompe nada.
 */
export function RevisionEnVivo({
  vivo,
  fuente,
  resolverMateria,
  cuerpoParaAgregar,
  alCerrar,
  alCrearBorrador,
  alCambiar,
  alGuardar,
  alBloquear,
  alMandar,
  alProbar,
}: RevisionEnVivoProps) {
  const { toast } = useToast()
  const esVivo = fuente.tipo === 'generar' && fuente.cuerpo !== null
  // BM2k: el nombre sugerido sale de las tareas que el cliente ya tiene (sin consulta nueva). Si la página se recargó en Armar y la
  // lista llega después, el sugerido se recalcula cuando llega («(2)» incluido). El propio borrador no cuenta como repetido.
  const tareasDelCliente = useAppStore((s) => s.teacherQuizzes)
  const [borradorId, setBorradorId] = useState<number | null>(null)
  const [hoy] = useState(() => fechaCompletaAR(new Date()))
  const nombreSugerido = useMemo(
    () =>
      fuente.tipo === 'generar'
        ? nombreSugeridoDeLaTarea(fuente.topics.map((t) => t.name), hoy, tareasDelCliente.filter((q) => q.id !== borradorId).map((q) => q.title), fuente.paraAlumno)
        : '',
    [fuente, hoy, tareasDelCliente, borradorId],
  )
  const nombreSugeridoRef = useUltimo(nombreSugerido)

  // Lo que no se genera (un borrador que se retoma, o todo del banco) vive acá.
  const [local, setLocal] = useState<PreguntaEnVivo[]>(() =>
    fuente.tipo === 'borrador'
      ? enVivoDesdeBorrador(fuente.quiz)
      : fuente.cuerpo === null
        ? fuente.delBanco.map((pregunta, indice) => ({ id: pregunta.id || idDePregunta(), indice, pregunta }))
        : [],
  )

  const preguntas = esVivo ? vivo.preguntas : local
  const estado = esVivo ? vivo.estado : 'listo'
  const total = esVivo ? vivo.total : local.length

  const reemplazar = (id: string, pregunta: Question, opciones?: { sinVerificar?: boolean }) =>
    esVivo
      ? vivo.reemplazar(id, pregunta, opciones)
      : setLocal((l) =>
          l.map((p) => {
            if (p.id !== id) return p
            const { sinVerificar: _viejo, ...resto } = p
            return { ...resto, pregunta, ...(opciones?.sinVerificar ? { sinVerificar: true } : {}) }
          }),
        )
  const quitar = (id: string) => (esVivo ? vivo.quitar(id) : setLocal((l) => l.filter((p) => p.id !== id)))
  const agregar = (pregunta: Question) =>
    esVivo ? vivo.agregar(pregunta) : setLocal((l) => [...l, { id: idDePregunta(), indice: l.reduce((m, p) => Math.max(m, p.indice + 1), 0), pregunta }])

  const preguntasRef = useRef(preguntas)
  const estadoRef = useRef(estado)
  // Los avisos al padre llegan por ref: si cambian de identidad en cada render, `volcar` no tiene que cambiar con ellos
  // (antes eso hacía que el efecto de salida mandara un PATCH en cada render, rompiendo el debounce).
  const alCambiarRef = useRef(alCambiar)
  const alCrearBorradorRef = useRef(alCrearBorrador)
  useLayoutEffect(() => {
    preguntasRef.current = preguntas
    estadoRef.current = estado
    alCambiarRef.current = alCambiar
    alCrearBorradorRef.current = alCrearBorrador
  })

  // «Borrar» se puede deshacer unos segundos: mientras tanto la pregunta no cuenta (no se guarda) pero sigue en pantalla.
  const [borrandoIds, setBorrandoIds] = useState<string[]>([])
  const borrandoRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())
  /** Lo que de verdad es el cuestionario: lo que hay en pantalla menos lo que se está por borrar. */
  const efectivas = useCallback(() => preguntasRef.current.filter((p) => !borrandoRef.current.has(p.id)), [])
  const [foco, setFoco] = useState<{ id: string | null; clave: number } | null>(null)
  const [anuncio, setAnuncio] = useState('')
  const enfocar = (id: string | null) => setFoco((f) => ({ id, clave: (f?.clave ?? 0) + 1 }))

  // Un 402 del plan: se cierra la pantalla y se muestra el muro. L66: solo si esta revisión es la que genera: el hook guarda el 402
  // de un pedido anterior, y una armada solo con el banco no gasta nada.
  const bloqueoLeido = esVivo && vivo.estado === 'error' && vivo.bloqueo ? leerBloqueo(vivo.bloqueo) : null
  const alBloquearRef = useUltimo(alBloquear)
  const alCerrarRef = useUltimo(alCerrar)
  useEffect(() => {
    if (!bloqueoLeido) return
    alBloquearRef.current(bloqueoLeido)
    alCerrarRef.current()
  }, [bloqueoLeido, alBloquearRef, alCerrarRef])

  // ─── El borrador en la base ───────────────────────────────────────────────
  const idRef = useRef<number | null>(fuente.tipo === 'borrador' ? fuente.quiz.id : null)
  const ultimaFirma = useRef<string>(fuente.tipo === 'borrador' ? firmaDeLasPreguntas(enVivoDesdeBorrador(fuente.quiz)) : '')
  /** Lo último que el servidor confirmó (para rehacer sólo sobre una base al día y para avisar a la lista). */
  const guardadasRef = useRef<PreguntaEnVivo[]>(fuente.tipo === 'borrador' ? enVivoDesdeBorrador(fuente.quiz) : [])
  const quizRef = useRef<TeacherQuiz | null>(fuente.tipo === 'borrador' ? fuente.quiz : null)
  const creandoRef = useRef<Promise<void> | null>(null)
  /** El POST del borrador falló: no se reintenta solo, lo pide quien revisa. */
  const falloRef = useRef(false)
  const cadenaRef = useRef<Promise<unknown>>(Promise.resolve())
  /** Lo que respondió el server al último volcado que rechazó (para el aviso de «Listo: guardar»). */
  const errorDelServidorRef = useRef<string | undefined>(undefined)
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [sinBorrador, setSinBorrador] = useState(false)
  const [falloElBorrador, setFalloElBorrador] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [guardado, setGuardado] = useState<TeacherQuiz | null>(null)
  const soloImprimir = useMateriasSoloImprimir(guardado !== null)
  const [rehaciendo, setRehaciendo] = useState<string[]>([])
  const [agregando, setAgregando] = useState(false)
  // BM2f: el nombre de la tarea que escribe quien revisa; vacío = el sugerido.
  const [nombreDeLaTarea, setNombreDeLaTarea] = useState('')

  /** PATCH de las preguntas (y, con `extra`, del cierre). Las llamadas van de a una. */
  const volcar = useCallback((extra?: { borrador: false; title?: string }, alSalir = false): Promise<Record<string, unknown> | null> => {
    if (temporizador.current) clearTimeout(temporizador.current)
    temporizador.current = null
    const ejecutar = async (): Promise<Record<string, unknown> | null> => {
      const id = idRef.current
      if (id === null) return null
      const lista = efectivas()
      const firma = firmaDeLasPreguntas(lista)
      if (!extra && firma === ultimaFirma.current) return {}
      try {
        const cuerpo = JSON.stringify({ questions: lista.map((p) => p.pregunta), strategy: 'in_place', ...(extra ?? {}) })
        const res = await fetch(`/api/teacher/quizzes/${id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: cuerpo,
          // Al salir de la página el pedido tiene que terminar solo (el navegador limita esos cuerpos a 64 KB).
          ...(alSalir && cuerpo.length < 60_000 ? { keepalive: true } : {}),
        })
        const data = (await res.json().catch(() => null)) as Record<string, unknown> | null
        if (!res.ok || !data?.quiz) {
          errorDelServidorRef.current = typeof data?.error === 'string' ? data.error : undefined
          return null
        }
        ultimaFirma.current = firma
        guardadasRef.current = lista
        const confirmado = aQuiz(data.quiz as Record<string, unknown>)
        quizRef.current = confirmado
        alCambiarRef.current?.(confirmado)
        return data
      } catch {
        return null
      }
    }
    // Al irse de la página no se espera la cola: un PATCH anterior que sigue en vuelo puede no terminar nunca,
    // y el último (con todo lo que hay en pantalla) es el que importa.
    if (alSalir) return ejecutar()
    const tarea = cadenaRef.current.then(ejecutar)
    cadenaRef.current = tarea
    return tarea
  }, [efectivas])

  const programar = useCallback(() => {
    if (idRef.current === null) return
    if (firmaDeLasPreguntas(efectivas()) === ultimaFirma.current) return
    if (temporizador.current) clearTimeout(temporizador.current)
    temporizador.current = setTimeout(() => void volcar(), ESPERA_DEL_BORRADOR_MS)
  }, [volcar, efectivas])

  /** Al llegar la primera pregunta: se crea el borrador con lo que haya. */
  const crear = useCallback(async () => {
    if (efectivas().length === 0 || fuente.tipo !== 'generar') return
    try {
      const teacherProgramId = await resolverMateria()
      // Con lo que haya AHORA (mientras se resolvía la materia pudieron llegar más).
      const lista = efectivas()
      const cuerpo = JSON.stringify(
          cuerpoDelBorrador({
            teacherProgramId,
            titulo: nombreSugeridoRef.current,
            materia: fuente.materia,
            mode: fuente.mode,
            topics: fuente.topics,
            questions: lista.map((p) => p.pregunta),
            pedagogyContext: fuente.pedagogyContext,
          }),
        )
      const res = await fetch('/api/teacher/quizzes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: cuerpo,
        // Si se cierra la pestaña justo ahora, que el borrador igual se cree.
        ...(cuerpo.length < 60_000 ? { keepalive: true } : {}),
      })
      const data = (await res.json().catch(() => null)) as Record<string, unknown> | null
      const creado = res.ok ? leerBorradorCreado(data) : null
      if (!creado) {
        falloRef.current = true
        setFalloElBorrador(true)
        return
      }
      idRef.current = creado.id
      setBorradorId(creado.id)
      ultimaFirma.current = firmaDeLasPreguntas(lista)
      guardadasRef.current = lista
      if (!creado.esBorrador) setSinBorrador(true)
      const nuevo = aQuiz((data as { quiz: Record<string, unknown> }).quiz)
      quizRef.current = nuevo
      alCrearBorradorRef.current?.(nuevo)
      // Lo que llegó mientras se creaba.
      programar()
    } catch {
      falloRef.current = true
      setFalloElBorrador(true)
    }
  }, [efectivas, fuente, nombreSugeridoRef, programar, resolverMateria])

  // Con lo que hay en pantalla (los borrados pendientes todavía cuentan): el borrado se guarda recién al vencer el plazo de «Deshacer».
  const firma = firmaDeLasPreguntas(preguntas)
  // `crear` y `programar` cambian de identidad con `fuente` y `resolverMateria`: si fueran dependencias, el efecto correría
  // en cada render y reiniciaría el debounce. Se leen por ref, y el efecto sigue corriendo sólo cuando cambia la firma.
  const crearRef = useUltimo(crear)
  const programarRef = useUltimo(programar)
  const esGenerar = fuente.tipo === 'generar'
  useEffect(() => {
    // Lo que cambie después de guardar también se persiste.
    if (efectivas().length === 0) return
    if (idRef.current === null) {
      if (!creandoRef.current && !falloRef.current && esGenerar) {
        creandoRef.current = crearRef.current().finally(() => {
          creandoRef.current = null
        })
      }
      return
    }
    programarRef.current()
  }, [firma, efectivas, esGenerar, crearRef, programarRef])

  // Al esconder la pestaña o salir, lo pendiente se manda ya.
  useEffect(() => {
    const alOcultar = () => {
      if (document.visibilityState === 'hidden') void volcar(undefined, true)
    }
    const alIrse = () => void volcar(undefined, true)
    document.addEventListener('visibilitychange', alOcultar)
    window.addEventListener('pagehide', alIrse)
    return () => {
      document.removeEventListener('visibilitychange', alOcultar)
      window.removeEventListener('pagehide', alIrse)
      void volcar(undefined, true)
    }
  }, [volcar])

  // L47 (C589): salir por un link de la app corta la generación, con borrador o sin él: se pregunta antes. No usa
  // `useCambiosSinGuardar`, que además frenaría el cierre de la pestaña con el borrador ya guardado.
  const idDeGeneracion = useId()
  useEffect(() => {
    registroDeCambios.marcar(idDeGeneracion, estado === 'generando', 'generando')
    return () => registroDeCambios.marcar(idDeGeneracion, false)
  }, [idDeGeneracion, estado])

  // Generando y todavía sin borrador en la base: cerrar la pestaña pierde lo que llegó. Se avisa.
  useEffect(() => {
    const alIrse = (e: BeforeUnloadEvent) => {
      if (estadoRef.current !== 'generando' || idRef.current !== null) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', alIrse)
    return () => window.removeEventListener('beforeunload', alIrse)
  }, [])

  // Los plazos de «Deshacer» no sobreviven a la pantalla.
  useEffect(() => {
    const plazos = borrandoRef.current
    return () => {
      for (const plazo of plazos.values()) clearTimeout(plazo)
      plazos.clear()
    }
  }, [])

  // ─── Acciones ─────────────────────────────────────────────────────────────
  const rehacer = async (id: string) => {
    setRehaciendo((r) => [...r, id])
    try {
      await creandoRef.current
      const guardadoOk = (await volcar()) !== null
      // Se rehace sobre lo que hay en la base: si esa pregunta no quedó igual allá, no se rehace.
      const actual = efectivas().find((p) => p.id === id)
      const indice = guardadasRef.current.findIndex((p) => p.id === id)
      if (
        !guardadoOk ||
        idRef.current === null ||
        !actual ||
        indice < 0 ||
        stableStringify(guardadasRef.current[indice].pregunta) !== stableStringify(actual.pregunta)
      ) {
        toast({ variant: 'destructive', title: T.noSePudoRehacer })
        return
      }
      const res = await fetch(`/api/teacher/quizzes/${idRef.current}/regenerate-question`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questionIndex: indice }),
      })
      const data = (await res.json().catch(() => ({}))) as { question?: Question; error?: string; sinVerificar?: boolean }
      const frenado = res.status === 402 ? leerBloqueo(data) : null
      if (frenado) {
        alBloquear(frenado)
        return
      }
      if (!res.ok || !data.question) {
        toast({ variant: 'destructive', title: T.noSePudoRehacer, description: data.error })
        return
      }
      // Conserva el id: la generación vuelve a numerar desde «q1» y quedaría repetido.
      reemplazar(id, { ...data.question, id: actual.pregunta.id }, { sinVerificar: data.sinVerificar === true })
      const posicion = preguntasRef.current.findIndex((p) => p.id === id) + 1
      setAnuncio(T.anuncio.rehecha(posicion))
      enfocar(id)
    } catch {
      toast({ variant: 'destructive', title: T.noSePudoRehacer })
    } finally {
      setRehaciendo((r) => r.filter((x) => x !== id))
    }
  }

  const enfocarAlAgregar = useRef(false)
  useEffect(() => {
    if (!enfocarAlAgregar.current) return
    enfocarAlAgregar.current = false
    const ultima = preguntasRef.current.at(-1)
    if (!ultima) return
    setAnuncio(T.anuncio.agregada(preguntasRef.current.length))
    enfocar(ultima.id)
  }, [preguntas.length])

  /** Borrar: la pregunta queda «borrada, deshacer» unos segundos; recién ahí se borra y se guarda. */
  const borrar = (id: string) => {
    const posicion = preguntasRef.current.findIndex((p) => p.id === id) + 1
    setAnuncio(T.anuncio.borrada(posicion))
    const plazo = setTimeout(() => confirmarBorrado(id), ESPERA_DE_DESHACER_MS)
    borrandoRef.current.set(id, plazo)
    setBorrandoIds((ids) => [...ids, id])
  }

  const soltarPlazo = (id: string) => {
    const plazo = borrandoRef.current.get(id)
    if (plazo) clearTimeout(plazo)
    borrandoRef.current.delete(id)
    setBorrandoIds((ids) => ids.filter((x) => x !== id))
  }

  const deshacerBorrado = (id: string) => {
    soltarPlazo(id)
    enfocar(id)
  }

  const confirmarBorrado = (id: string) => {
    const lista = preguntasRef.current
    const donde = lista.findIndex((p) => p.id === id)
    // Si el foco estaba en la tarjeta que desaparece (o se perdió), pasa a la siguiente, o al título.
    const tarjeta = typeof document === 'undefined' ? null : Array.from(document.querySelectorAll<HTMLElement>('[data-pregunta-id]')).find((e) => e.getAttribute('data-pregunta-id') === id)
    const activo = typeof document === 'undefined' ? null : document.activeElement
    const habiaFoco = !activo || activo === document.body || Boolean(tarjeta?.contains(activo))
    const siguiente = lista.slice(donde + 1).find((p) => !borrandoRef.current.has(p.id) || p.id === id)?.id ?? lista.slice(0, donde).reverse().find((p) => !borrandoRef.current.has(p.id))?.id ?? null
    borrandoRef.current.delete(id)
    setBorrandoIds((ids) => ids.filter((x) => x !== id))
    quitar(id)
    if (habiaFoco) enfocar(siguiente === id ? null : siguiente)
  }

  const baseParaAgregar = fuente.tipo === 'generar' && fuente.cuerpo ? fuente.cuerpo : cuerpoParaAgregar
  const agregarUna = async () => {
    const base = baseParaAgregar
    if (!base) return
    setAgregando(true)
    try {
      const res = await fetch('/api/generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpoParaAgregarUna(base, efectivas())),
      })
      const data = (await res.json().catch(() => ({}))) as { questions?: Question[]; error?: string }
      const frenado = res.status === 402 ? leerBloqueo(data) : null
      if (frenado) {
        alBloquear(frenado)
        return
      }
      if (!res.ok || !Array.isArray(data.questions) || data.questions.length === 0) {
        toast({ variant: 'destructive', title: T.noSePudoAgregar, description: data.error })
        return
      }
      enfocarAlAgregar.current = true
      // La generación de una sola vuelve como «q1»: sin un id propio repetiría el de la primera.
      agregar({ ...data.questions[0], id: idDePregunta() })
    } catch {
      // L49 (C600): sin conexión no hay mensaje del servidor: se dice qué hacer.
      toast({ variant: 'destructive', title: T.noSePudoAgregar, description: T.agregarSinConexion })
    } finally {
      setAgregando(false)
    }
  }

  const guardar = async () => {
    setGuardando(true)
    try {
      await creandoRef.current
      errorDelServidorRef.current = undefined
      const nombre = (nombreDeLaTarea.trim() || nombreSugerido).slice(0, 120)
      const data = idRef.current === null ? null : await volcar({ borrador: false, ...(fuente.tipo === 'generar' && nombre ? { title: nombre } : {}) })
      if (!data?.quiz) {
        toast({ variant: 'destructive', title: T.noSePudoGuardar, description: errorDelServidorRef.current })
        return
      }
      for (const id of [...borrandoRef.current.keys()]) confirmarBorrado(id)
      const quiz = { ...aQuiz(data.quiz as Record<string, unknown>), borrador: false }
      quizRef.current = quiz
      setGuardado(quiz)
      alGuardar(quiz)
    } finally {
      setGuardando(false)
    }
  }

  const reintentarBorrador = () => {
    falloRef.current = false
    setFalloElBorrador(false)
    if (!creandoRef.current) {
      creandoRef.current = crear().finally(() => {
        creandoRef.current = null
      })
    }
  }

  const volver = async () => {
    if (esVivo) vivo.cancelar()
    await creandoRef.current
    await volcar()
    // Lo último que se sabe del cuestionario, con las preguntas como están en pantalla.
    if (quizRef.current) {
      const lista = efectivas().map((p) => p.pregunta)
      alCambiarRef.current?.({ ...quizRef.current, questions: lista, questionCount: lista.length })
    }
    alCerrar()
  }

  // BM2k: un solo nombre sugerido (subtítulo, borrador y campo de nombre), el mismo todo el rato.
  const titulo = fuente.tipo === 'borrador' ? fuente.quiz.title : nombreDeLaTarea.trim() || nombreSugerido

  const avisos = [
    ...(sinBorrador ? [T.sinBorrador] : []),
    ...(falloElBorrador ? [T.noSePudoGuardar] : []),
    ...(esVivo ? vivo.avisos : []),
  ]

  return (
    <div className="space-y-3" data-revision-en-vivo>
      <Boton variante="secundario" onClick={() => void volver()}>
        <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
        {T.volver}
      </Boton>
      <RevisarCuestionario
        iaNoDisponible={esVivo && vivo.estado === 'error' && vivo.codigo === 'ia_no_disponible'}
        titulo={titulo}
        total={total}
        estado={estadoDeLaPantalla(estado)}
        preguntas={paraLaPantalla(preguntas)}
        onEditar={reemplazar}
        onRehacer={(id) => void rehacer(id)}
        onBorrar={borrar}
        borrandoIds={borrandoIds}
        onDeshacerBorrar={deshacerBorrado}
        foco={foco}
        anuncio={anuncio}
        onAgregar={baseParaAgregar ? () => void agregarUna() : undefined}
        onCompletarFaltantes={() => void vivo.completarFaltantes()}
        onReintentar={esVivo ? () => void vivo.reintentar() : undefined}
        mensajeDelServidor={esVivo ? vivo.mensajeDelServidor : null}
        reintentarDesde={esVivo ? vivo.reintentarDesde : null}
        onGuardar={() => void guardar()}
        guardando={guardando}
        nombreDeLaTarea={fuente.tipo === 'generar' ? { valor: nombreDeLaTarea, sugerido: nombreSugerido, onCambiar: setNombreDeLaTarea } : undefined}
        bancoMateria={() => resolverMateria().catch(() => null)}
        rehaciendo={rehaciendo}
        agregando={agregando}
        avisos={avisos}
        onReintentarBorrador={falloElBorrador ? reintentarBorrador : undefined}
        despuesDeGuardar={
          guardado
            ? { onMandar: () => alMandar(guardado), onProbar: () => alProbar(guardado), soloImprimir: soloImprimir.has(guardado.teacherProgramId) }
            : undefined
        }
      />
    </div>
  )
}
