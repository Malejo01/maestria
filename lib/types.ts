import type { Grafico } from '@/lib/grafico'
import type { AreaId, Caracter } from './areas'
// Types for MaestrIA Application

export interface Subject {
  id: string
  name: string
  icon: string
  color: string
  units: Unit[]
  progress: number
  source?: 'core' | 'teacher'
  programId?: number
  pedagogyProfile?: PedagogyProfile
  /** O3: nivel y año del programa (en un grupo, mandan sobre el perfil del alumno). */
  nivel?: string | null
  grado?: string | null
}

export interface Unit {
  id: string
  name: string
  topics: Topic[]
}

export interface Topic {
  id: string
  name: string
  group?: string
  completed: boolean
}

/**
 * The set of question types the quiz engine, AI generation, and the Moodle
 * GIFT exporter know how to handle. Adding a new type (essay, matching,
 * ordering...) means: one new variant here, one new Zod schema in
 * generate-quiz, one new case in components/quiz-answer-inputs, one new case
 * in lib/moodle-export.ts's GIFT builder — no other file needs to change.
 */
export type QuestionType = 'multiple_choice' | 'short_answer' | 'true_false' | 'numeric' | 'multiple_response' | 'matching' | 'ordering' | 'gapselect' | 'ddwtos' | 'missing_word' | 'calculated' | 'essay'

/**
 * De dónde salió el texto de esta pregunta.
 *
 * Se distingue por tres consumidores concretos, no por prolijidad:
 *
 *  1. `lib/qa/lint-questions.ts` mide la calidad de lo que GENERA el modelo. Si
 *     el corpus mezcla texto reescrito por un docente, sus hallazgos dejan de
 *     medir al modelo y pasan a medir una mezcla.
 *  2. El loop de calidad de la FASE 3 quiere alimentar `education-context.ts`
 *     con feedback real. "Esta pregunta un docente la tuvo que reescribir" es
 *     la señal más fuerte que existe para eso, y se pierde si no se marca.
 *  3. El docente que vuelve a un cuestionario tres semanas después quiere saber
 *     qué ya revisó.
 *
 * Ausente = generada por IA y nunca tocada. Es lo que vale para todo lo escrito
 * antes de esta distinción, y por eso el campo es opcional en vez de tener un
 * default que obligaría a backfillear `teacher_quizzes.questions`.
 */
export type QuestionOrigin = 'ai' | 'ai_regenerada' | 'editada'

interface BaseQuestion {
  id: string
  topic: string
  topicName: string
  question: string
  explanation: string
  /** Ver QuestionOrigin. Ausente significa 'ai'. */
  origin?: QuestionOrigin
  /** EQE5.2: la docente la marcó «No contar esta pregunta»: no entra en la nota (lib/no-contar.ts). */
  noCuenta?: boolean
  /**
   * Lo que el docente escribió al rechazar la pregunta anterior, cuando pidió
   * regenerarla. Viaja al prompt de esa regeneración para que la nueva no
   * repita el problema, y queda guardado para el loop de calidad.
   *
   * NO se mezcla con `pedagogyContext`: ese campo describe cómo da la materia
   * el docente en general y viaja a TODAS las generaciones. "El enunciado era
   * ambiguo" es sobre una pregunta puntual, y meterlo ahí lo ensuciaría para
   * siempre.
   */
  rejectionNote?: string
  /** Ronda X · X3: el gráfico de una o más funciones (lib/grafico.ts). Opcional en cualquier tipo. */
  grafico?: Grafico
}

export interface MultipleChoiceQuestion extends BaseQuestion {
  type: 'multiple_choice'
  options: string[]
  correctAnswer: number
}

export interface ShortAnswerQuestion extends BaseQuestion {
  type: 'short_answer'
  /** Accepted alternate phrasings; grading is AI-assisted, not exact match. */
  acceptedAnswers: string[]
}

export interface TrueFalseQuestion extends BaseQuestion {
  type: 'true_false'
  correctAnswer: boolean
}

export interface NumericQuestion extends BaseQuestion {
  type: 'numeric'
  correctAnswer: number
  /** Absolute tolerance for correctness; 0/omitted means exact match. */
  tolerance?: number
  /**
   * K2: la respuesta es una fracción (`3/4`), no su decimal. Opcional: las
   * preguntas guardadas antes no lo tienen y se corrigen como siempre. Ver
   * `lib/fraccion.ts`.
   */
  fraccion?: { numerador: number; denominador: number }
  /** K2: sólo vale la fracción irreducible (`6/8` está mal si pide `3/4`). */
  exigeIrreducible?: boolean
  /** K2: el enunciado admite el número mixto (`1 1/2`). */
  admiteMixto?: boolean
  /**
   * L3: 'factorizacion' — se responde con el producto de primos (`2^2·3·5`) y
   * `correctAnswer` es el número (60). Sin `forma`, una consigna que pide
   * factorizar también se corrige así (lib/factorizacion.ts).
   */
  forma?: 'factorizacion'
}

/**
 * Ronda T · F2: opción múltiple con VARIAS correctas (en Moodle, multichoice
 * con `single = false`). Se corrige todo o nada: vale si marcó exactamente
 * las correctas.
 */
export interface MultipleResponseQuestion extends BaseQuestion {
  type: 'multiple_response'
  options: string[]
  /** Índices 0-based de las correctas (dos o más). */
  correctAnswers: number[]
}

/**
 * Ronda T · F3: emparejamiento (Moodle `matching`). A cada elemento de la
 * izquierda le corresponde uno de la derecha; los distractores son respuestas
 * de más, que no van con ninguno. Todo o nada.
 */
export interface MatchingQuestion extends BaseQuestion {
  type: 'matching'
  pairs: { left: string; right: string }[]
  /** Respuestas de más (opcional). */
  distractors?: string[]
}

/**
 * Ronda T · F5: completar los huecos de un texto. `gapselect` (Moodle
 * "seleccionar la palabra faltante"): una lista en cada hueco; `ddwtos`
 * (Moodle "arrastrar y soltar en el texto"): un banco de palabras.
 *
 * `question` es la consigna; `text` lleva los huecos [[1]], [[2]]…, cada uno
 * una sola vez; `choices` empieza con la palabra correcta de cada hueco, en
 * orden ([[1]] → choices[0]), y sigue con los distractores. Todo o nada.
 */
export interface GapsQuestion extends BaseQuestion {
  type: 'gapselect' | 'ddwtos'
  text: string
  choices: string[]
}

/**
 * Ronda T · F6: la palabra faltante (el "missing word" de GIFT): una oración
 * con UN hueco [[1]] y opciones, como una opción múltiple.
 */
export interface MissingWordQuestion extends BaseQuestion {
  type: 'missing_word'
  text: string
  options: string[]
  correctAnswer: number
}

/** Ronda T · F7: un comodín de la calculada y su rango. */
export interface CalculatedVariable {
  name: string
  min: number
  max: number
  decimals: number
}

/**
 * Ronda T · F7: calculada (Moodle `calculated`). `plantilla` lleva los
 * comodines {a}, {b}…; `question` es la misma con los valores sorteados al
 * generarla (lo que lee el alumno), y `correctAnswer` sale de `formula` con
 * esos valores (lib/calculada.ts). `tolerance` es relativa (0.01 = 1 %).
 */
export interface CalculatedQuestion extends BaseQuestion {
  type: 'calculated'
  plantilla: string
  formula: string
  variables: CalculatedVariable[]
  valores: Record<string, number>
  correctAnswer: number
  tolerance: number
}

/** Ronda T · F4: ordenamiento (Moodle `ordering`). `items` va en el orden correcto. Todo o nada. */
export interface OrderingQuestion extends BaseQuestion {
  type: 'ordering'
  items: string[]
}

/**
 * Ronda W · W5: respuesta larga (ensayo). El único tipo que no se corrige
 * solo: la IA sugiere, con la rúbrica (3 a 5 criterios), y el docente
 * confirma. Mientras tanto, el alumno ve "En corrección" (lib/ensayo.ts).
 */
export interface EssayQuestion extends BaseQuestion {
  type: 'essay'
  rubrica: { criterio: string }[]
}

export type Question =
  | MultipleChoiceQuestion
  | ShortAnswerQuestion
  | TrueFalseQuestion
  | NumericQuestion
  | MultipleResponseQuestion
  | MatchingQuestion
  | OrderingQuestion
  | GapsQuestion
  | MissingWordQuestion
  | CalculatedQuestion
  | EssayQuestion

export interface QuizConfig {
  subject: string
  subjectName: string
  /** EQE5.5: el área del programa del grupo, si se tiene (decide la coma o el punto decimal). */
  area?: string
  nivel?: string
  grado?: string
  difficulty?: 'basico' | 'intermedio' | 'avanzado'
  topics: { id: string; name: string }[]
  mode: 'teorico' | 'practico' | 'mixto'
  questionCount: number
  pedagogyContext?: string
  previewOnly?: boolean
  /** EQF5 · «Probarlo yo»: la docente hace su propio cuestionario. Se corrige como siempre, pero no deja nada guardado. */
  pruebaDocente?: boolean
  misconceptionContext?: string
  /** Types to request from generate-quiz. Omit for multiple_choice-only (default, unchanged behavior). */
  questionTypes?: QuestionType[]
  /** Set when the quiz is being run inside an aula, so the attempt is attributed to it. */
  classroomId?: number
  /** Set only for an assigned cuestionario; enforces the deadline and attempt cap. */
  assignmentId?: number
  /** AS3: el tipo de la tarea ('tarea' | 'diagnostico'); un diagnóstico no da pistas. */
  tipo?: 'tarea' | 'diagnostico'
  /** AS3: el servidor dice que la 063 corrió, o sea que la tarea puede dar pistas. */
  pistasEnTareas?: boolean
  /**
   * M1/M6: el cuestionario guardado del docente del que salen las preguntas,
   * si sale de uno. Lo usan la clave del borrador local y el contexto del
   * botón de reportar. Ausente en la práctica libre (preguntas generadas).
   */
  teacherQuizId?: number
  /** M1: cuándo vence la tarea, para descartar un borrador de una tarea vencida. */
  dueAt?: string | null
  /** M6: el título del cuestionario, para "Sobre la pregunta 3 de «…»" al reportar. */
  quizTitle?: string
  /**
   * J5: cuándo ve el alumno si acertó. `inmediata` (lo de siempre): después de
   * cada respuesta, con la explicación. `al_final`: de corrido, sin devolución,
   * y todo junto en la pantalla de resultados. El diagnóstico usa `al_final`:
   * si ve la explicación de un tema, la siguiente pregunta de ese tema ya no
   * mide lo que sabía.
   */
  devolucion?: 'inmediata' | 'al_final'
  /**
   * AL0: las preguntas de esta tarea llegaron SIN la respuesta correcta. El
   * motor las corrige en el servidor (POST /api/student/assignments/[id]/corregir)
   * y save-result vuelve a corregir el intento entero con las de la base.
   */
  correccionEnServidor?: boolean
  /** EQC6.2: de quién es la tarea abierta, según el servidor. Solo para mandarlo en sus pedidos; no se muestra ni se exporta. */
  duenio?: string
  /**
   * P4: la práctica extra reservada de la que salen estas preguntas. Viaja a
   * save-result para que el intento quede como "Práctica extra" de la tarea
   * (y no como un intento de la tarea).
   */
  practicaExtraId?: number
  /** P4: la tarea de la que es práctica extra; deja "Practicar otra vez" a mano al terminarla. */
  practicaDeTarea?: number
  /**
   * Ronda T · E1: un cuestionario del modo autodidacta (diagnóstico, práctica
   * del día o simulacro) de una materia personal. Al terminar, el resultado se
   * guarda tema por tema para el plan hasta el examen.
   */
  autodidacta?: {
    programId: number
    tipo: 'diagnostico' | 'practica' | 'simulacro'
    /** BV5c: el instituto de la materia cuando quien practica es un invitado del portal (el resultado ofrece «Elegir otra materia»). */
    portal?: { slug: string; nombre: string }
    /**
     * CQ1 (D2): el cobro firmado del diagnóstico. El servidor lo emite al generar; el navegador solo lo devuelve
     * (a `/uso` con la primera respuesta, y a `resultados`). No decide ningún monto.
     */
    cobro?: { emitidoEn: number; firma: string }
  }
  /** Ronda T · E1: el simulacro cronometrado. Al llegar a 0, termina solo. */
  limiteMinutos?: number
}

interface BaseAnswer {
  questionId: string
  /** EQE5.2: su pregunta no cuenta en la nota (lo pone la corrección del servidor). */
  noCuenta?: boolean
  questionText: string
  isCorrect: boolean
  topic: string
  topicName: string
  explanation: string
  /**
   * Tercer estado, además de correcta e incorrecta: **no se pudo corregir**.
   *
   * Ausente o `'graded'` significa que la corrección corrió y `isCorrect` vale.
   * `'ungraded'` significa que no corrió — hoy sólo pasa en `short_answer`,
   * cuando `/api/quiz/grade-short-answer` no contesta. En ese caso `isCorrect`
   * queda en `false` por el tipo, pero **no significa incorrecta**: significa
   * "no sabemos", y ningún cálculo de nota puede leerlo como un error.
   *
   * Es opcional a propósito. Los otros tres tipos de pregunta se corrigen en el
   * proceso y nunca quedan sin calificar, y las respuestas ya guardadas no
   * traen el campo — las dos cosas se leen como `'graded'`, que es lo que eran.
   *
   * NO leer este campo a mano: usar `countsAsCorrect` / `countsAsIncorrect` de
   * `lib/answer-grading.ts`. El bug original fue exactamente un `!a.isCorrect`
   * suelto contando como error algo que nadie había corregido.
   */
  gradingStatus?: 'graded' | 'ungraded'
  /** EQE2.1: cuánto suma, de 0 a 1, cuando no es entero o nada. Sin él, `isCorrect` (`puntajeDe`). */
  puntaje?: number
  /**
   * AL0: lo que eligió el alumno, tal como lo mandó al servidor (sobre la
   * pregunta que se le entregó). save-result corrige con esto, no con
   * `isCorrect`. Sólo en las tareas.
   */
  seleccionServidor?: unknown
  /** AL0: el veredicto firmado de la IA para una respuesta corta (lib/veredicto-corta.ts). */
  veredicto?: string
}

export interface MultipleChoiceAnswer extends BaseAnswer {
  type: 'multiple_choice'
  options: string[]
  selectedAnswer: number
  correctAnswer: number
}

export interface ShortAnswerAnswer extends BaseAnswer {
  type: 'short_answer'
  selectedText: string
  acceptedAnswers: string[]
  /** BO3: lo que corrigió la IA (con su motivo, si quedó guardado). Ausente si la resolvió la corrección local. */
  correccionIa?: { isCorrect: boolean; feedback: string | null; parcial?: true }
}

export interface TrueFalseAnswer extends BaseAnswer {
  type: 'true_false'
  selectedAnswer: boolean
  correctAnswer: boolean
}

export interface NumericAnswer extends BaseAnswer {
  type: 'numeric'
  selectedValue: number
  correctAnswer: number
  tolerance?: number
  /** K2: lo que escribió el alumno (`6/8`), para mostrarlo y para el error. */
  selectedText?: string
  fraccion?: { numerador: number; denominador: number }
  exigeIrreducible?: boolean
  /** L3: si se corrigió como factorización (también las guardadas sin `forma`). */
  forma?: 'factorizacion'
}

export interface MultipleResponseAnswer extends BaseAnswer {
  type: 'multiple_response'
  options: string[]
  selectedAnswers: number[]
  correctAnswers: number[]
}

export interface MatchingAnswer extends BaseAnswer {
  type: 'matching'
  pairs: { left: string; right: string }[]
  /** Lo elegido para cada elemento de la izquierda, en el mismo orden (null: sin elegir). */
  selectedRights: (string | null)[]
}

export interface GapsAnswer extends BaseAnswer {
  type: 'gapselect' | 'ddwtos'
  text: string
  choices: string[]
  /** Lo puesto en cada hueco: el índice en `choices` (null: vacío). */
  selectedChoices: (number | null)[]
}

export interface MissingWordAnswer extends BaseAnswer {
  type: 'missing_word'
  text: string
  options: string[]
  selectedAnswer: number
  correctAnswer: number
}

export interface CalculatedAnswer extends BaseAnswer {
  type: 'calculated'
  formula: string
  valores: Record<string, number>
  correctAnswer: number
  tolerance: number
  selectedValue: number
  /** Lo que escribió el alumno. */
  selectedText?: string
}

export interface OrderingAnswer extends BaseAnswer {
  type: 'ordering'
  /** En el orden correcto. */
  items: string[]
  /** Los índices de `items` en el orden que dejó el alumno. */
  selectedOrder: number[]
}

/** W5: el texto del alumno. Queda sin calificar hasta que el docente confirme la corrección. */
export interface EssayAnswer extends BaseAnswer {
  type: 'essay'
  selectedText: string
  rubrica: { criterio: string }[]
}

export type Answer =
  | MultipleChoiceAnswer
  | ShortAnswerAnswer
  | TrueFalseAnswer
  | NumericAnswer
  | MultipleResponseAnswer
  | MatchingAnswer
  | OrderingAnswer
  | GapsAnswer
  | MissingWordAnswer
  | CalculatedAnswer
  | EssayAnswer

/**
 * EQC1.10 · Lo que save-result guardó de una tarea (nunca de un diagnóstico), para que los resultados no digan otra cosa.
 * `preguntas`: cómo quedó cada una que el navegador mandó sin calificar o que quedó distinta. Nunca lleva la respuesta correcta.
 * `quitada`: el docente la sacó de la tarea mientras se rendía; no contó ni a favor ni en contra.
 * `no-cuenta` (EQE5.2): la docente decidió que esa pregunta no cuenta en la nota.
 */
export interface CorreccionDelServidor {
  nota: number
  correctas: number
  total: number
  sinCalificar: number
  preguntas: Record<string, 'bien' | 'mal' | 'sin-calificar' | 'quitada' | 'no-cuenta'>
}

export interface QuizResult {
  /**
   * Nota de 0 a 10 sobre las respuestas **corregidas**. Las que quedaron sin
   * calificar no entran ni en el numerador ni en el denominador, así que un
   * cuestionario de 10 con 2 sin calificar se puntúa sobre 8.
   */
  score: number
  /** Preguntas del cuestionario. NO es el denominador de `score`. */
  total: number
  percentage: number
  incorrectTopics: string[]
  answers: Answer[]
  correctAnswers: Answer[]
  incorrectAnswers: Answer[]
  /**
   * Las que no se pudieron corregir. Si viene con elementos, `score` está
   * calculado sobre menos preguntas que `total` y hay que decírselo al alumno.
   */
  ungradedAnswers: Answer[]
}

export interface StudentTip {
  id?: number
  userId?: string
  subject: string
  topicId: string
  topicName: string
  misconceptionType: string
  tip: string
  resolved?: boolean
  createdAt?: string
}

export interface UserProgress {
  streak: number
  lastAttemptDate: string | null
  weakPoints: WeakPoint[]
  subjectProgress: Record<string, number>
  subjectAverages: Record<string, number>
  subjectAttemptCounts: Record<string, number>
  usedQuestionIds: string[]
  tips?: StudentTip[]
}

export interface WeakPoint {
  topic: string
  topicName: string
  subject: string
  count: number
  misconceptionType?: string
  lastTip?: string
  nivel?: string
  grado?: string
  /** EQC6.5 · Solo en lo que guarda el aparato: de quién es. Sin dueño (guardado antes) no se sube a ninguna cuenta. */
  duenio?: string
}

export interface QuizAttempt {
  id: string
  subject: string
  mode: string
  topics: string[]
  total_questions: number
  /** AK: ausentes en un diagnóstico (`diagnostico: true`): el servidor no le manda al alumno cómo le fue. */
  correct_answers?: number
  /** EQB34.2 · Con `correct_answers` da las calificadas (las que esperan corrección no están en ninguna de las dos). */
  incorrect_answers?: number
  score?: number
  diagnostico?: boolean
  /** BJ7: intento de una materia de «Me preparo solo»: viene sin `score` ni `passed`, sólo la cuenta de aciertos. */
  autodidacta?: boolean
  /** BX5: la tarea de grupo de la que sale el intento. `null` = práctica libre (simulacro, revancha, /probar…): sin nota. Ausente = se trata como tarea. */
  assignment_id?: number | null
  /** EQC1.9 · El nombre de la tarea (`null` si no es de una). Ausente = quien lo pidió no lo trae (el repaso de un intento suelto). */
  title?: string | null
  /** EQC1.9 · El intento fue de una tarea que ya no está. */
  tarea_quitada?: boolean
  completed_at: string
}

export interface TopicMastery {
  subject: string
  topic_id: string
  topic_name: string
  /** Mejor nota (0 a 10) en ese tema, con las respuestas de ese tema (AU6a: no la del intento entero). */
  max_score: number
  attempts_count: number
  last_attempt_at: string
}

/**
 * Agregado por (materia, modo) sobre **todos** los intentos del alumno, tal
 * como lo devuelve GET /api/quiz/history. Alimenta las tarjetas de resumen de
 * /history.
 *
 * Existe porque la lista de intentos de esa respuesta tiene `LIMIT 20` y las
 * tarjetas se calculaban sobre esas 20 filas: un promedio que dice ser de todo
 * el historial y es de los últimos 20 miente igual que uno sin materia.
 *
 * `graded` es `correct_answers + incorrect_answers`, NO `total_questions`:
 * desde la migración 021 las respuestas sin calificar quedan fuera del
 * numerador y del denominador. Sumar las dos columnas es exactamente "sobre
 * cuántas se pudo corregir", que es el denominador honesto para un promedio
 * agregado.
 */
export interface SubjectModeTotals {
  subject: string
  mode: 'teorico' | 'practico' | 'mixto'
  attempts: number
  correct: number
  graded: number
  /** EQB40.1b · Respuestas sin corregir que pueden cambiar la nota de esa tarea; solo si hay. */
  porCorregir?: number
  /**
   * AK3 · `true`: son intentos de tareas (`assignment_id` no nulo, sin diagnósticos),
   * que llevan nota. Ausente o `false`: práctica. Nunca se promedian juntos.
   */
  deTarea?: boolean
}

/** AK3 · El mejor intento de una tarea (sin diagnósticos): de cada tarea cuenta sólo ése para la nota. */
export interface MejorDeTarea {
  subject: string
  mode: 'teorico' | 'practico' | 'mixto'
  correct: number
  graded: number
  /** EQE2.1: la nota guardada del intento (`score`): con puntajes parciales no sale de los aciertos. */
  nota?: number
  /** EQB40.1b · Respuestas sin corregir que pueden cambiar la nota de esa tarea; solo si hay. */
  porCorregir?: number
}

/**
 * Un tema pendiente de reforzar, de `student_misconceptions` (migración 009).
 *
 * Es dato de la base, a diferencia del `weakPoints` del store de Zustand, que
 * vive en localStorage y no sobrevive a un cambio de dispositivo.
 */
export interface ReinforceTopic {
  subject: string
  topicId: string
}

/**
 * Shape returned by /api/quiz/attempt/[id] (a saved quiz_answers row).
 * question_type defaults to 'multiple_choice' for rows written before
 * migration 013. For multiple_choice, options/selected_answer/correct_answer
 * are populated (legacy columns, still written for backward-compat reads);
 * for any other type, answer_payload carries the type-specific fields
 * (see lib/types.ts QuestionType doc comment for the shape per type).
 */
export interface AttemptAnswer {
  id: string
  question_id: string
  question_text: string
  question_type: QuestionType
  options?: string[]
  selected_answer?: number
  correct_answer?: number
  answer_payload?: Record<string, unknown> | null
  /** `null`: nadie la calificó todavía (migración 021). */
  is_correct: boolean | null
  explanation: string
  topic_name: string
}

export type UserRole = 'ALUMNO' | 'DOCENTE'

/**
 * Educational levels the curriculum table is keyed by. Declared here (and
 * re-exported from lib/nivel-options for the UI) so server code can use it
 * without pulling the icon components that file imports into the bundle.
 */
export type Nivel = 'Primario' | 'Secundario' | 'Superior'

export interface PedagogyProfile {
  level: string
  degree: string
  academicYear: string
  complexity: string
  assessmentStyle: 'teorico' | 'practico' | 'mixto'
  methodology: string
  /**
   * Ronda T · A2: el área de conocimiento de la materia (lib/areas.ts). Se
   * detecta al leer el programa (la IA, o `inferirArea` de respaldo) y se
   * guarda acá, sin migración. Programas viejos: se completa la primera vez
   * que el docente los abre o los edita (lib/area-del-programa.ts).
   */
  area?: AreaId
  /** 0 a 1. Con menos de 0,6 la interfaz dice "Nos parece que es…". */
  areaConfianza?: number
  /** Quién la decidió: la IA al leer, la inferencia por palabras, o el docente. */
  areaOrigen?: 'ia' | 'inferida' | 'manual'
}

/**
 * Where a topic inside a teacher's program came from. 'curriculum' means the
 * teacher picked it out of the official `curriculum` table (sourceEje keeps the
 * eje it belonged to, so the UI can show provenance and avoid offering it
 * twice); 'custom' means they typed it. Omitted on programs created before the
 * subject wizard existed — treat a missing origin as 'custom'.
 */
export type ProgramTopicOrigin = 'curriculum' | 'custom'

export interface ProgramTopic {
  id: string
  name: string
  origin?: ProgramTopicOrigin
  sourceEje?: string
}

export interface ProgramUnit {
  id: string
  name: string
  topics: ProgramTopic[]
  /** Ronda T · A2: el carácter detectado de la unidad (lib/areas.ts). */
  caracter?: Caracter
  /** Ronda T · A3: el que eligió el docente a mano. Manda sobre `caracter`. */
  caracterManual?: Caracter
}

/** Which flow built the program. Drives copy and the "completá los datos" nudge. */
export type ProgramCreatedFrom = 'upload' | 'curriculum' | 'manual'

export interface TeacherProgram {
  id: number
  userId: string
  subjectName: string
  iconName: SubjectIconName
  colorName: SubjectColorName
  pedagogyProfile: PedagogyProfile
  units: ProgramUnit[]
  sourceFileName: string | null
  createdAt: string
  /** Null on programs created before migration 014 — the wizard asks for it on edit. */
  nivel: Nivel | null
  grado: string | null
  jurisdiccion: string | null
  createdFrom: ProgramCreatedFrom
}

export type SubjectIconName =
  | 'book-open'
  | 'calculator'
  | 'sigma'
  | 'chart-line'
  | 'flask-conical'
  | 'atom'
  | 'ruler'
  | 'landmark'
  | 'pie-chart'
  | 'target'

export type SubjectColorName =
  | 'teal'
  | 'blue'
  | 'orange'
  | 'green'
  | 'red'
  | 'indigo'
  | 'amber'
  | 'cyan'
  | 'emerald'
  | 'pink'

export type TeacherQuizStatus = 'saved' | 'pending_share'

export interface TeacherQuiz {
  id: number
  userId: string
  teacherProgramId: number
  title: string
  subjectName: string
  mode: 'teorico' | 'practico' | 'mixto'
  status: TeacherQuizStatus
  selectedTopics: { id: string; name: string; /** L14-a · La tarea se armó con preguntas del Banco sin elegir tema: no se le pide nada a la IA. */ delBancoSinElegir?: true }[]
  questionCount: number
  questions: Question[]
  pedagogyContext?: string
  createdAt: string
  updatedAt: string
  /** L1: 'diagnostico' para los cuestionarios de un diagnóstico (J4). Sin la 027, 'tarea'. */
  tipo?: 'tarea' | 'diagnostico'
  /** AM5: borrador sin «Listo: guardar» (058). No se asigna ni se comparte. Sin la 058, nunca. */
  borrador?: boolean
  /** CG6: a qué grupos se mandó (lo suma `GET /api/teacher/quizzes`). Sin el dato, undefined: no se afirma nada. */
  mandadas?: { classroomId: number; grupo: string; hasta: string | null; alumnos: number | null; desde: string | null }[]
}

export interface TeacherProgramFilters {
  name: string
  level: string
  degree: string
  mode: '' | 'teorico' | 'practico' | 'mixto'
  createdAfter: string
}

export interface UserProfile {
  id: string
  email: string
  displayName: string
  role: UserRole
  nivel?: string
  grado?: string
}

// ─── Aulas (Docente ↔ Alumnos) ───────────────────────────────────────────────

export type ClassroomStatus = 'open' | 'closed'

/** One aula = one teacher program, reachable by its join code. */
export interface Classroom {
  id: number
  teacherProgramId: number
  name: string
  joinCode: string
  status: ClassroomStatus
  subjectName: string
  nivel: Nivel | null
  grado: string | null
  memberCount: number
  assignmentCount: number
  createdAt: string
}

/** The scheduling fields an assignment state is computed from. */
export interface ClassroomAssignmentWindow {
  opensAt: string | null
  dueAt: string | null
  maxAttempts: number | null
}

export interface ClassroomAssignment extends ClassroomAssignmentWindow {
  id: number
  teacherQuizId: number
  title: string
  mode: 'teorico' | 'practico' | 'mixto'
  questionCount: number
  createdAt: string
  /** AD1: 'diagnostico' si el cuestionario es un diagnóstico (sin la 027 no viene: es una tarea). */
  tipo?: 'tarea' | 'diagnostico'
}

export type AssignmentState = 'disponible' | 'programada' | 'vencida' | 'sin_intentos' | 'cerrada'

/** An assignment as one particular student sees it. */
export interface StudentAssignment extends ClassroomAssignment {
  state: AssignmentState
  attemptsUsed: number
  bestScore: number | null
  /** EQB36.1 · Hizo intentos y ninguno tiene respuestas calificadas todavía: no hay nota que mostrar. */
  sinCalificar?: boolean
  /** EQB39.2 · Hay nota y todavía faltan corregir respuestas: cuántas. */
  porCorregir?: number
  /** AU6c · El último intento del propio alumno (para «Ver cómo me fue»); null sin intentos y siempre en un diagnóstico. */
  ultimoIntentoId?: string | null
  /** EQD4.3 · Cuándo fue el último intento, y los ids de todos los propios (no en un diagnóstico). */
  ultimoIntentoEl?: string
  intentosIds?: string[]
}

/** Everything the student needs to practise inside an aula. */
export interface StudentClassroom {
  id: number
  name: string
  status: ClassroomStatus
  teacherName: string
  /** EQB33.3 · Cómo da clases quien da la materia, si lo dijo: la pantalla dice «curso» o «materia» donde el resto dice «grupo». */
  modalidadDocente?: 'curso' | 'particular'
  subjectName: string
  nivel: Nivel | null
  grado: string | null
  iconName: SubjectIconName
  colorName: SubjectColorName
  teacherProgramId: number
  units: ProgramUnit[]
  /** AK1: el temario de la práctica sin nota (los temas que el docente abrió; todo el temario si no eligió). */
  unidadesDePractica?: ProgramUnit[]
  /** AE3: la materia todavía no tiene programa; el alumno ve «Tu profe está preparando tu material». */
  programaPendiente: boolean
  pedagogyProfile?: PedagogyProfile
  assignments: StudentAssignment[]
  joinedAt: string
}
