/**
 * EQB0.1 · Sembrado de STAGING para el recorrido docente del equipo B.
 *
 *   npx tsx scripts/seed-staging-eqb.ts --env=staging            (borra lo suyo y lo vuelve a crear)
 *   npx tsx scripts/seed-staging-eqb.ts --env=staging --borrar   (solo borra)
 *
 * Crea datos ficticios (todo con `eqb-` / «EQB», emails `@staging.invalid`):
 *   - Laura (`eqb-laura-1`, curso): materia, grupo con 24 alumnos (12 con cuenta y 12 invitados), tres tareas
 *     (vencida, abierta, programada), una tarea por aprobar («Revisá y aprobá»), cortas por revisar, práctica
 *     por tema, errores frecuentes y 8 preguntas en el Banco.
 *   - Mónica (`eqb-monica-2`, particular): materia, 4 alumnos, 2 tareas individuales y una tercera con 2 preguntas
 *     de tipo incoherente (aparece «Corregir 2 preguntas») con intentos, cortas por
 *     revisar y 8 preguntas en el Banco.
 *
 * SE NIEGA A CORRER fuera de staging. Idempotente: borra SOLO lo suyo (ids `eqb-alumno-*`, `eqb-laura-1`,
 * `eqb-monica-2` y lo que cuelga de ellas) y no toca `eqb-monica-1` ni nada que no sea suyo.
 * Lo que depende de una migración (057 reveladas, 061 Banco, 052 destinatarios, 070 motivo de la IA) se salta
 * con un aviso si la tabla o columna no existe.
 */
import { resolveDbTarget } from './lib/db-target'
import { huellaDePregunta } from '../lib/banco-huella'
import { preguntasMarcadas } from '../lib/corregir-tipos'

const DIA = 86_400_000
const LAURA = 'eqb-laura-1'
const MONICA = 'eqb-monica-2'
const PREFIJO_ALUMNOS = 'eqb-alumno-'
const NOTA_APRUEBA = 6
/** EQB38.1 · Solo letras y números que acepta el alta (lib/classrooms.ts): sin I, O, 0 ni 1. */
export const CODIGOS_DEL_SEED = { laura: 'EQBLA2', monica: 'EQBMN2' } as const

type Fila = Record<string, unknown>
type Pregunta = Record<string, unknown>

// ─── Helpers puros ───────────────────────────────────────────────────────────

/** Un número «al azar» pero siempre el mismo para el mismo par (así dos corridas dejan lo mismo). */
export function azar(a: number, b: number): number {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453
  return x - Math.floor(x)
}

export function haceDias(n: number): string {
  return new Date(Date.now() - n * DIA).toISOString()
}

export function esDeEqb(id: string): boolean {
  return id === LAURA || id === MONICA || id.startsWith(PREFIJO_ALUMNOS)
}

const NOMBRES = [
  'Tomás', 'Valentina', 'Mateo', 'Sofía', 'Benjamín', 'Martina', 'Lucas', 'Camila', 'Joaquín', 'Julieta', 'Franco', 'Agustina',
  'Santiago', 'Lucía', 'Nicolás', 'Abril', 'Bautista', 'Emma', 'Thiago', 'Renata', 'Ian', 'Delfina', 'Facundo', 'Olivia',
]
export const nombreDelAlumno = (i: number) => `${NOMBRES[i % NOMBRES.length]} Prueba EQB`
export const idDelAlumno = (i: number) => `${PREFIJO_ALUMNOS}${String(i + 1).padStart(2, '0')}`

// ─── Preguntas ───────────────────────────────────────────────────────────────

function opcionMultiple(id: string, tema: { id: string; name: string }, texto: string, opciones: string[], correcta: number, explicacion: string): Pregunta {
  return { id, type: 'multiple_choice', topic: tema.id, topicName: tema.name, question: texto, options: opciones, correctAnswer: correcta, explanation: explicacion }
}
function verdaderoFalso(id: string, tema: { id: string; name: string }, texto: string, correcta: boolean, explicacion: string): Pregunta {
  return { id, type: 'true_false', topic: tema.id, topicName: tema.name, question: texto, correctAnswer: correcta, explanation: explicacion }
}
function corta(id: string, tema: { id: string; name: string }, texto: string, aceptadas: string[], explicacion: string): Pregunta {
  return { id, type: 'short_answer', topic: tema.id, topicName: tema.name, question: texto, acceptedAnswers: aceptadas, explanation: explicacion }
}

type Tema = { id: string; name: string }

/** La selección que se fija en `respuestas_reveladas` (057), con la forma de la app (`{ type, value }`). */
export function seleccionDelSeed(p: { type?: unknown }, value: number | string) {
  return { type: String(p.type), value }
}

const RUBRICA = [{ criterio: 'Explica el procedimiento paso a paso' }, { criterio: 'Usa el vocabulario del tema' }, { criterio: 'Llega a una conclusión justificada' }]
function ensayo(id: string, tema: Tema, texto: string, guia: string): Pregunta {
  return { id, type: 'essay', topic: tema.id, topicName: tema.name, question: texto, rubrica: RUBRICA, explanation: guia }
}

function preguntasDeLaura(temas: Tema[]) {
  const [t1, t2, t3, t4, t5, t6, t7, t8] = temas
  const tarea1 = [
    opcionMultiple('eqb-l1-1', t1, 'EQB: ¿Cuánto vale x en 2x + 6 = 14?', ['2', '4', '6', '8'], 1, '2x = 8, entonces x = 4.'),
    opcionMultiple('eqb-l1-2', t1, 'EQB: ¿Cuánto vale x en 3x - 5 = 10?', ['3', '4', '5', '15'], 2, '3x = 15, entonces x = 5.'),
    opcionMultiple('eqb-l1-3', t2, 'EQB: ¿Cuál es el resultado de (-3) · (-4)?', ['-12', '-7', '7', '12'], 3, 'Signos iguales dan positivo: 12.'),
    opcionMultiple('eqb-l1-4', t2, 'EQB: ¿Cuál es el resultado de 5 - (-2)?', ['3', '7', '-3', '-7'], 1, 'Restar un negativo es sumar: 7.'),
    corta('eqb-l1-5', t1, 'EQB: Explicá con tus palabras qué es despejar una incógnita.', ['dejar la incógnita sola', 'aislar la incógnita'], 'Despejar es dejar la incógnita sola de un lado de la igualdad.'),
    corta('eqb-l1-6', t2, 'EQB: ¿Por qué un número negativo por otro negativo da positivo?', ['signos iguales dan positivo', 'menos por menos es más'], 'Porque la regla de los signos dice que signos iguales dan positivo.'),
    ensayo('eqb-l1-7', t1, 'EQB: Resolvé 3x + 4 = 19 y explicá cada paso que hacés, diciendo por qué lo hacés.', 'Restar 4 de los dos lados, dividir por 3 y verificar: x = 5.'),
  ]
  const tarea2 = [
    opcionMultiple('eqb-l2-1', t3, 'EQB: ¿Cuál de estas es una función lineal?', ['y = x²', 'y = 2x + 1', 'y = 1/x', 'y = √x'], 1, 'Una función lineal tiene la forma y = mx + b.'),
    opcionMultiple('eqb-l2-2', t3, 'EQB: ¿Cuál es la pendiente de y = 3x - 2?', ['-2', '2', '3', '-3'], 2, 'La pendiente es el coeficiente de x: 3.'),
    opcionMultiple('eqb-l2-3', t4, 'EQB: ¿Dónde corta al eje y la recta y = 4x + 7?', ['en 4', 'en 7', 'en -7', 'en 0'], 1, 'La ordenada al origen es 7.'),
    corta('eqb-l2-4', t3, 'EQB: ¿Qué significa que la pendiente sea negativa?', ['la recta baja', 'decrece', 'la función decrece'], 'Con pendiente negativa la recta baja de izquierda a derecha.'),
    corta('eqb-l2-5', t4, 'EQB: ¿Qué es la ordenada al origen?', ['donde corta al eje y', 'el valor de y cuando x es 0'], 'Es el valor de y cuando x vale 0, donde la recta corta el eje y.'),
  ]
  const tarea3 = [
    opcionMultiple('eqb-l3-1', t5, 'EQB: Si 3 cuadernos cuestan $90, ¿cuánto cuestan 5?', ['$120', '$150', '$180', '$270'], 1, 'Cada uno cuesta $30: 5 · 30 = 150.'),
    opcionMultiple('eqb-l3-2', t5, 'EQB: ¿Qué porcentaje es 15 de 60?', ['15 %', '20 %', '25 %', '40 %'], 2, '15 / 60 = 0,25.'),
    opcionMultiple('eqb-l3-3', t6, 'EQB: ¿Cuánto es el 10 % de 350?', ['3,5', '35', '70', '3500'], 1, 'El 10 % es la décima parte: 35.'),
    opcionMultiple('eqb-l3-4', t6, 'EQB: ¿Cuánto es el 50 % de 90?', ['9', '45', '50', '180'], 1, 'La mitad de 90 es 45.'),
  ]
  const porAprobar = [
    opcionMultiple('eqb-l4-1', t7, 'EQB: ¿Cuántos grados suman los ángulos interiores de un triángulo?', ['90', '180', '270', '360'], 1, 'Siempre suman 180°.'),
    opcionMultiple('eqb-l4-2', t7, 'EQB: ¿Cuál es el área de un rectángulo de 4 por 6?', ['10', '20', '24', '48'], 2, 'Base por altura: 24.'),
    opcionMultiple('eqb-l4-3', t8, 'EQB: ¿Cuál es el perímetro de un cuadrado de lado 5?', ['10', '15', '20', '25'], 2, '4 · 5 = 20.'),
    corta('eqb-l4-4', t8, 'EQB: ¿Qué diferencia hay entre área y perímetro?', ['el perímetro es el contorno', 'el área es la superficie'], 'El perímetro mide el contorno y el área mide la superficie.'),
  ]
  return { tarea1, tarea2, tarea3, porAprobar }
}

function preguntasDeMonica(temas: Tema[]) {
  const [t1, t2] = temas
  const tarea1 = [
    opcionMultiple('eqb-m1-1', t1, 'EQB: ¿Cuál de estas palabras es un sustantivo?', ['correr', 'mesa', 'rápido', 'muy'], 1, '«Mesa» nombra una cosa.'),
    opcionMultiple('eqb-m1-2', t1, 'EQB: ¿Cuál es el artículo en «la casa»?', ['la', 'casa', 'en', 'ninguno'], 0, '«La» acompaña al sustantivo.'),
    corta('eqb-m1-3', t1, 'EQB: ¿Qué es un adjetivo?', ['una palabra que describe al sustantivo', 'dice cómo es el sustantivo'], 'El adjetivo dice cómo es el sustantivo.'),
    corta('eqb-m1-4', t1, 'EQB: Escribí un sustantivo propio.', ['buenos aires', 'maría', 'argentina'], 'Los sustantivos propios nombran algo único, como una persona o un lugar.'),
    ensayo('eqb-m1-5', t1, 'EQB: Escribí un párrafo corto que use un sustantivo, un adjetivo y un verbo, y señalá cada uno.', 'El párrafo debe contener y señalar las tres clases de palabras.'),
  ]
  const tarea2 = [
    opcionMultiple('eqb-m2-1', t2, 'EQB: ¿Qué tipo de texto es un cuento?', ['argumentativo', 'narrativo', 'instructivo', 'científico'], 1, 'El cuento narra una historia.'),
    opcionMultiple('eqb-m2-2', t2, 'EQB: ¿Cómo se llama el inicio de un cuento?', ['desenlace', 'nudo', 'planteo', 'moraleja'], 2, 'El planteo presenta personajes y lugar.'),
    corta('eqb-m2-3', t2, 'EQB: ¿Qué hace el narrador?', ['cuenta la historia', 'relata los hechos'], 'El narrador es quien cuenta la historia.'),
    corta('eqb-m2-4', t2, 'EQB: ¿Qué es el nudo de un cuento?', ['el conflicto', 'el problema'], 'El nudo es donde aparece y crece el conflicto.'),
  ]
  // EQB10.2: dos verdadero o falso escritos como pregunta, para que aparezca «Corregir 2 preguntas»
  // (lib/validar-tipo-de-pregunta.ts). La primera se arregla sin IA («¿Es cierto que…?»); la segunda pide IA.
  const tarea3 = [
    opcionMultiple('eqb-m4-1', t1, 'EQB: ¿Cuál de estas palabras es un verbo?', ['mesa', 'saltar', 'azul', 'lento'], 1, '«Saltar» expresa una acción.'),
    verdaderoFalso('eqb-m4-2', t1, '¿Es cierto que «mesa» es un sustantivo?', true, '«Mesa» nombra una cosa, así que es un sustantivo.'),
    verdaderoFalso('eqb-m4-3', t1, '¿Es «rápido» un adjetivo?', true, '«Rápido» dice cómo es algo, así que es un adjetivo.'),
    corta('eqb-m4-4', t2, 'EQB: ¿Cómo se llama el final de un cuento?', ['desenlace'], 'El final de un cuento es el desenlace.'),
    verdaderoFalso('eqb-m4-5', t2, 'EQB: El narrador es quien cuenta la historia.', true, 'El narrador cuenta la historia.'),
  ]
  const banco = [
    opcionMultiple('eqb-m3-1', t1, 'EQB: ¿Cuál es el plural de «lápiz»?', ['lápizes', 'lápices', 'lápis', 'lápizs'], 1, 'Se cambia z por c y se agrega -es.'),
    opcionMultiple('eqb-m3-2', t1, 'EQB: ¿Cuál es un verbo?', ['cantar', 'canción', 'cantante', 'cantor'], 0, 'El verbo expresa acción.'),
    opcionMultiple('eqb-m3-3', t1, 'EQB: ¿Cuántas sílabas tiene «mariposa»?', ['2', '3', '4', '5'], 2, 'ma-ri-po-sa.'),
    opcionMultiple('eqb-m3-4', t2, 'EQB: ¿Quién es el protagonista de un cuento?', ['el narrador', 'el personaje principal', 'el autor', 'el lector'], 1, 'Es el personaje alrededor del que gira la historia.'),
    opcionMultiple('eqb-m3-5', t2, 'EQB: ¿Qué signo cierra una pregunta?', ['!', '.', '?', ','], 2, 'Se cierra con ?.'),
    corta('eqb-m3-6', t1, 'EQB: ¿Qué es un sinónimo?', ['una palabra con el mismo significado', 'palabra que significa lo mismo'], 'Un sinónimo significa lo mismo que otra palabra.'),
    corta('eqb-m3-7', t2, 'EQB: Nombrá las tres partes de un cuento.', ['planteo nudo desenlace', 'inicio nudo desenlace'], 'Planteo, nudo y desenlace.'),
    corta('eqb-m3-8', t1, 'EQB: ¿Qué es un antónimo?', ['una palabra con significado opuesto', 'significa lo contrario'], 'Un antónimo significa lo contrario.'),
  ]
  return { tarea1, tarea2, tarea3, banco }
}

// ─── Base ────────────────────────────────────────────────────────────────────

async function main() {
  if (!process.argv.includes('--env=staging')) throw new Error('Sólo corre contra staging: agregá --env=staging.')
  const soloBorrar = process.argv.includes('--borrar')
  const target = await resolveDbTarget({ action: 'sembrar datos EQB en staging' })
  if (target.environment !== 'staging') throw new Error(`La base no es staging (${target.environment}). Abortado.`)
  const { sql } = target
  const q = <T = Fila>(texto: string, params: unknown[] = []) => sql.query(texto, params) as Promise<T[]>

  const tabla = async (nombre: string) => ((await q<{ t: string | null }>(`SELECT to_regclass($1) AS t`, [nombre]))[0]?.t ?? null) !== null
  const columna = async (t: string, c: string) => (await q(`SELECT 1 FROM information_schema.columns WHERE table_name = $1 AND column_name = $2`, [t, c])).length > 0
  const avisar = (m: string) => console.warn(`⚠ ${m}`)

  // ── Borrar lo suyo ───────────────────────────────────────────────────────
  async function borrar() {
    const docentes = [LAURA, MONICA]
    // Invitados de los grupos de estas docentes (los suyos y cualquiera que haya entrado con otro id).
    await q(
      `DELETE FROM users WHERE is_guest = true AND id IN (
         SELECT m.user_id FROM classroom_members m JOIN classrooms c ON c.id = m.classroom_id WHERE c.teacher_id = ANY($1))`,
      [docentes],
    )
    await q(`DELETE FROM users WHERE id LIKE $1`, [`${PREFIJO_ALUMNOS}%`])
    await q(`DELETE FROM teacher_programs WHERE user_id = ANY($1)`, [docentes])
    await q(`DELETE FROM users WHERE id = ANY($1)`, [docentes])
  }
  await borrar()
  if (soloBorrar) {
    console.log('✔ Borrado lo de EQB (eqb-laura-1, eqb-monica-2, eqb-alumno-*). eqb-monica-1 no se tocó.')
    return
  }

  const hay057 = await tabla('respuestas_reveladas')
  const hay061 = await tabla('banco_guardadas')
  const hay052 = await tabla('classroom_assignment_alumnos')
  const hay048 = await tabla('correcciones_ensayo')
  if (!hay048) avisar('Falta la 048 (correcciones_ensayo): no se siembran ensayos por corregir.')
  const hay070 = hay057 && (await columna('respuestas_reveladas', 'feedback'))
  const hayModalidad = await columna('users', 'modalidad')
  if (!hayModalidad) avisar('Falta la 050 (users.modalidad): las docentes quedan sin modalidad.')
  if (!hay057) avisar('Falta la 057 (respuestas_reveladas): no se siembran los «empezados» de «Quién hizo».')
  if (!hay061) avisar('Falta la 061 (banco_guardadas): no se siembra el Banco guardado.')
  if (!hay070) avisar('Falta la 070: la IA queda sin motivo guardado en respuestas_reveladas (en quiz_answers sí va).')
  void hay052

  // ── Docentes ─────────────────────────────────────────────────────────────
  async function crearDocente(id: string, nombre: string, modalidad: 'curso' | 'particular') {
    await q(
      `INSERT INTO users (id, email, name, role, is_onboarded, created_at, updated_at) VALUES ($1, $2, $3, 'DOCENTE', true, NOW(), NOW())`,
      [id, `${id}@staging.invalid`, nombre],
    )
    if (hayModalidad) await q(`UPDATE users SET modalidad = $2 WHERE id = $1`, [id, modalidad])
    await q(`UPDATE users SET plan_nivel = 3, plan_vence_el = NOW() + INTERVAL '90 days' WHERE id = $1`, [id])
    // Plan de curso (lib/planes.ts): tipo 'aula' con 1 curso = hasta 35 alumnos, vigente (24 caben sin aviso de cupo).
    if (modalidad === 'curso' && (await columna('users', 'plan_tipo'))) await q(`UPDATE users SET plan_tipo = 'aula', aula_cursos = 1 WHERE id = $1`, [id])
  }

  async function crearAlumno(id: string, nombre: string, conCuenta: boolean) {
    await q(
      `INSERT INTO users (id, email, name, role, is_onboarded, is_guest, nivel, grado, created_at, updated_at)
       VALUES ($1, $2, $3, 'ALUMNO', true, $4, 'Secundario', '2do Año', NOW(), NOW())`,
      [id, conCuenta ? `${id}@staging.invalid` : null, nombre, !conCuenta],
    )
  }

  async function crearMateria(docente: string, nombre: string, grado: string, unidades: { id: string; name: string; topics: Tema[] }[]) {
    const [p] = await q<{ id: number }>(
      `INSERT INTO teacher_programs (user_id, subject_name, pedagogy_profile, units, status, nivel, grado, created_from)
       VALUES ($1, $2, $3::jsonb, $4::jsonb, 'active', 'Secundario', $5, 'manual') RETURNING id`,
      [
        docente,
        nombre,
        JSON.stringify({ level: 'Secundario', degree: 'Secundaria', academicYear: grado, complexity: 'media', assessmentStyle: 'Ejercicios y problemas.', methodology: 'Clases con ejemplos y práctica guiada.' }),
        JSON.stringify(unidades),
        grado,
      ],
    )
    return Number(p.id)
  }

  async function crearGrupo(docente: string, materiaId: number, nombre: string, codigo: string) {
    const [g] = await q<{ id: number }>(
      `INSERT INTO classrooms (teacher_id, teacher_program_id, name, join_code, status, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 'open', NOW(), NOW()) RETURNING id`,
      [docente, materiaId, nombre, codigo],
    )
    return Number(g.id)
  }

  async function crearTarea(docente: string, materiaId: number, materia: string, titulo: string, temas: Tema[], preguntas: Pregunta[], estado: 'saved' | 'pending_share') {
    const [t] = await q<{ id: number }>(
      `INSERT INTO teacher_quizzes (user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count, questions)
       VALUES ($1, $2, $3, $4, 'practico', $5, $6::jsonb, $7, $8::jsonb) RETURNING id`,
      [docente, materiaId, titulo, materia, estado, JSON.stringify(temas), preguntas.length, JSON.stringify(preguntas)],
    )
    return Number(t.id)
  }

  async function asignar(grupoId: number, quizId: number, abreHace: number, venceEn: number, soloUserId: string | null = null) {
    const [a] = await q<{ id: number }>(
      `INSERT INTO classroom_assignments (classroom_id, teacher_quiz_id, opens_at, due_at, max_attempts, solo_user_id)
       VALUES ($1, $2, $3, $4, 3, $5) RETURNING id`,
      [grupoId, quizId, new Date(Date.now() - abreHace * DIA).toISOString(), new Date(Date.now() + venceEn * DIA).toISOString(), soloUserId],
    )
    return Number(a.id)
  }

  async function sumarAlGrupo(grupoId: number, userId: string, nombre: string, contexto: string | null) {
    await q(
      `INSERT INTO classroom_members (classroom_id, user_id, display_name, is_verified, status, contexto) VALUES ($1, $2, $3, false, 'active', $4)`,
      [grupoId, userId, nombre, contexto],
    )
  }

  interface Rendida { ensayosPendientes?: number[]; userId: string; asignacionId: number; grupoId: number; materia: string; preguntas: Pregunta[]; haceD: number; semilla: number; cortasMalas: number[]; cortasBuenas?: number[]; revisadas?: number[] }

  /** Un intento completo de una tarea, con sus respuestas. `cortasMalas`: índices de cortas que la IA dio por malas y esperan a la docente. */
  async function rendir(r: Rendida) {
    const total = r.preguntas.length
    const filas: { p: Pregunta; ok: boolean | null; payload: Fila | null; sel: number | null }[] = []
    r.preguntas.forEach((p, i) => {
      if (p.type === 'multiple_choice') {
        const bien = azar(r.semilla, i) < 0.68
        const correcta = Number(p.correctAnswer)
        filas.push({ p, ok: bien, payload: null, sel: bien ? correcta : (correcta + 1 + Math.floor(azar(i, r.semilla) * 3)) % 4 })
      } else if (p.type === 'essay') {
        const texto = 'Primero resto 4 de los dos lados, después divido por 3 y verifico reemplazando. Me da 5 porque 3 por 5 más 4 es 19.'
        if (r.ensayosPendientes?.includes(i)) filas.push({ p, ok: null, sel: null, payload: { tipo: 'essay', selectedText: texto, estadoDeCorreccion: 'pendiente' } })
        else {
          const bien = azar(r.semilla, i) < 0.6
          filas.push({ p, ok: bien, sel: null, payload: { tipo: 'essay', selectedText: texto, estadoDeCorreccion: 'corregida', correccion: { criterios: RUBRICA.map((c) => ({ criterio: c.criterio, nivel: bien ? 'logrado' : 'parcial', devolucion: bien ? 'Bien explicado.' : 'Falta justificar un paso.' })), nota: bien ? 10 : 5, devolucion: bien ? 'Muy bien.' : 'Casi: justificá cada paso.' } } })
        }
      } else {
        const aceptadas = p.acceptedAnswers as string[]
        if (r.cortasMalas.includes(i)) {
          filas.push({
            p, ok: false, sel: null,
            payload: { selectedText: 'No me acuerdo bien, creo que era otra cosa', acceptedAnswers: aceptadas, correccionIa: { isCorrect: false, feedback: 'La respuesta no menciona la idea central (' + aceptadas[0] + ').' } },
          })
        } else if (r.revisadas?.includes(i)) {
          filas.push({
            p, ok: true, sel: null,
            payload: {
              selectedText: 'Es casi eso pero con otras palabras', acceptedAnswers: aceptadas,
              correccionIa: { isCorrect: false, feedback: 'La IA no la reconoció porque usa otras palabras.' },
              corregidaPorDocente: { valoracion: 'bien', nota: 'Está bien dicho con tus palabras.', el: haceDias(1) },
            },
          })
        } else {
          filas.push({ p, ok: true, sel: null, payload: { selectedText: aceptadas[0], acceptedAnswers: aceptadas, correccionIa: { isCorrect: true, feedback: 'Respuesta correcta.' } } })
        }
      }
    })
    const bien = filas.filter((f) => f.ok === true).length
    const sin = filas.filter((f) => f.ok === null).length
    const mal = total - bien - sin
    const nota = Math.round((bien / Math.max(total - sin, 1)) * 1000) / 100
    const [intento] = await q<{ id: number }>(
      `INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed,
                                  duration_seconds, started_at, completed_at, classroom_id, assignment_id, attempt_number, ungraded_answers)
       VALUES ($1, $2, 'practico', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 1, $14) RETURNING id`,
      [
        r.userId, r.materia, [...new Set(r.preguntas.map((p) => String(p.topicName)))], total, bien, mal, nota, nota >= NOTA_APRUEBA,
        240 + Math.floor(azar(r.semilla, 9) * 600), haceDias(r.haceD + 0.02), haceDias(r.haceD), r.grupoId, r.asignacionId, sin,
      ],
    )
    const ensayos: number[] = []
    for (let i = 0; i < filas.length; i++) {
      const f = filas[i]
      const mc = f.p.type === 'multiple_choice'
      const [fila] = await q<{ id: number }>(
        `INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, topic_name, question_text, options, selected_answer, correct_answer,
                                   is_correct, explanation, question_type, answer_payload, created_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11, $12::jsonb, $13) RETURNING id`,
        [
          intento.id, i, f.p.id, f.p.topicName, f.p.question, JSON.stringify(mc ? f.p.options : []), mc ? f.sel : null, mc ? f.p.correctAnswer : null,
          f.ok, f.p.explanation, mc ? 'multiple_choice' : f.p.type === 'essay' ? 'essay' : 'short_answer', f.payload ? JSON.stringify(f.payload) : null, haceDias(r.haceD),
        ],
      )
      if (f.p.type === 'essay' && f.ok === null) ensayos.push(Number(fila.id))
      // 057/070: lo que la IA le dijo al alumno, junto a la respuesta (la docente lo ve en «Corregir respuestas»).
      if (hay057 && f.p.type === 'short_answer') {
        const payload = f.payload as { selectedText: string; correccionIa?: { feedback: string } }
        await q(
          hay070
            ? `INSERT INTO respuestas_reveladas (user_id, assignment_id, question_id, intento_clave, seleccion, is_correct, feedback)
               VALUES ($1, $2, $3, 1, $4::jsonb, $5, $6) ON CONFLICT DO NOTHING`
            : `INSERT INTO respuestas_reveladas (user_id, assignment_id, question_id, intento_clave, seleccion, is_correct)
               VALUES ($1, $2, $3, 1, $4::jsonb, $5) ON CONFLICT DO NOTHING`,
          [r.userId, r.asignacionId, String(f.p.id), JSON.stringify(seleccionDelSeed(f.p, payload.selectedText)), f.ok, ...(hay070 ? [payload.correccionIa?.feedback ?? null] : [])],
        )
      }
    }
    return { intentoId: Number(intento.id), ensayos }
  }

  async function practica(userId: string, materia: string, grupoId: number, tema: string, correctas: number, total: number, haceD: number) {
    await q(
      `INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed, completed_at, classroom_id)
       VALUES ($1, $2, 'practico', $3, $4, $5, $6, $7, $8, $9, $10)`,
      [userId, materia, [tema], total, correctas, total - correctas, Math.round((correctas / total) * 1000) / 100, correctas / total >= NOTA_APRUEBA / 10, haceDias(haceD), grupoId],
    )
  }

  async function error(userId: string, materia: string, tema: Tema, texto: string) {
    await q(
      `INSERT INTO student_misconceptions (user_id, subject, topic_id, topic_name, misconception_type, tip) VALUES ($1, $2, $3, $4, 'ejemplo', $5)`,
      [userId, materia, tema.id, tema.name, texto],
    )
  }

  async function alBanco(docente: string, materiaId: number, materia: string, preguntas: Pregunta[]) {
    if (!hay061) return 0
    let n = 0
    for (const p of preguntas) {
      await q(
        `INSERT INTO banco_guardadas (teacher_id, huella, pregunta, tipo, materia_id, materia, tema)
         VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7) ON CONFLICT (teacher_id, huella) DO NOTHING`,
        [docente, huellaDePregunta(p), JSON.stringify(p), String(p.type), materiaId, materia, String(p.topicName)],
      )
      n++
    }
    return n
  }

  // ═══ Laura ═══════════════════════════════════════════════════════════════
  await crearDocente(LAURA, 'Laura Prueba EQB', 'curso')
  const temasL: Tema[] = [
    { id: 'eqb-t1', name: 'Ecuaciones de primer grado' }, { id: 'eqb-t2', name: 'Números enteros' },
    { id: 'eqb-t3', name: 'Función lineal' }, { id: 'eqb-t4', name: 'Pendiente y ordenada' },
    { id: 'eqb-t5', name: 'Proporcionalidad' }, { id: 'eqb-t6', name: 'Porcentajes' },
    { id: 'eqb-t7', name: 'Triángulos y rectángulos' }, { id: 'eqb-t8', name: 'Perímetro y área' },
  ]
  const MATERIA_L = 'EQB Matemática 2.º año'
  const materiaL = await crearMateria(LAURA, MATERIA_L, '2do Año', [
    { id: 'eqb-u1', name: 'Unidad 1: Números y ecuaciones', topics: temasL.slice(0, 2) },
    { id: 'eqb-u2', name: 'Unidad 2: Funciones', topics: temasL.slice(2, 4) },
    { id: 'eqb-u3', name: 'Unidad 3: Proporcionalidad y porcentajes', topics: temasL.slice(4, 6) },
    { id: 'eqb-u4', name: 'Unidad 4: Geometría', topics: temasL.slice(6, 8) },
  ])
  const CODIGO_L = CODIGOS_DEL_SEED.laura
  const grupoL = await crearGrupo(LAURA, materiaL, 'EQB 2.º A', CODIGO_L)

  const alumnosL = Array.from({ length: 24 }, (_, i) => ({ id: idDelAlumno(i), nombre: nombreDelAlumno(i), conCuenta: i % 2 === 0 }))
  for (const [i, a] of alumnosL.entries()) {
    await crearAlumno(a.id, a.nombre, a.conCuenta)
    await sumarAlGrupo(grupoL, a.id, a.nombre, i < 3 ? 'Rinde en diciembre' : null)
  }

  const pL = preguntasDeLaura(temasL)
  const quiz1 = await crearTarea(LAURA, materiaL, MATERIA_L, 'EQB Tarea 1 · Ecuaciones y enteros', temasL.slice(0, 2), pL.tarea1, 'saved')
  const quiz2 = await crearTarea(LAURA, materiaL, MATERIA_L, 'EQB Tarea 2 · Función lineal', temasL.slice(2, 4), pL.tarea2, 'saved')
  const quiz3 = await crearTarea(LAURA, materiaL, MATERIA_L, 'EQB Tarea 3 · Proporcionalidad', temasL.slice(4, 6), pL.tarea3, 'saved')
  const quizPorAprobar = await crearTarea(LAURA, materiaL, MATERIA_L, 'EQB Para aprobar · Geometría', temasL.slice(6, 8), pL.porAprobar, 'pending_share')

  const asg1 = await asignar(grupoL, quiz1, 14, -3) // vencida: venció hace 3 días
  const asg2 = await asignar(grupoL, quiz2, 2, 5) // abierta
  const asg3 = await asignar(grupoL, quiz3, -3, 10) // programada: abre en 3 días

  // Tarea 1 (vencida): 22 de 24 entregaron; 4 cortas que la IA dio por malas, 1 ya revisada, y alguna buena.
  const malas1: Record<number, number[]> = { 0: [4], 3: [5], 6: [4, 5], 9: [4] } // alumno -> índices de cortas malas (suma 5)
  const ensayosDeLaura: number[] = []
  for (const [i, a] of alumnosL.entries()) {
    if (i === 12 || i === 19) continue // los dos que no entregaron
    const hecho = await rendir({
      userId: a.id, asignacionId: asg1, grupoId: grupoL, materia: MATERIA_L, preguntas: pL.tarea1,
      haceD: 4 + Math.floor(azar(i, 1) * 8), semilla: i + 1, cortasMalas: malas1[i] ?? [], revisadas: i === 14 ? [5] : [], ensayosPendientes: [1, 4, 7].includes(i) ? [6] : [],
    })
    ensayosDeLaura.push(...hecho.ensayos)
  }
  // EQB1.1 · Un intento con total_questions = 10 y solo 3 filas (2 de opción múltiple correctas y 1 ensayo sin calificar), con la
  // nota como la deja save-result: 2 bien, 7 mal, 1 sin calificar, 2/9·10 = 2,22. Es del alumno 13, que no tenía otro intento.
  const alumnoCaso = alumnosL[12]
  const [intentoCaso] = await q<{ id: number }>(
    `INSERT INTO quiz_attempts (user_id, subject, mode, topics, total_questions, correct_answers, incorrect_answers, score, passed,
                                duration_seconds, started_at, completed_at, classroom_id, assignment_id, attempt_number, ungraded_answers)
     VALUES ($1, $2, 'practico', $3, 10, 2, 7, 2.22, false, 300, $4, $5, $6, $7, 1, 1) RETURNING id`,
    [alumnoCaso.id, MATERIA_L, [temasL[0].name], haceDias(5.02), haceDias(5), grupoL, asg1],
  )
  let respuestaCaso: number | null = null
  for (const [i, p] of [pL.tarea1[0], pL.tarea1[1], pL.tarea1[6]].entries()) {
    const esEnsayo = p.type === 'essay'
    const [fila] = await q<{ id: number }>(
      `INSERT INTO quiz_answers (quiz_attempt_id, question_index, question_id, topic_name, question_text, options, selected_answer, correct_answer,
                                 is_correct, explanation, question_type, answer_payload, created_at)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11, $12::jsonb, $13) RETURNING id`,
      [
        intentoCaso.id, esEnsayo ? 6 : i, p.id, p.topicName, p.question, JSON.stringify(esEnsayo ? [] : p.options), esEnsayo ? null : p.correctAnswer, esEnsayo ? null : p.correctAnswer,
        esEnsayo ? null : true, p.explanation, esEnsayo ? 'essay' : 'multiple_choice',
        esEnsayo ? JSON.stringify({ tipo: 'essay', selectedText: 'Resto 4 y divido por 3, me da 5.', estadoDeCorreccion: 'pendiente' }) : null, haceDias(5),
      ],
    )
    if (esEnsayo) respuestaCaso = Number(fila.id)
  }
  if (respuestaCaso !== null) ensayosDeLaura.push(respuestaCaso)

  // W5 · Una sugerencia guardada a mano (sin IA) para el primer ensayo por corregir.
  if (hay048 && ensayosDeLaura.length > 0) {
    const sugerencia = {
      criterios: RUBRICA.map((c, k) => ({ criterio: c.criterio, nivel: k === 2 ? 'parcial' : 'logrado', devolucion: k === 2 ? 'Falta cerrar con una conclusión.' : 'Bien resuelto.' })),
      nota: 8.3,
      devolucion: 'Buen procedimiento; cerrá con la conclusión.',
    }
    await q(
      `INSERT INTO correcciones_ensayo (quiz_answer_id, teacher_id, sugerencia, sugerida_el) VALUES ($1, $2, $3::jsonb, NOW())
       ON CONFLICT (quiz_answer_id) DO UPDATE SET sugerencia = EXCLUDED.sugerencia, sugerida_el = NOW()`,
      [ensayosDeLaura[0], LAURA, JSON.stringify(sugerencia)],
    )
  }

  // Tarea 2 (abierta): hechos 0..9 (10), empezados 10..14 (5), sin empezar 15..23 (9). 1 corta mala (en el 8) — suman 6 sin la 1.ª tanda.
  for (let i = 0; i < 10; i++) {
    await rendir({
      userId: alumnosL[i].id, asignacionId: asg2, grupoId: grupoL, materia: MATERIA_L, preguntas: pL.tarea2,
      haceD: Math.floor(azar(i, 2) * 2), semilla: 50 + i, cortasMalas: i === 8 ? [3] : [],
    })
  }
  if (hay057) {
    // «Empezados»: dejaron al menos una respuesta revelada en la tarea abierta y no entregaron.
    for (let i = 10; i < 15; i++) {
      const preg = pL.tarea2[0]
      await q(
        `INSERT INTO respuestas_reveladas (user_id, assignment_id, question_id, intento_clave, seleccion, is_correct) VALUES ($1, $2, $3, 1, $4::jsonb, $5) ON CONFLICT DO NOTHING`,
        [alumnosL[i].id, asg2, String(preg.id), JSON.stringify(seleccionDelSeed(preg, 1)), Number(preg.correctAnswer) === 1],
      )
    }
  }

  // Práctica por tema (la ficha), con altibajos, y errores frecuentes.
  for (let i = 0; i < 12; i++) {
    const a = alumnosL[i]
    for (let k = 0; k < 3; k++) {
      const tema = temasL[(i + k * 2) % temasL.length]
      const total = 10
      const correctas = Math.max(1, Math.min(10, Math.round(3 + azar(i, k + 20) * 7)))
      await practica(a.id, MATERIA_L, grupoL, tema.name, correctas, total, 1 + k * 3 + (i % 3))
    }
    if (i % 2 === 0) {
      const tema = temasL[i % temasL.length]
      await error(a.id, MATERIA_L, tema, ['Aplica el procedimiento de memoria y no revisa si el resultado tiene sentido.', 'Pierde el signo en el último paso.', 'Confunde pendiente con ordenada al origen.'][(i / 2) % 3])
    }
  }

  const bancoL = await alBanco(LAURA, materiaL, MATERIA_L, [...pL.tarea1.slice(0, 4), ...pL.tarea2.slice(0, 2), pL.tarea1[4], pL.tarea2[3]])

  // ═══ Mónica ══════════════════════════════════════════════════════════════
  await crearDocente(MONICA, 'Mónica Prueba EQB 2', 'particular')
  const temasM: Tema[] = [{ id: 'eqb-m-t1', name: 'Gramática básica' }, { id: 'eqb-m-t2', name: 'El cuento' }]
  const MATERIA_M = 'EQB Lengua 1.º año'
  const materiaM = await crearMateria(MONICA, MATERIA_M, '1er Año', [{ id: 'eqb-m-u1', name: 'Unidad 1: Lengua y literatura', topics: temasM }])
  const CODIGO_M = CODIGOS_DEL_SEED.monica
  const grupoM = await crearGrupo(MONICA, materiaM, MATERIA_M, CODIGO_M)
  const pM = preguntasDeMonica(temasM)

  const alumnosM = [
    { id: `${PREFIJO_ALUMNOS}p1`, nombre: 'Julieta Prueba EQB' },
    { id: `${PREFIJO_ALUMNOS}p2`, nombre: 'Bruno Prueba EQB' },
    { id: `${PREFIJO_ALUMNOS}p3`, nombre: 'Clara Prueba EQB' },
  ]
  for (const a of alumnosM) {
    await crearAlumno(a.id, a.nombre, true)
    await sumarAlGrupo(grupoM, a.id, a.nombre, 'Clases particulares')
  }
  // El cuarto, agregado por la docente y que todavía no entró (invitación).
  const [invitacion] = await q<{ id: number }>(`INSERT INTO classroom_invitations (classroom_id, nombre, contexto) VALUES ($1, 'Dante Prueba EQB', 'Clases particulares') RETURNING id`, [grupoM])

  const quizM1 = await crearTarea(MONICA, materiaM, MATERIA_M, 'EQB Tarea de Lengua 1 · Gramática', [temasM[0]], pM.tarea1, 'saved')
  const quizM2 = await crearTarea(MONICA, materiaM, MATERIA_M, 'EQB Tarea de Lengua 2 · El cuento', [temasM[1]], pM.tarea2, 'saved')
  const quizM3 = await crearTarea(MONICA, materiaM, MATERIA_M, 'EQB Tarea de Lengua 3 · Para corregir', [temasM[0], temasM[1]], pM.tarea3, 'saved')
  const asgM1 = await asignar(grupoM, quizM1, 5, 7, alumnosM[0].id)
  const asgM2 = await asignar(grupoM, quizM2, 3, 9, alumnosM[1].id)
  const hechoM = await rendir({ userId: alumnosM[0].id, asignacionId: asgM1, grupoId: grupoM, materia: MATERIA_M, preguntas: pM.tarea1, haceD: 2, semilla: 101, cortasMalas: [2, 3], ensayosPendientes: [4] })
  const ensayosDeMonica = hechoM.ensayos
  await rendir({ userId: alumnosM[1].id, asignacionId: asgM2, grupoId: grupoM, materia: MATERIA_M, preguntas: pM.tarea2, haceD: 1, semilla: 102, cortasMalas: [2] })
  await practica(alumnosM[2].id, MATERIA_M, grupoM, temasM[0].name, 7, 10, 2)
  await practica(alumnosM[0].id, MATERIA_M, grupoM, temasM[1].name, 4, 10, 6)
  await error(alumnosM[0].id, MATERIA_M, temasM[0], 'Confunde sustantivos con adjetivos cuando la palabra cambia de lugar.')
  const bancoM = await alBanco(MONICA, materiaM, MATERIA_M, pM.banco)

  // La marca se calcula con la misma función que usa la pantalla (contarMarcadas).
  const [{ questions: preguntasM3 }] = await q<{ questions: unknown }>(`SELECT questions FROM teacher_quizzes WHERE id = $1`, [quizM3])
  const marcadasM3 = preguntasMarcadas(typeof preguntasM3 === 'string' ? JSON.parse(preguntasM3) : (preguntasM3 as unknown[]))

  // ── Chequeo y salida ─────────────────────────────────────────────────────
  const [{ n: pendientesL }] = await q<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM quiz_answers a JOIN quiz_attempts att ON att.id = a.quiz_attempt_id JOIN classrooms c ON c.id = att.classroom_id
     WHERE c.teacher_id = $1 AND a.question_type = 'short_answer' AND a.is_correct IS NOT TRUE AND a.answer_payload->'corregidaPorDocente' IS NULL`,
    [LAURA],
  )
  const [{ n: pendientesM }] = await q<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM quiz_answers a JOIN quiz_attempts att ON att.id = a.quiz_attempt_id JOIN classrooms c ON c.id = att.classroom_id
     WHERE c.teacher_id = $1 AND a.question_type = 'short_answer' AND a.is_correct IS NOT TRUE AND a.answer_payload->'corregidaPorDocente' IS NULL`,
    [MONICA],
  )

  const salida = {
    docentes: {
      laura: { id: LAURA, nombre: 'Laura Prueba EQB', cortasPorRevisar: pendientesL },
      monica: { id: MONICA, nombre: 'Mónica Prueba EQB 2', cortasPorRevisar: pendientesM },
    },
    materias: { laura: { id: materiaL, nombre: MATERIA_L }, monica: { id: materiaM, nombre: MATERIA_M } },
    grupos: { laura: { id: grupoL, codigo: CODIGO_L }, monica: { id: grupoM, codigo: CODIGO_M } },
    alumnos: {
      laura: alumnosL.map((a) => ({ id: a.id, nombre: a.nombre, conCuenta: a.conCuenta })),
      monica: [...alumnosM, { id: null, invitacionId: Number(invitacion.id), nombre: 'Dante Prueba EQB' }],
    },
    tareas: {
      laura: {
        vencida: { asignacionId: asg1, quizId: quiz1 },
        abierta: { asignacionId: asg2, quizId: quiz2 },
        programada: { asignacionId: asg3, quizId: quiz3 },
        porAprobar: { quizId: quizPorAprobar },
      },
      monica: { individual1: { asignacionId: asgM1, quizId: quizM1, alumno: alumnosM[0].id }, individual2: { asignacionId: asgM2, quizId: quizM2, alumno: alumnosM[1].id }, paraCorregir: { quizId: quizM3, marcadas: marcadasM3 } },
    },
    banco: { laura: bancoL, monica: bancoM },
    rutas: {
      hoy: '/teacher',
      corregirRespuestas: '/teacher/correcciones',
      fichaDeAlumno: `/teacher/alumnos/${alumnosL[6].id}`,
      fichaDeAlumnoMonica: `/teacher/alumnos/${alumnosM[0].id}`,
      quienHizoLaTareaAbierta: `/teacher/grupos/${grupoL}?pestaña=tareas&tarea=${asg2}`,
      revisaYAproba: `/teacher?seccion=tareas&revisar=${quizPorAprobar}`,
      corregirTipos: `/teacher?seccion=tareas&revisar=${quizM3}`,
      banco: '/teacher/banco',
      ingresoDeDesarrollo: 'POST /api/auth/callback/dev con userId (ver entrarConId en e2e/ayudas.ts)',
    },
    casoEqb11: { intentoId: Number(intentoCaso.id), respuestaId: respuestaCaso, alumno: alumnoCaso.id, asignacionId: asg1 },
    ensayosPorCorregir: { laura: ensayosDeLaura, monica: ensayosDeMonica },
    noSembrado: ['Entregas de trabajo práctico por revisar: no hay cola de revisión docente aparte (trabajos_entregados solo marca la firma entregada, 078); los ensayos largos sí están.'],
  }
  console.log(JSON.stringify(salida, null, 2))
}

/**
 * EQB36.1 · ¿Se siembra? Con `aviso`, lo invocaron a él y no va a hacer nada: se dice. Importado desde otro archivo
 * (el test), ni siembra ni avisa.
 */
export function arranqueDelSeed(argv1: string | undefined, vitest: string | undefined): { sembrar: boolean; aviso?: string } {
  const ruta = (argv1 ?? '').replace(/\\/g, '/')
  if (!/(^|\/)seed-staging-eqb(\.[cm]?[jt]s)?$/.test(ruta)) return { sembrar: false }
  if (!ruta.endsWith('seed-staging-eqb.ts')) return { sembrar: false, aviso: 'No se sembró nada: invocalo con el nombre completo, scripts/seed-staging-eqb.ts.' }
  if (vitest) return { sembrar: false, aviso: 'No se sembró nada: la variable VITEST está definida en el entorno. Quitala y volvé a correrlo.' }
  return { sembrar: true }
}

// Sólo al ejecutarlo: el test importa los helpers sin sembrar nada.
const arranque = arranqueDelSeed(process.argv[1], process.env.VITEST)
if (arranque.aviso) console.error('✖', arranque.aviso)
if (arranque.sembrar) {
  main().catch((error) => {
    console.error('✖', error instanceof Error ? error.message : error)
    process.exit(1)
  })
}
