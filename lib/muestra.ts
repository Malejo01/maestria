/**
 * AG8: el cuestionario de muestra para quien todavía no tiene cuenta.
 *
 * Quince preguntas fijas, cinco por nivel, escritas y revisadas a mano. Sin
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
    question: 'Tenés 24 figuritas y las repartís en partes iguales entre 6 amigos. ¿Cuántas figuritas le tocan a cada uno?',
    options: ['3', '4', '5', '6'],
    correctAnswer: 1,
    explanation:
      'Repartir en partes iguales es dividir: 24 ÷ 6 = 4, porque 6 × 4 = 24. A cada amigo le tocan 4 figuritas.',
  },
  {
    id: 'muestra-primario-2',
    type: 'true_false',
    topic: 'comparar-numeros',
    topicName: 'Comparar números',
    question: 'El número 7 es mayor que el resultado de 5 + 3.',
    correctAnswer: false,
    explanation: 'Primero hacemos la suma: 5 + 3 = 8. Como 7 es menor que 8, la afirmación es falsa.',
  },
  {
    id: 'muestra-primario-3',
    type: 'numeric',
    topic: 'multiplicacion',
    topicName: 'Multiplicar',
    question: 'Una caja trae 12 lápices. ¿Cuántos lápices hay en 5 cajas iguales?',
    correctAnswer: 60,
    explanation: 'Cinco cajas con 12 lápices cada una son 5 × 12 = 60 lápices. También podés sumar 12 cinco veces.',
  },
  {
    id: 'muestra-primario-4',
    type: 'multiple_choice',
    topic: 'sustantivos',
    topicName: 'Clases de palabras',
    question: '¿Cuál de estas palabras es un sustantivo?',
    options: ['correr', 'rápido', 'mesa', 'azul'],
    correctAnswer: 2,
    explanation:
      'Un sustantivo nombra personas, animales, cosas o lugares: «mesa» es una cosa. «Correr» es un verbo, y «rápido» y «azul» cuentan cómo es algo (son adjetivos).',
  },
  {
    id: 'muestra-primario-5',
    type: 'true_false',
    topic: 'plantas',
    topicName: 'Las plantas',
    question: 'Las plantas necesitan luz para fabricar su alimento.',
    correctAnswer: true,
    explanation:
      'Las hojas usan la luz del sol, el agua y el aire para fabricar su alimento. Ese proceso se llama fotosíntesis, y por eso una planta sin luz se debilita.',
  },
]

const SECUNDARIO: Question[] = [
  {
    id: 'muestra-secundario-1',
    type: 'multiple_choice',
    topic: 'ecuaciones',
    topicName: 'Ecuaciones de primer grado',
    question: 'Resolvé la ecuación 2x + 5 = 17. ¿Cuánto vale x?',
    options: ['x = 4', 'x = 5', 'x = 6', 'x = 11'],
    correctAnswer: 2,
    explanation:
      'Primero restamos 5 de los dos lados: 2x = 12. Después dividimos por 2: x = 6. Para comprobar: 2 · 6 + 5 = 17.',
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
    question: 'La Declaración de la Independencia de las Provincias Unidas se firmó en 1816.',
    correctAnswer: true,
    explanation:
      'El Congreso reunido en Tucumán declaró la Independencia el 9 de julio de 1816, y por eso esa fecha es feriado nacional.',
  },
  {
    id: 'muestra-secundario-4',
    type: 'multiple_choice',
    topic: 'velocidad',
    topicName: 'Velocidad media',
    question: 'Un auto recorre 150 km en 2 horas yendo siempre a la misma velocidad. ¿Cuál es su velocidad?',
    options: ['60 km/h', '75 km/h', '100 km/h', '300 km/h'],
    correctAnswer: 1,
    explanation:
      'La velocidad es la distancia dividida por el tiempo: 150 km ÷ 2 h = 75 km/h. Los 300 km/h salen de multiplicar en vez de dividir.',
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
    question: '¿Cuál es la derivada de f(x) = x³ respecto de x?',
    options: ['x²', '3x²', '3x', 'x⁴/4'],
    correctAnswer: 1,
    explanation:
      'La regla de la potencia dice que la derivada de xⁿ es n · xⁿ⁻¹. Con n = 3 queda 3x². La opción x⁴/4 es una primitiva, no la derivada.',
  },
  {
    id: 'muestra-superior-2',
    type: 'numeric',
    topic: 'promedio',
    topicName: 'Media aritmética',
    question: 'El promedio de 5 notas es 7,4. Cuatro de ellas son 6, 8, 7 y 9. ¿Cuál es la quinta nota?',
    correctAnswer: 7,
    explanation:
      'Si el promedio de 5 notas es 7,4, la suma total es 5 × 7,4 = 37. Las cuatro conocidas suman 6 + 8 + 7 + 9 = 30, así que la que falta es 37 − 30 = 7.',
  },
  {
    id: 'muestra-superior-3',
    type: 'true_false',
    topic: 'probabilidad',
    topicName: 'Eventos independientes',
    question: 'Si dos eventos son independientes, la probabilidad de que ocurran los dos es la suma de sus probabilidades.',
    correctAnswer: false,
    explanation:
      'Para eventos independientes se multiplican las probabilidades: P(A y B) = P(A) · P(B). Por ejemplo, sacar cara en dos monedas es 0,5 · 0,5 = 0,25, no 1.',
  },
  {
    id: 'muestra-superior-4',
    type: 'multiple_choice',
    topic: 'bases-de-datos',
    topicName: 'Bases de datos relacionales',
    question: 'En una tabla de una base de datos relacional, ¿qué es la clave primaria?',
    options: [
      'Un campo (o conjunto de campos) que identifica de forma única cada registro',
      'La primera columna de la tabla, sea cual sea',
      'La contraseña con la que se accede a la tabla',
      'Un campo que se repite en todos los registros',
    ],
    correctAnswer: 0,
    explanation:
      'La clave primaria no puede repetirse ni quedar vacía, y por eso permite encontrar un registro puntual. No depende de la posición de la columna.',
  },
  {
    id: 'muestra-superior-5',
    type: 'numeric',
    topic: 'interes-compuesto',
    topicName: 'Interés compuesto',
    question: 'Invertís $10000 al 10 % anual con interés compuesto. ¿Cuántos pesos tenés después de 2 años?',
    correctAnswer: 12100,
    explanation:
      'Cada año el capital se multiplica por 1,10. Al primer año tenés 10000 × 1,10 = 11000, y al segundo 11000 × 1,10 = 12100 pesos. Con interés simple serían 12000.',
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
