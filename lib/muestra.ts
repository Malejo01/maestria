/**
 * AG8: el cuestionario de muestra para quien todavía no tiene cuenta.
 *
 * Quince preguntas fijas, cinco por nivel. En AM9 (05/12/2026) se rehicieron con
 * Claude Haiku 5.5 y se juzgaron con el juez de AJ; se revisan a mano antes de publicarlas. Sin
 * modelo: este módulo no importa nada de IA ni hace pedidos de red (lo exige
 * lib/muestra.test.ts). Son los mismos tipos que el resto del motor
 * (lib/types.ts) y se corrigen con las mismas funciones (lib/answer-grading.ts).
 *
 * No se usa `short_answer`: se corrige con IA y la muestra cuesta cero.
 */
import type { Question } from '@/lib/types'

export const NIVELES_DE_MUESTRA = ['Primario', 'Secundario', 'Superior'] as const
export type NivelDeMuestra = (typeof NIVELES_DE_MUESTRA)[number]

/** Los tipos que la muestra puede usar: los que se corrigen sin IA. */
export const TIPOS_DE_MUESTRA = ['multiple_choice', 'true_false', 'numeric'] as const

export function esNivelDeMuestra(valor: unknown): valor is NivelDeMuestra {
  return typeof valor === 'string' && (NIVELES_DE_MUESTRA as readonly string[]).includes(valor)
}

/** El segmento de la URL (`/probar/primario`) de cada nivel. */
export function segmentoDeNivel(nivel: NivelDeMuestra): string {
  return nivel.toLowerCase()
}

export function nivelDeSegmento(segmento: string): NivelDeMuestra | null {
  const buscado = segmento.toLowerCase()
  return NIVELES_DE_MUESTRA.find((n) => n.toLowerCase() === buscado) ?? null
}

const PRIMARIO: Question[] = [
  {
    id: 'muestra-primario-1',
    type: 'multiple_choice',
    topic: 'division',
    topicName: 'Repartir en partes iguales',
    question: 'Tenés 36 caramelos y los repartís en partes iguales entre 4 compañeros. ¿Cuántos caramelos recibe cada uno?',
    options: ['12', '9', '40', '32'],
    correctAnswer: 1,
    explanation:
      'Repartir en partes iguales es dividir: 36 ÷ 4 = 9, porque 4 × 9 = 36. ¿Te fijaste si sumaste o restaste en vez de dividir? Probá revisar con multiplicación.',
  },
  {
    id: 'muestra-primario-2',
    type: 'true_false',
    topic: 'comparar-numeros',
    topicName: 'Comparar números',
    question: 'El número 508 es mayor que el número 85.',
    correctAnswer: true,
    explanation:
      'El 508 tiene tres cifras y el 85 tiene solo dos. Como tiene más cifras, el 508 es más grande, así que la afirmación es verdadera.',
  },
  {
    id: 'muestra-primario-3',
    type: 'numeric',
    topic: 'multiplicacion',
    topicName: 'Multiplicar',
    question: 'En la cooperadora de la escuela arman bolsitas con 9 caramelos cada una. Si preparan 8 bolsitas, ¿cuántos caramelos usan en total?',
    correctAnswer: 72,
    explanation:
      'Cada una de las 8 bolsitas tiene 9 caramelos, entonces 8 × 9 = 72. Si te cuesta, pensá cuánto dan 8 veces 10 y después restá 8.',
  },
  {
    id: 'muestra-primario-4',
    type: 'multiple_choice',
    topic: 'clases-de-palabras',
    topicName: 'Clases de palabras',
    question: 'Mirá la oración: «Lucía pintó un dibujo muy colorido en la escuela». ¿Cuál de estas palabras es un adjetivo?',
    options: ['pintó', 'dibujo', 'colorido', 'muy'],
    correctAnswer: 2,
    explanation:
      'Un adjetivo dice cómo es un sustantivo. «Colorido» describe el dibujo, pero «pintó» es un verbo, «dibujo» es un sustantivo y «muy» es un adverbio: dice cuánto de colorido es el dibujo.',
  },
  {
    id: 'muestra-primario-5',
    type: 'true_false',
    topic: 'plantas',
    topicName: 'Las plantas',
    question: 'Las raíces de una planta sirven para fabricar su alimento usando la luz del sol.',
    correctAnswer: false,
    explanation:
      'Las raíces se hunden en la tierra para absorber agua y sales minerales. Fabricar el alimento con la luz del sol es tarea de las hojas, así que la afirmación es falsa.',
  },
]

const SECUNDARIO: Question[] = [
  {
    id: 'muestra-secundario-1',
    type: 'multiple_choice',
    topic: 'ecuaciones',
    topicName: 'Ecuaciones de primer grado',
    question: 'Resolvé la ecuación 3(x − 2) = 2x + 4. ¿Cuánto vale x?',
    options: ['x = 6', 'x = −2', 'x = 10', 'x = −10'],
    correctAnswer: 2,
    explanation:
      'Primero aplicamos la propiedad distributiva: 3x − 6 = 2x + 4. Después restamos 2x de ambos lados para obtener x − 6 = 4, y sumamos 6 a los dos lados: x = 10. Para comprobar: 3(10 − 2) = 24 y 2 · 10 + 4 = 24.',
  },
  {
    id: 'muestra-secundario-2',
    type: 'numeric',
    topic: 'porcentajes',
    topicName: 'Porcentajes',
    question: 'Un producto cuesta $2000 y tiene un 15 % de descuento. ¿Cuántos pesos pagás?',
    correctAnswer: 1700,
    explanation:
      'El 15 % de 2000 es 0,15 × 2000 = 300. Al precio le restamos el descuento: 2000 − 300 = 1700 pesos.',
  },
  {
    id: 'muestra-secundario-3',
    type: 'true_false',
    topic: 'independencia',
    topicName: 'La Independencia argentina',
    question: 'La invasión napoleónica a España en 1808 debilitó el control de la monarquía sobre sus colonias americanas y contribuyó a que se abrieran los procesos independentistas en el Río de la Plata.',
    correctAnswer: true,
    explanation:
      'Cuando Napoleón ocupó España, la monarquía quedó acéfala y se produjo una crisis de legitimidad que llevó a los criollos a cuestionar quién debía gobernar en América. Esa vacancia del poder fue una causa de los procesos independentistas, aunque no la única.',
  },
  {
    id: 'muestra-secundario-4',
    type: 'multiple_choice',
    topic: 'velocidad',
    topicName: 'Velocidad media',
    question: 'Una moto recorre en línea recta 60 km a 60 km/h y, sin detenerse, otros 60 km a 30 km/h. ¿Cuál es su velocidad media en todo el trayecto?',
    options: ['30 km/h', '40 km/h', '45 km/h', '60 km/h'],
    correctAnswer: 1,
    explanation:
      'La velocidad media es la distancia total dividida por el tiempo total. El primer tramo dura 1 h y el segundo 2 h, así que 120 km ÷ 3 h = 40 km/h. Promediar 60 y 30 da 45 km/h, pero ese error ignora que cada tramo se recorre en tiempos distintos.',
  },
  {
    id: 'muestra-secundario-5',
    type: 'numeric',
    topic: 'perimetro',
    topicName: 'Perímetro del cuadrado',
    question: 'El perímetro de un cuadrado es 36 cm. ¿Cuántos centímetros mide cada lado?',
    correctAnswer: 9,
    explanation:
      'El perímetro es la suma de los 4 lados, que en un cuadrado son iguales: 4 × lado = 36. Entonces lado = 36 ÷ 4 = 9 cm.',
  },
]

const SUPERIOR: Question[] = [
  {
    id: 'muestra-superior-1',
    type: 'multiple_choice',
    topic: 'derivadas',
    topicName: 'Derivadas de potencias',
    question: '¿Cuál es la derivada de f(x) = 4x⁻² respecto de x, para x ≠ 0?',
    options: ['−2x⁻³', '−8x⁻²', '−8x⁻³', '8x⁻³'],
    correctAnswer: 2,
    explanation:
      'Por la regla de la potencia, d/dx(xⁿ) = n·xⁿ⁻¹ vale para cualquier n real, y el factor constante se conserva: (c·xⁿ)\' = c·n·xⁿ⁻¹. Con c = 4 y n = −2 resulta 4·(−2)·x⁻³ = −8x⁻³. La opción −2x⁻³ omite el coeficiente, −8x⁻² no reduce el exponente y 8x⁻³ invierte el signo del producto.',
  },
  {
    id: 'muestra-superior-2',
    type: 'numeric',
    topic: 'dispersion',
    topicName: 'Medidas de dispersión',
    question: 'Calculá la desviación estándar poblacional de estos datos: 2, 4, 4, 4, 5, 5, 7, 9.',
    correctAnswer: 2,
    explanation:
      'La media es 40 ÷ 8 = 5. Los desvíos al cuadrado son 9, 1, 1, 1, 0, 0, 4 y 16, que suman 32. La varianza poblacional es 32 ÷ 8 = 4, y la desviación estándar es la raíz: √4 = 2.',
  },
  {
    id: 'muestra-superior-3',
    type: 'true_false',
    topic: 'probabilidad',
    topicName: 'Eventos independientes',
    question: 'Si dos eventos A y B son mutuamente excluyentes y ambos tienen probabilidad positiva, entonces A y B no pueden ser independientes.',
    correctAnswer: true,
    explanation:
      'Si A y B son mutuamente excluyentes, P(A ∩ B) = 0. Para ser independientes debería cumplirse P(A ∩ B) = P(A) · P(B), que es estrictamente positivo por ser ambas probabilidades positivas, así que la igualdad no se verifica.',
  },
  {
    id: 'muestra-superior-4',
    type: 'multiple_choice',
    topic: 'bases-de-datos',
    topicName: 'Bases de datos relacionales',
    question: 'Se tienen las tablas Alumno(legajo, nombre) e Inscripcion(legajo, codigo_materia, fecha). ¿Qué restricción debe definirse sobre la columna legajo de Inscripcion para que ninguna inscripción quede asociada a un alumno inexistente?',
    options: ['Una clave foránea en Inscripcion.legajo que referencia a Alumno.legajo, lo que rechaza inscripciones con legajos inexistentes', 'Una clave primaria en Inscripcion.legajo, lo que impide que un mismo alumno tenga más de una inscripción en la tabla', 'Un índice no único sobre Inscripcion.legajo, que acelera las búsquedas de inscripciones por alumno sin validar su existencia', 'Una restricción CHECK que limita los valores de Inscripcion.legajo a un rango numérico fijo definido en el diseño'],
    correctAnswer: 0,
    explanation:
      'Una clave foránea en Inscripcion.legajo que referencia a Alumno.legajo garantiza la integridad referencial: el SGBD rechaza cualquier valor de legajo que no exista en la tabla Alumno. Una clave primaria o un índice sobre esa columna no verifican la existencia del alumno referenciado.',
  },
  {
    id: 'muestra-superior-5',
    type: 'numeric',
    topic: 'interes-compuesto',
    topicName: 'Interés compuesto',
    question: 'Colocás 5000 pesos a una tasa del 20 % anual con capitalización compuesta anual. ¿Cuántos pesos tenés al cabo de 3 años, sin retiros ni aportes?',
    correctAnswer: 8640,
    explanation:
      'Con capitalización compuesta el capital final es C_n = C_0·(1+i)^n, donde (1+i) = 1,20. Entonces 5000·1,2 = 6000 al primer año, 6000·1,2 = 7200 al segundo y 7200·1,2 = 8640 al tercero. Con interés simple, en cambio, el resultado sería 8000.',
  },
]

export const PREGUNTAS_DE_MUESTRA: Record<NivelDeMuestra, Question[]> = {
  Primario: PRIMARIO,
  Secundario: SECUNDARIO,
  Superior: SUPERIOR,
}

export function preguntasDeMuestra(nivel: NivelDeMuestra): Question[] {
  return PREGUNTAS_DE_MUESTRA[nivel]
}
