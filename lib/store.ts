'use client'

import { create } from 'zustand'
import { siguienteRacha } from '@/lib/racha'
import { persist } from 'zustand/middleware'
import { normalizeQuestions } from './normalize-questions'
import { conIdsUnicos } from './ids-de-preguntas'
import { viewerIdConocido } from './viewer-cliente'
import { aprueba, countsAsCorrect, countsAsIncorrect, isGraded, scoreOutOfTen, tallyAnswers } from './cuenta-de-respuestas'
import type {
  UserProgress,
  QuizConfig,
  QuizResult,
  Question,
  Answer,
  TeacherProgram,
  TeacherProgramFilters,
  TeacherQuiz,
  UserProfile,
  UserRole,
} from './types'

/**
 * EQC15.5 · Las preguntas como las usa el motor. Las respuestas van por id, y «Repasar hoy» junta las de varias tareas,
 * donde «q1» se repite: la segunda pasa a «q1-2» (el repaso reconoce la pregunta por su enunciado, no por el id).
 */
const paraRendir = (preguntas: Question[]) => conIdsUnicos(normalizeQuestions(preguntas))

/** EQC6.6 · En un aparato del aula los temas de quien no vuelve se juntan: quedan los más nuevos. */
export const MAX_DEBILES_GUARDADOS = 200

/** EQC6.5 · Cómo se nombra un tema de «A reforzar» guardado en el aparato. */
type ClaveDeDebil = { topic: string; duenio?: string }

interface AppState {
  // User Progress
  userProgress: UserProgress
  userProfile: UserProfile | null
  teacherPrograms: TeacherProgram[]
  /**
   * P5: cuántas materias tiene el docente, sin filtros. null hasta que el
   * panel las lee: la barra no esconde "+ Alumno" por algo que no sabe.
   */
  materiasDelDocente: number | null
  setMateriasDelDocente: (n: number | null) => void
  /** AE2: si la 051 corrió (lo informa Mis alumnos al leer). false hasta saberlo. */
  hayLa051DelDocente: boolean
  setHayLa051DelDocente: (hay: boolean) => void
  teacherQuizzes: TeacherQuiz[]
  teacherProgramFilters: TeacherProgramFilters
  teacherSection: 'materias' | 'crear' | 'cuestionarios' | 'aulas'
  /** CE2 · Se está armando la tarea para este alumno (llegó desde su ficha). Al mandarla, el diálogo lo deja elegido. Sin persistir. */
  tareaParaAlumno: { userId: string; nombre: string; materiaId: number } | null
  setTareaParaAlumno: (para: { userId: string; nombre: string; materiaId: number } | null) => void
  
  // Current Quiz State
  currentQuiz: {
    config: QuizConfig | null
    questions: Question[]
    currentIndex: number
    answers: Answer[]
    startedAt: string | null
    /**
     * CC1: cuántas preguntas se esperan cuando llegan por stream (viene de `inicio`).
     * Sin valor, el cuestionario está completo: el total son las que hay.
     */
    totalEsperado?: number
    /** CC1: se retomó desde un borrador guardado a mitad del stream: cuántas se esperaban entonces (el aviso «Se guardaron N de M»). */
    retomadoDe?: number
    /** CC1: abrió con la primera pregunta de un stream (para avisar «Llegaron N de M» si terminó con menos). Las que llegan completas, no. */
    vinoPorStream?: boolean
    /** CD5: cuántas se pidieron al abrir por stream. A diferencia de `totalEsperado`, no se borra al terminar: el resultado dice «Llegaron N de M». */
    pedidas?: number
    /** CC1: desde cuándo está pausado el reloj del simulacro esperando la siguiente pregunta (ms). El borrador corre el inicio esa espera. */
    pausadoDesde?: number
  }
  
  // UI State
  activeView: 'dashboard' | 'selector' | 'quiz' | 'results' | 'loading'
  selectedSubject: string | null
  selectedTopics: { id: string; name: string }[]
  
  // Actions
  setActiveView: (view: 'dashboard' | 'selector' | 'quiz' | 'results' | 'loading') => void
  setSelectedSubject: (subject: string | null) => void
  toggleTopic: (topicId: string, topicName: string) => void
  clearSelectedTopics: () => void
  startQuiz: (config: QuizConfig, questions: Question[], opciones?: { totalEsperado?: number; alAbandonar?: () => void }) => void
  /**
   * CC1: suma las preguntas que llegan por stream. `config` es la del cuestionario que las pidió: si ya no es el
   * abierto (salió, empezó otro) o ya terminó, no suma y devuelve false (quien lee el stream puede cortarlo).
   */
  agregarPreguntas: (config: QuizConfig, preguntas: Question[]) => boolean
  /** CC1: cierra el total (en `fin` o si el stream se cortó). Sin `total`, son las que llegaron. */
  ajustarTotal: (config: QuizConfig, total?: number) => void
  startQuizPreview: (config: QuizConfig, questions: Question[]) => void
  /** M1: vuelve a abrir un cuestionario donde quedó (borrador local). */
  retomarQuiz: (quiz: { config: QuizConfig; questions: Question[]; answers: Answer[]; currentIndex: number; startedAt: string | null; retomadoDe?: number; pedidas?: number }) => void
  answerQuestion: (answer: Answer) => void
  nextQuestion: () => void
  previousQuestion: () => void
  finishQuiz: () => QuizResult
  updateStreak: (passed: boolean) => void
  /** O4: la racha que dice la base (manda sobre la del navegador). */
  setStreak: (racha: number) => void
  updateSubjectAverage: (subject: string, score: number) => void
  addWeakPoint: (topic: string, topicName: string, subject: string, nivel?: string, grado?: string, misconceptionType?: string, duenio?: string) => void
  restarWeakPoint: (topic: string, duenio?: string) => void
  removeWeakPoint: (topic: string, duenio?: string) => void
  addUsedQuestionIds: (ids: string[]) => void
  resetQuiz: () => void
  getUsedQuestionIds: () => string[]
  updateQuestions: (questions: Question[]) => void
  setUserProfile: (profile: UserProfile | null) => void
  setUserRole: (role: UserRole) => void
  setTeacherPrograms: (programs: TeacherProgram[]) => void
  /** EQC6.6 · Lo que no tiene dueño no va a salir nunca del aparato. */
  descartarSinDuenio: () => void
  /** EQC6.5 · Lo que ya entró a la base sale del aparato. */
  quitarDebiles: (enviados: ClaveDeDebil[]) => void
  /** EQC6.6 · Entra otra persona en el aparato: queda solo lo que sin subir tiene dueño. */
  olvidarAQuienEstaba: () => void
  addTeacherProgram: (program: TeacherProgram) => void
  updateTeacherProgram: (programId: number, updates: Partial<TeacherProgram>) => void
  removeTeacherProgram: (programId: number) => void
  setTeacherQuizzes: (quizzes: TeacherQuiz[]) => void
  addTeacherQuiz: (quiz: TeacherQuiz) => void
  updateTeacherQuiz: (quizId: number, updates: Partial<TeacherQuiz>) => void
  removeTeacherQuiz: (quizId: number) => void
  setTeacherProgramFilters: (filters: Partial<TeacherProgramFilters>) => void
  setTeacherSection: (section: 'materias' | 'crear' | 'cuestionarios' | 'aulas') => void
}

const initialProgress: UserProgress = {
  streak: 0,
  lastAttemptDate: null,
  weakPoints: [],
  subjectProgress: {},
  subjectAverages: {},
  subjectAttemptCounts: {},
  usedQuestionIds: []
}

const initialTeacherProgramFilters: TeacherProgramFilters = {
  name: '',
  level: '',
  degree: '',
  mode: '',
  createdAfter: '',
}

/**
 * CC1: cortar la lectura del stream del cuestionario abierto. Se llama al salir, al terminar, al empezar otro o al
 * reiniciar: el fetch se aborta de inmediato, sin esperar a la próxima pregunta.
 */
let alAbandonarLaLectura: (() => void) | null = null
function abandonarLaLectura() {
  const f = alAbandonarLaLectura
  alAbandonarLaLectura = null
  f?.()
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      userProgress: initialProgress,
      userProfile: null,
      teacherPrograms: [],
      materiasDelDocente: null,
      setMateriasDelDocente: (n) => set({ materiasDelDocente: n }),
      hayLa051DelDocente: false,
      setHayLa051DelDocente: (hay) => set({ hayLa051DelDocente: hay }),
      teacherQuizzes: [],
      teacherProgramFilters: initialTeacherProgramFilters,
      teacherSection: 'materias',
      tareaParaAlumno: null,
      setTareaParaAlumno: (para) => set({ tareaParaAlumno: para }),
      
      currentQuiz: {
        config: null,
        questions: [],
        currentIndex: 0,
        answers: [],
        startedAt: null
      },
      
      activeView: 'dashboard',
      selectedSubject: null,
      selectedTopics: [],
      
      setActiveView: (view) => {
        if (view !== 'quiz') abandonarLaLectura()
        set({ activeView: view })
      },
      
      setSelectedSubject: (subject) => {
        const state = get()
        // Only clear topics if changing to a different subject
        if (state.selectedSubject !== subject) {
          set({ 
            selectedSubject: subject,
            selectedTopics: []
          })
        } else {
          set({ selectedSubject: subject })
        }
      },
      
      toggleTopic: (topicId, topicName) => set((state) => {
        const exists = state.selectedTopics.find(t => t.id === topicId)
        if (exists) {
          return { selectedTopics: state.selectedTopics.filter(t => t.id !== topicId) }
        }
        return { selectedTopics: [...state.selectedTopics, { id: topicId, name: topicName }] }
      }),
      
      clearSelectedTopics: () => set({ selectedTopics: [] }),
      
      startQuiz: (config, questions, opciones) => {
        abandonarLaLectura()
        alAbandonarLaLectura = opciones?.alAbandonar ?? null
        set({
        currentQuiz: {
          config,
          questions: paraRendir(questions),
          currentIndex: 0,
          answers: [],
          startedAt: new Date().toISOString(),
          ...(opciones?.totalEsperado && opciones.totalEsperado > questions.length ? { totalEsperado: opciones.totalEsperado } : {}),
          ...(opciones?.totalEsperado !== undefined ? { vinoPorStream: true, pedidas: opciones.totalEsperado } : {}),
        },
        activeView: 'quiz'
        })
      },

      agregarPreguntas: (config, preguntas) => {
        const { currentQuiz, activeView } = get()
        if (currentQuiz.config !== config || activeView !== 'quiz') return false
        const yaEstan = new Set(currentQuiz.questions.map((q) => q.id))
        const nuevas = normalizeQuestions(preguntas).filter((q) => !yaEstan.has(q.id))
        if (nuevas.length === 0) return true
        set({ currentQuiz: { ...currentQuiz, questions: [...currentQuiz.questions, ...nuevas] } })
        return true
      },

      ajustarTotal: (config, total) => {
        const { currentQuiz } = get()
        if (currentQuiz.config !== config) return
        // El stream terminó (fin o corte): ya no hay nada que abortar.
        alAbandonarLaLectura = null
        const llegadas = currentQuiz.questions.length
        const nuevo = Math.max(llegadas, Math.floor(total ?? llegadas))
        // Con todas a la vista no hace falta recordar el total: queda como un cuestionario completo.
        const { totalEsperado: _anterior, ...resto } = currentQuiz
        void _anterior
        set({ currentQuiz: nuevo > llegadas ? { ...resto, totalEsperado: nuevo } : resto })
      },

      retomarQuiz: ({ config, questions, answers, currentIndex, startedAt, retomadoDe, pedidas }) => {
        abandonarLaLectura()
        set({
        currentQuiz: {
          config,
          questions: paraRendir(questions),
          currentIndex,
          answers,
          startedAt: startedAt ?? new Date().toISOString(),
          ...(retomadoDe && retomadoDe > questions.length ? { retomadoDe } : {}),
          // CD5: un borrador viejo sin `pedidas` usa lo que se esperaba al guardarlo.
          ...((pedidas ?? retomadoDe) ? { pedidas: pedidas ?? retomadoDe } : {}),
        },
        activeView: 'quiz'
        })
      },

      startQuizPreview: (config, questions) => {
        abandonarLaLectura()
        set({
        currentQuiz: {
          config: { ...config, previewOnly: true },
          questions: paraRendir(questions),
          currentIndex: 0,
          answers: [],
          startedAt: null
        },
        activeView: 'quiz'
        })
      },
      
      // Reemplaza si la pregunta ya tenía respuesta, en vez de apilar otra.
      // Antes siempre agregaba, lo que alcanzaba mientras cada pregunta se
      // contestaba una sola vez; con el reintento de corrección de respuesta
      // corta dejó de ser cierto, y una segunda fila para la misma pregunta
      // inflaría el total y contaría dos veces en la nota.
      answerQuestion: (answer) => set((state) => {
        const previous = state.currentQuiz.answers
        const index = previous.findIndex((a) => a.questionId === answer.questionId)
        const answers = index === -1
          ? [...previous, answer]
          : previous.map((a, i) => (i === index ? answer : a))

        return { currentQuiz: { ...state.currentQuiz, answers } }
      }),
      
      nextQuestion: () => set((state) => ({
        currentQuiz: {
          ...state.currentQuiz,
          currentIndex: state.currentQuiz.currentIndex + 1
        }
      })),

      previousQuestion: () => set((state) => ({
        currentQuiz: {
          ...state.currentQuiz,
          currentIndex: Math.max(0, state.currentQuiz.currentIndex - 1)
        }
      })),
      
      finishQuiz: () => {
        const state = get()
        const { answers, questions, config } = state.currentQuiz
        // Las sin calificar no son errores: salen del numerador Y del
        // denominador. Antes esto era `!a.isCorrect`, que le cobraba al alumno
        // cada falla de la API de corrección. Ver lib/answer-grading.ts.
        const correctAnswers = answers.filter(countsAsCorrect)
        const incorrectAnswers = answers.filter(countsAsIncorrect)
        const ungradedAnswers = answers.filter(a => !isGraded(a))
        const tally = tallyAnswers(answers)
        const correct = tally.correct
        const total = questions.length
        // `null` sólo si NADA se pudo corregir. El 0 de fallback existe para no
        // romper la firma de QuizResult; quien muestre el resultado tiene que
        // mirar `ungraded` antes de tratarlo como una nota real.
        const score = scoreOutOfTen(tally) ?? 0

        const incorrectTopics = [...new Set(incorrectAnswers.map(a => a.topic))]

        // Update streak
        const passed = aprueba(score)
        // AL0: una tarea sin devolución (diagnóstico) no le dice al navegador
        // cómo le fue: todo queda sin calificar y no hay nada que sumar ni cortar.
        // La vista previa del docente tampoco mueve nada.
        const sinNadaCorregido = Boolean(config?.previewOnly || config?.pruebaDocente) || (Boolean(config?.correccionEnServidor) && tally.graded === 0)
        if (!sinNadaCorregido) get().updateStreak(passed)

        // Add weak points for incorrect answers
        if (config) {
          if (!sinNadaCorregido) get().updateSubjectAverage(config.subject, score)

          // Sólo los errores confirmados alimentan los puntos débiles: un tema
          // que no se pudo corregir no es evidencia de que el alumno falle ahí.
          // EQC1.3: va el nombre de la materia («Matemática»), no el id interno (`classroom-12`): esto pasa a la base y se lee en «Mi progreso».
          // El repaso general mezcla materias y no dice de cuál es cada pregunta: sus errores ya están en su materia.
          if (!config.previewOnly && !config.pruebaDocente && config.subject !== 'repaso') {
            incorrectAnswers.forEach(a => {
              get().addWeakPoint(a.topic, a.topicName, config.subjectName || config.subject, config.nivel, config.grado, undefined, config.duenio)
            })
          }
        }

        // Store used question IDs
        get().addUsedQuestionIds(questions.map(q => q.id))

        return {
          score,
          total,
          percentage: tally.graded === 0 ? 0 : (correct / tally.graded) * 100,
          incorrectTopics,
          answers,
          correctAnswers,
          incorrectAnswers,
          ungradedAnswers
        }
      },
      
      updateStreak: (passed) => set((state) => ({
        userProgress: {
          ...state.userProgress,
          streak: siguienteRacha(state.userProgress.streak, passed),
          lastAttemptDate: new Date().toISOString()
        }
      })),

      setStreak: (racha) => set((state) => ({
        userProgress: { ...state.userProgress, streak: Math.max(0, Math.floor(racha)) },
      })),

      updateSubjectAverage: (subject, score) => set((state) => {
        const currentAverages = state.userProgress.subjectAverages ?? initialProgress.subjectAverages
        const currentAttempts = state.userProgress.subjectAttemptCounts ?? initialProgress.subjectAttemptCounts
        const previousAttempts = currentAttempts[subject] ?? 0
        const previousAverage = currentAverages[subject] ?? 0
        const nextAttempts = previousAttempts + 1
        const nextAverage = Number((((previousAverage * previousAttempts) + score) / nextAttempts).toFixed(2))

        return {
          userProgress: {
            ...state.userProgress,
            subjectAverages: {
              ...currentAverages,
              [subject]: nextAverage
            },
            subjectAttemptCounts: {
              ...currentAttempts,
              [subject]: nextAttempts
            }
          }
        }
      }),
      
      // EQC6.5: el aparato puede ser de dos. El mismo tema de dos personas son dos renglones.
      addWeakPoint: (topic, topicName, subject, nivel, grado, misconceptionType, duenio = viewerIdConocido() ?? undefined) => set((state) => {
        const esEl = (wp: { topic: string; duenio?: string }) => wp.topic === topic && wp.duenio === duenio
        const existing = state.userProgress.weakPoints.find(esEl)
        if (existing) {
          return {
            userProgress: {
              ...state.userProgress,
              weakPoints: state.userProgress.weakPoints.map(wp =>
                esEl(wp) ? {
                  ...wp,
                  // El nombre de ahora manda: el guardado puede ser un id interno de una versión anterior (EQC1.3).
                  subject,
                  count: wp.count + 1,
                  nivel: nivel || wp.nivel,
                  grado: grado || wp.grado,
                  misconceptionType: misconceptionType || wp.misconceptionType
                } : wp
              )
            }
          }
        }
        return {
          userProgress: {
            ...state.userProgress,
            weakPoints: [...state.userProgress.weakPoints, { topic, topicName, subject, count: 1, nivel, grado, misconceptionType, ...(duenio ? { duenio } : {}) }].slice(-MAX_DEBILES_GUARDADOS)
          }
        }
      }),
      
      // EQC1.13: deshace un `addWeakPoint` (el docente sacó esa pregunta antes de que se guardara el intento).
      restarWeakPoint: (topic, duenio = viewerIdConocido() ?? undefined) => set((state) => ({
        userProgress: {
          ...state.userProgress,
          weakPoints: state.userProgress.weakPoints.flatMap(wp => (wp.topic !== topic || wp.duenio !== duenio ? [wp] : wp.count > 1 ? [{ ...wp, count: wp.count - 1 }] : []))
        }
      })),
      
      removeWeakPoint: (topic, duenio = viewerIdConocido() ?? undefined) => set((state) => ({
        userProgress: {
          ...state.userProgress,
          weakPoints: state.userProgress.weakPoints.filter(wp => (wp.topic !== topic && wp.topicName !== topic) || Boolean(wp.duenio && wp.duenio !== duenio))
        }
      })),
      
      descartarSinDuenio: () => set((state) => ({
        userProgress: { ...state.userProgress, weakPoints: state.userProgress.weakPoints.filter(wp => wp.duenio) }
      })),

      quitarDebiles: (enviados) => set((state) => ({
        userProgress: {
          ...state.userProgress,
          weakPoints: state.userProgress.weakPoints.filter(wp => !enviados.some(e => e.topic === wp.topic && e.duenio === wp.duenio))
        }
      })),

      olvidarAQuienEstaba: () => set((state) => ({
        userProgress: { ...initialProgress, weakPoints: state.userProgress.weakPoints.filter(wp => wp.duenio) }
      })),

      addUsedQuestionIds: (ids) => set((state) => ({
        userProgress: {
          ...state.userProgress,
          usedQuestionIds: [...new Set([...state.userProgress.usedQuestionIds, ...ids])]
        }
      })),
      
      getUsedQuestionIds: () => get().userProgress.usedQuestionIds,
      
      resetQuiz: () => {
        abandonarLaLectura()
        set({
          currentQuiz: {
            config: null,
            questions: [],
            currentIndex: 0,
            answers: [],
            startedAt: null
          },
          activeView: 'dashboard',
          selectedSubject: null,
          selectedTopics: []
        })
      },
      
      updateQuestions: (questions) => set((state) => ({
        currentQuiz: {
          ...state.currentQuiz,
          questions
        }
      })),

      setUserProfile: (profile) => set({ userProfile: profile }),

      setUserRole: (role) => set((state) => ({
        userProfile: state.userProfile
          ? { ...state.userProfile, role }
          : {
              id: '',
              email: '',
              displayName: '',
              role,
            },
      })),

      setTeacherPrograms: (programs) => set({ teacherPrograms: programs }),


      addTeacherProgram: (program) => set((state) => ({
        teacherPrograms: [program, ...state.teacherPrograms],
        materiasDelDocente: state.materiasDelDocente === null ? null : state.materiasDelDocente + 1,
      })),

      updateTeacherProgram: (programId, updates) => set((state) => ({
        teacherPrograms: state.teacherPrograms.map((program) =>
          program.id === programId ? { ...program, ...updates } : program
        ),
      })),

      removeTeacherProgram: (programId) => set((state) => ({
        teacherPrograms: state.teacherPrograms.filter((program) => program.id !== programId),
        materiasDelDocente: state.materiasDelDocente === null ? null : Math.max(0, state.materiasDelDocente - 1),
        teacherQuizzes: state.teacherQuizzes.filter((quiz) => quiz.teacherProgramId !== programId),
      })),

      setTeacherQuizzes: (quizzes) => set({ teacherQuizzes: quizzes }),

      addTeacherQuiz: (quiz) => set((state) => ({
        teacherQuizzes: [quiz, ...state.teacherQuizzes],
      })),

      updateTeacherQuiz: (quizId, updates) => set((state) => ({
        teacherQuizzes: state.teacherQuizzes.map((quiz) =>
          quiz.id === quizId ? { ...quiz, ...updates } : quiz
        ),
      })),

      removeTeacherQuiz: (quizId) => set((state) => ({
        teacherQuizzes: state.teacherQuizzes.filter((quiz) => quiz.id !== quizId),
      })),

      setTeacherProgramFilters: (filters) => set((state) => ({
        teacherProgramFilters: {
          ...state.teacherProgramFilters,
          ...filters,
        },
      })),

      setTeacherSection: (section) => set({ teacherSection: section }),
    }),
    {
      name: 'maestria-storage',
      partialize: (state) => ({ 
        userProgress: state.userProgress 
      }), // Solo persistir el progreso del usuario, NO el quiz actual
    }
  )
)
