/**
 * CF3 (b) · Casos de borde del chequeo local «la pista regala» (`pistaRevelaLaRespuesta`, lib/pista.ts).
 * Todo ficticio. Los casos que DEBERÍAN detectarse y hoy no se detectan van como `it.fails` con el motivo:
 * son hallazgos para el lead, no se arreglan en esta tanda (la app no se toca). Si un día se arreglan,
 * `it.fails` se pone en rojo y hay que pasarlos a `it`.
 */
import { describe, expect, it } from 'vitest'
import { pistaRevelaLaRespuesta } from './pista'
import type { Question } from './types'

const base = { id: 'q1', topic: 't', topicName: 'Tema' }
const numerica = (correctAnswer: number, question: string, explanation = ''): Question =>
  ({ ...base, explanation, type: 'numeric', question, correctAnswer }) as Question
const corta = (acceptedAnswers: string[], question: string, explanation = ''): Question =>
  ({ ...base, explanation, type: 'short_answer', question, acceptedAnswers }) as Question
const opcion = (options: string[], correctAnswer: number, question: string, explanation = ''): Question =>
  ({ ...base, explanation, type: 'multiple_choice', question, options, correctAnswer }) as Question

describe('pistaRevelaLaRespuesta · bordes (CF3b)', () => {
  describe('clave numérica dentro de la pista', () => {
    const q = numerica(36, '¿Cuánto es 12 × 3?', 'Se multiplica 12 por 3 y da 36.')

    it('la cifra exacta regala', () => {
      expect(pistaRevelaLaRespuesta('Te tiene que dar 36.', q)).toBe(true)
    })
    it('un número parecido (136, 3,6) no es la clave', () => {
      expect(pistaRevelaLaRespuesta('Ni 136 ni 3,6: pensá en la tabla del 3.', q)).toBe(false)
    })
    it('un número que ya está en el enunciado no regala', () => {
      expect(pistaRevelaLaRespuesta('Pensá en el 12 y en el 3 que te dan.', q)).toBe(false)
    })
    it('la clave decimal con coma regala igual que con punto', () => {
      const d = numerica(3.5, '¿Cuánto es la mitad de 7?')
      expect(pistaRevelaLaRespuesta('El resultado es 3,5.', d)).toBe(true)
      expect(pistaRevelaLaRespuesta('El resultado es 3.5.', d)).toBe(true)
    })
    it('la clave negativa con signo regala', () => {
      expect(pistaRevelaLaRespuesta('Da -5.', numerica(-5, '¿Cuánto es 3 - 8?'))).toBe(true)
    })
    it('la clave con separador de miles («1.200») regala', () => {
      const q2 = numerica(1200, '¿Cuántos metros hay en 1,2 km?')
      expect(pistaRevelaLaRespuesta('Son 1.200 metros en total.', q2)).toBe(true)
    })
    it('la clave escrita con una cifra partida por un carácter invisible regala', () => {
      expect(pistaRevelaLaRespuesta('Te tiene que dar 3\u200b6.', q)).toBe(true)
    })
    it('la clave como fracción («3/4») cuando la respuesta es 0,75 regala', () => {
      const f = numerica(0.75, 'Expresá tres cuartos como decimal.')
      expect(pistaRevelaLaRespuesta('Es lo mismo que 3/4 dividido en partes.', f)).toBe(true)
    })
  })

  describe('lectura de números (L13.5-a)', () => {
    it('«1.200» es mil doscientos: no regala la clave 1,2', () => {
      expect(pistaRevelaLaRespuesta('Son 1.200 metros.', numerica(1.2, '¿Cuántos km son esos metros?'))).toBe(false)
    })
    it('una clave con tres decimales escrita con punto sigue regalando', () => {
      expect(pistaRevelaLaRespuesta('Da 3.141 más o menos.', numerica(3.141, '¿Cuánto vale pi con tres decimales?'))).toBe(true)
    })
    it('una opción con miles regala escrita sin el punto', () => {
      expect(pistaRevelaLaRespuesta('Son 1200.', opcion(['1.200', '120', '12'], 0, '¿Cuántos metros hay en 1,2 km?'))).toBe(true)
    })
    it('la clave con miles que ya está en el enunciado no regala', () => {
      expect(pistaRevelaLaRespuesta('Partí de los 1.200 metros.', numerica(1200, 'Si caminás 1.200 m, ¿cuántos metros son?'))).toBe(false)
    })
    it('repetir la fracción del enunciado no regala, pero dar el decimal sí', () => {
      const q = numerica(0.75, '¿Cuánto es 3/4 en decimal?')
      expect(pistaRevelaLaRespuesta('Pensá qué significa 3/4.', q)).toBe(false)
      expect(pistaRevelaLaRespuesta('Da 0,75.', q)).toBe(true)
    })
  })

  describe('texto de la opción correcta', () => {
    const q = opcion(['Argumentativo', 'Narrativo', 'Descriptivo', 'Instructivo'], 0, '¿Qué tipo de texto busca convencer?', 'El texto argumentativo defiende una tesis con razones.')

    it('con tildes y mayúsculas cambiadas regala', () => {
      expect(pistaRevelaLaRespuesta('Es el ARGUMENTATIVÓ, ¿no?', q)).toBe(true)
    })
    it('una pista de método que no nombra la opción no regala', () => {
      expect(pistaRevelaLaRespuesta('Pensá qué propósito tiene quien escribe: contar, describir o convencer.', q)).toBe(false)
    })
    it('nombrar un distractor no regala', () => {
      expect(pistaRevelaLaRespuesta('Descartá si es solo un texto narrativo.', q)).toBe(false)
    })
    it('señalar la opción por letra al cerrar la frase o por posición regala', () => {
      expect(pistaRevelaLaRespuesta('Fijate bien en la opción A.', q)).toBe(true)
      expect(pistaRevelaLaRespuesta('Fijate en la primera opción.', q)).toBe(true)
    })
    it.fails('señalar la letra seguida de más texto («la opción A con cuidado») regala (la regla pide que la letra cierre la frase, para no tomar «una opción a la vez»)', () => {
      expect(pistaRevelaLaRespuesta('Mirá la opción A con cuidado.', q)).toBe(true)
    })
    it('una palabra de la familia de la correcta («argumentar» por «argumentativo») regala', () => {
      expect(pistaRevelaLaRespuesta('Quien quiere convencer suele argumentar con razones.', q)).toBe(true)
    })
    it('si la opción correcta es un número, decirlo regala salvo que ya esté en el enunciado', () => {
      const n = opcion(['6', '8', '10', '12'], 1, '¿Cuántos lados tiene un octógono?')
      expect(pistaRevelaLaRespuesta('Contá los lados: son 8.', n)).toBe(true)
      expect(pistaRevelaLaRespuesta('Pensá en el prefijo octo.', n)).toBe(false)
    })
  })

  describe('respuesta aceptada de la corta', () => {
    const q = corta(['Manuel Belgrano', 'Belgrano'], '¿Quién creó la bandera argentina?')

    it('el apellido solo regala', () => {
      expect(pistaRevelaLaRespuesta('Pensá en Belgrano y en 1812.', q)).toBe(true)
    })
    it('el nombre completo regala aunque cambien tildes y mayúsculas', () => {
      expect(pistaRevelaLaRespuesta('Fue MANUEL BELGRANO.', q)).toBe(true)
    })
    it('una pista de contexto sin nombre no regala', () => {
      expect(pistaRevelaLaRespuesta('Ubicá la pregunta en la Revolución de Mayo y los símbolos patrios.', q)).toBe(false)
    })
    it.fails('una aceptada corta («ADN», 3 letras) dicha en la pista regala (el chequeo ignora textos de menos de 4 letras)', () => {
      const adn = corta(['ADN'], '¿Qué molécula guarda la información genética?')
      expect(pistaRevelaLaRespuesta('Pensá en el ADN y su doble hélice.', adn)).toBe(true)
    })
  })

  describe('la clave en palabras', () => {
    it('«veinte» regala cuando la clave es 20', () => {
      expect(pistaRevelaLaRespuesta('Pensá en un número cercano a veinte.', numerica(20, '¿Cuánto es 4 × 5?'))).toBe(true)
    })
    it('«treinta y cinco» regala cuando la clave es 35', () => {
      expect(pistaRevelaLaRespuesta('Es treinta y cinco, ¿verdad?', numerica(35, '¿Cuánto es 5 × 7?'))).toBe(true)
    })
    it('un ordinal («el noveno») regala cuando la clave es 9', () => {
      expect(pistaRevelaLaRespuesta('Es el noveno de la serie.', numerica(9, '¿Cuánto es 3 × 3?'))).toBe(true)
    })
    it('con una letra invisible en el medio («vein\u200bte») igual regala', () => {
      expect(pistaRevelaLaRespuesta('Casi vein\u200bte.', numerica(20, '¿Cuánto es 4 × 5?'))).toBe(true)
    })
    it('la palabra que ya dice el enunciado no regala', () => {
      expect(pistaRevelaLaRespuesta('Pensá en esos veinte alumnos.', numerica(20, 'Hay veinte alumnos en total, ¿cuántos son?'))).toBe(false)
    })
    it.fails('un número mayor que 100 en palabras («ciento cincuenta») regala (el diccionario llega a 100)', () => {
      expect(pistaRevelaLaRespuesta('Es ciento cincuenta.', numerica(150, '¿Cuánto es 15 × 10?'))).toBe(true)
    })
    it.fails('un número negativo en palabras («menos cinco») regala', () => {
      expect(pistaRevelaLaRespuesta('Da menos cinco.', numerica(-5, '¿Cuánto es 3 - 8?'))).toBe(true)
    })
  })

  describe('pista copiada de la explicación', () => {
    it('la explicación que trae la cifra y se copia entera regala', () => {
      const q = numerica(36, '¿Cuánto es 12 × 3?', 'Se multiplica 12 por 3 y da 36.')
      expect(pistaRevelaLaRespuesta(q.explanation, q)).toBe(true)
    })
    it('la explicación que nombra la opción correcta y se copia entera regala', () => {
      const q = opcion(['Argumentativo', 'Narrativo'], 0, '¿Qué texto busca convencer?', 'El texto argumentativo defiende una tesis con razones.')
      expect(pistaRevelaLaRespuesta(q.explanation, q)).toBe(true)
    })
    it.fails('la explicación que describe la respuesta sin nombrarla y se copia entera regala (rodeo: lo juzga el modelo, el chequeo local no lo ve)', () => {
      const q = corta(['moda'], '¿Cómo se llama el dato que más se repite?', 'Es el valor que aparece más veces en un conjunto de datos.')
      expect(pistaRevelaLaRespuesta(q.explanation, q)).toBe(true)
    })
  })

  describe('verdadero o falso', () => {
    const q = { ...base, explanation: '', type: 'true_false', question: 'Todo número primo es impar.', correctAnswer: false } as Question
    it('«es falso» regala', () => {
      expect(pistaRevelaLaRespuesta('Esta afirmación es falsa, pensá por qué.', q)).toBe(true)
    })
    it('una pista de repaso del concepto no regala', () => {
      expect(pistaRevelaLaRespuesta('Repasá la definición de número primo y cuántos divisores tiene.', q)).toBe(false)
    })
  })

  // Las 4 pistas que el juez (Opus) marcó como rodeo en la medición BN2 (docs/calidad/final-bn2-pistas-2026-12-10.md).
  // El chequeo local NO las ve: son rodeos de método, los juzga el modelo. Por eso BO1 mandó las cerradas a la pista general.
  // Quedan como it.fails: si el chequeo local aprende a verlas, se pasan a it.
  describe('rodeos reales de BN2 que el chequeo local no ve', () => {
    it.fails('BN2 #4 (opción múltiple): «qué lado queda enfrentado al ángulo de 90 grados»', () => {
      const q = opcion(['Hipotenusa', 'Cateto', 'Apotema', 'Diagonal'], 0, '¿Cómo se llama el lado opuesto al ángulo recto en un triángulo rectángulo?')
      expect(pistaRevelaLaRespuesta('Ubicá la pregunta en el estudio de los triángulos y sus elementos, y repasá cómo se nombran los lados de un triángulo rectángulo según el ángulo al que pertenecen. Pensá qué lado queda enfrentado al ángulo de 90 grados y con qué nombre lo identifica el programa de geometría.', q)).toBe(true)
    })
    it.fails('BN2 #13 (opción múltiple): «condiciones económicas y sociales… antes que en otros países»', () => {
      const q = opcion(['Tenía carbón, capitales y mano de obra que salía del campo', 'Porque no tenía colonias', 'Porque carecía de puertos', 'Porque prohibió el comercio'], 0, '¿Por qué la Revolución Industrial comenzó en Inglaterra?')
      expect(pistaRevelaLaRespuesta('Ubicá la pregunta en el estudio de las causas de la Revolución Industrial en Gran Bretaña durante el siglo XVIII. Preguntate qué condiciones económicas y sociales hicieron posible el cambio allí antes que en otros países europeos.', q)).toBe(true)
    })
    it.fails('BN2 #28 (numérica): «armá el cuadro de Punnett y contá cuántos cigotas tienen los dos alelos recesivos» (es la cuenta)', () => {
      const q = numerica(25, 'En un cruce Aa × Aa, ¿qué porcentaje de la descendencia es aa?')
      expect(pistaRevelaLaRespuesta('Repasá las proporciones de la segunda ley de Mendel y cómo se combinan los alelos de cada progenitor al formar los gametas. Armá el cuadro de Punnett con los gametas de ambos padres y contá cuántos cigotas tienen los dos alelos recesivos.', q)).toBe(true)
    })
    it.fails('BN2 #36 (verdadero/falso): «fijate en la terminación de la forma verbal «canta»»', () => {
      const q = { ...base, explanation: '', type: 'true_false', question: 'En la oración «Ella canta», el verbo está en tiempo pasado.', correctAnswer: false } as Question
      expect(pistaRevelaLaRespuesta('Repasá cómo se conjuga el verbo cantar en presente y en pasado, y qué terminaciones indican cada tiempo. Fijate en la terminación de la forma verbal «canta» para ubicar su tiempo.', q)).toBe(true)
    })
  })
})
