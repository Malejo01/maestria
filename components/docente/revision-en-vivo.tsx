'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { RevisarCuestionario } from '@/components/docente/revisar-cuestionario'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import type { GeneracionEnVivo } from '@/hooks/use-generar-en-vivo'
import { useToast } from '@/hooks/use-toast'
import type { PreguntaEnVivo } from '@/lib/generacion-en-vivo'
import { leerBloqueo, type CuerpoDeBloqueo } from '@/lib/planes'
import {
  cuerpoDelBorrador,
  estadoDeLaPantalla,
  firmaDeLasPreguntas,
  leerBorradorCreado,
  paraLaPantalla,
  cuerpoParaAgregarUna,
  tituloDelCuestionario,
} from '@/lib/revision-en-vivo'
import { stableStringify } from '@/lib/stable-json'
import { idDePregunta } from '@/lib/stream-generacion'
import { tareaDesdeFila } from '@/lib/tarea-docente'
import { REVISAR_CUESTIONARIO as T } from '@/lib/textos'
import type { Question, TeacherQuiz } from '@/lib/types'

/** Cuánto se espera sin cambios para guardar el borrador: una vez por tanda, no una por pregunta. */
export const ESPERA_DEL_BORRADOR_MS = 800

type Modo = 'teorico' | 'practico' | 'mixto'

export type FuenteDeRevision =
  /** Generar ahora. `cuerpo` en null: todo salió del banco, no hay nada que pedirle a la IA. */
  | { tipo: 'generar'; cuerpo: Record<string, unknown> | null; delBanco: Question[]; materia: string; mode: Modo; topics: { id: string; name: string }[]; pedagogyContext?: string }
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
  alAsignar: (quiz: TeacherQuiz) => void
  alCompartir: (quiz: TeacherQuiz) => void
  alProbar: (quiz: TeacherQuiz) => void
}

/** El cuestionario como lo confirmó el servidor, con `borrador` explícito (false si ya no lo es: la lista lo pisa). */
function aQuiz(fila: Record<string, unknown>): TeacherQuiz {
  const quiz = tareaDesdeFila(fila)
  return { ...quiz, borrador: Boolean(quiz.borrador) }
}

function enVivoDesdeBorrador(quiz: TeacherQuiz): PreguntaEnVivo[] {
  return quiz.questions.map((pregunta, indice) => ({ id: pregunta.id || idDePregunta(), indice, pregunta }))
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
  alAsignar,
  alCompartir,
  alProbar,
}: RevisionEnVivoProps) {
  const { toast } = useToast()
  const esVivo = fuente.tipo === 'generar' && fuente.cuerpo !== null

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

  const reemplazar = (id: string, pregunta: Question) =>
    esVivo ? vivo.reemplazar(id, pregunta) : setLocal((l) => l.map((p) => (p.id === id ? { ...p, pregunta } : p)))
  const quitar = (id: string) => (esVivo ? vivo.quitar(id) : setLocal((l) => l.filter((p) => p.id !== id)))
  const agregar = (pregunta: Question) =>
    esVivo ? vivo.agregar(pregunta) : setLocal((l) => [...l, { id: idDePregunta(), indice: l.reduce((m, p) => Math.max(m, p.indice + 1), 0), pregunta }])

  const preguntasRef = useRef(preguntas)
  useLayoutEffect(() => {
    preguntasRef.current = preguntas
  }, [preguntas])

  // Un 402 del plan: se cierra la pantalla y se muestra el muro.
  const bloqueoLeido = vivo.estado === 'error' && vivo.bloqueo ? leerBloqueo(vivo.bloqueo) : null
  useEffect(() => {
    if (!bloqueoLeido) return
    alBloquear(bloqueoLeido)
    alCerrar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bloqueoLeido])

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
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [sinBorrador, setSinBorrador] = useState(false)
  const [falloElBorrador, setFalloElBorrador] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [guardado, setGuardado] = useState<TeacherQuiz | null>(null)
  const [rehaciendo, setRehaciendo] = useState<string[]>([])
  const [agregando, setAgregando] = useState(false)

  /** PATCH de las preguntas (y, con `extra`, del cierre). Las llamadas van de a una. */
  const volcar = useCallback((extra?: { borrador: false }, alSalir = false): Promise<Record<string, unknown> | null> => {
    if (temporizador.current) clearTimeout(temporizador.current)
    temporizador.current = null
    const tarea = cadenaRef.current.then(async () => {
      const id = idRef.current
      if (id === null) return null
      const lista = preguntasRef.current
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
        if (!res.ok || !data?.quiz) return null
        ultimaFirma.current = firma
        guardadasRef.current = lista
        const confirmado = aQuiz(data.quiz as Record<string, unknown>)
        quizRef.current = confirmado
        alCambiar?.(confirmado)
        return data
      } catch {
        return null
      }
    })
    cadenaRef.current = tarea
    return tarea as Promise<Record<string, unknown> | null>
  }, [alCambiar])

  const programar = useCallback(() => {
    if (idRef.current === null) return
    if (firmaDeLasPreguntas(preguntasRef.current) === ultimaFirma.current) return
    if (temporizador.current) clearTimeout(temporizador.current)
    temporizador.current = setTimeout(() => void volcar(), ESPERA_DEL_BORRADOR_MS)
  }, [volcar])

  /** Al llegar la primera pregunta: se crea el borrador con lo que haya. */
  const crear = useCallback(async () => {
    const lista = preguntasRef.current
    if (lista.length === 0 || fuente.tipo !== 'generar') return
    try {
      const teacherProgramId = await resolverMateria()
      const res = await fetch('/api/teacher/quizzes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          cuerpoDelBorrador({
            teacherProgramId,
            titulo: tituloDelCuestionario(fuente.materia, fuente.mode, new Date().toLocaleDateString('es-AR')),
            materia: fuente.materia,
            mode: fuente.mode,
            topics: fuente.topics,
            questions: lista.map((p) => p.pregunta),
            pedagogyContext: fuente.pedagogyContext,
          }),
        ),
      })
      const data = (await res.json().catch(() => null)) as Record<string, unknown> | null
      const creado = res.ok ? leerBorradorCreado(data) : null
      if (!creado) {
        falloRef.current = true
        setFalloElBorrador(true)
        return
      }
      idRef.current = creado.id
      ultimaFirma.current = firmaDeLasPreguntas(lista)
      guardadasRef.current = lista
      if (!creado.esBorrador) setSinBorrador(true)
      const nuevo = aQuiz((data as { quiz: Record<string, unknown> }).quiz)
      quizRef.current = nuevo
      alCrearBorrador?.(nuevo)
      // Lo que llegó mientras se creaba.
      programar()
    } catch {
      falloRef.current = true
      setFalloElBorrador(true)
    }
  }, [alCrearBorrador, fuente, programar, resolverMateria])

  const firma = firmaDeLasPreguntas(preguntas)
  useEffect(() => {
    // Lo que cambie después de guardar también se persiste.
    if (preguntasRef.current.length === 0) return
    if (idRef.current === null) {
      if (!creandoRef.current && !falloRef.current && fuente.tipo === 'generar') {
        creandoRef.current = crear().finally(() => {
          creandoRef.current = null
        })
      }
      return
    }
    programar()
    // Sólo cuando cambian las preguntas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma])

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

  // ─── Acciones ─────────────────────────────────────────────────────────────
  const rehacer = async (id: string) => {
    setRehaciendo((r) => [...r, id])
    try {
      await creandoRef.current
      const guardadoOk = (await volcar()) !== null
      // Se rehace sobre lo que hay en la base: si esa pregunta no quedó igual allá, no se rehace.
      const actual = preguntasRef.current.find((p) => p.id === id)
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
      const data = (await res.json().catch(() => ({}))) as { question?: Question; error?: string }
      const frenado = res.status === 402 ? leerBloqueo(data) : null
      if (frenado) {
        alBloquear(frenado)
        return
      }
      if (!res.ok || !data.question) {
        toast({ variant: 'destructive', title: T.noSePudoRehacer, description: data.error })
        return
      }
      reemplazar(id, data.question)
    } catch {
      toast({ variant: 'destructive', title: T.noSePudoRehacer })
    } finally {
      setRehaciendo((r) => r.filter((x) => x !== id))
    }
  }

  const agregarUna = async () => {
    const base = fuente.tipo === 'generar' && fuente.cuerpo ? fuente.cuerpo : cuerpoParaAgregar
    if (!base) return
    setAgregando(true)
    try {
      const res = await fetch('/api/generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpoParaAgregarUna(base, preguntasRef.current)),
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
      agregar(data.questions[0])
    } catch {
      toast({ variant: 'destructive', title: T.noSePudoAgregar })
    } finally {
      setAgregando(false)
    }
  }

  const guardar = async () => {
    setGuardando(true)
    try {
      await creandoRef.current
      const data = idRef.current === null ? null : await volcar({ borrador: false })
      if (!data?.quiz) {
        toast({ variant: 'destructive', title: T.noSePudoGuardar })
        return
      }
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
      const lista = preguntasRef.current.map((p) => p.pregunta)
      alCambiar?.({ ...quizRef.current, questions: lista, questionCount: lista.length })
    }
    alCerrar()
  }

  const titulo =
    fuente.tipo === 'borrador'
      ? fuente.quiz.title
      : tituloDelCuestionario(fuente.materia, fuente.mode, new Date().toLocaleDateString('es-AR'))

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
        titulo={titulo}
        total={total}
        estado={estadoDeLaPantalla(estado)}
        preguntas={paraLaPantalla(preguntas)}
        onEditar={reemplazar}
        onRehacer={(id) => void rehacer(id)}
        onBorrar={quitar}
        onAgregar={() => void agregarUna()}
        onCompletarFaltantes={() => void vivo.completarFaltantes()}
        onGuardar={() => void guardar()}
        guardando={guardando}
        rehaciendo={rehaciendo}
        agregando={agregando}
        avisos={avisos}
        onReintentarBorrador={falloElBorrador ? reintentarBorrador : undefined}
        despuesDeGuardar={
          guardado
            ? { onAsignar: () => alAsignar(guardado), onCompartir: () => alCompartir(guardado), onProbar: () => alProbar(guardado) }
            : undefined
        }
      />
    </div>
  )
}
