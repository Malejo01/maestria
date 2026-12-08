import { describe, expect, it } from 'vitest'
import { limpiarPista, mandaAMaterialQueNoExiste, palabrasDelNumero, pistaPermitida, pistaRevelaLaRespuesta } from './pista'
import { MARCA_REINTENTO } from './pista-ia'
import type { Question } from './types'

const base = { id: 'q1', topic: 't', topicName: 'Tema', explanation: '' }

describe('pistaPermitida', () => {
  it('sí en la práctica libre, la práctica extra y la práctica del día', () => {
    expect(pistaPermitida(undefined)).toBe(true)
    expect(pistaPermitida({})).toBe(true)
    expect(pistaPermitida({ practicaExtraId: 3, practicaDeTarea: 9 })).toBe(true)
    expect(pistaPermitida({ autodidacta: { tipo: 'practica' } })).toBe(true)
  })
  it('AS3: en una tarea sí, salvo diagnóstico, vista previa, tiempo límite o sin la 063', () => {
    expect(pistaPermitida({ assignmentId: 1, tipo: 'tarea', pistasEnTareas: true })).toBe(true)
    expect(pistaPermitida({ assignmentId: 1, pistasEnTareas: true })).toBe(true)
    expect(pistaPermitida({ assignmentId: 1, tipo: 'diagnostico', pistasEnTareas: true })).toBe(false)
    expect(pistaPermitida({ assignmentId: 1, tipo: 'tarea', pistasEnTareas: true, previewOnly: true })).toBe(false)
    expect(pistaPermitida({ assignmentId: 1, tipo: 'tarea', pistasEnTareas: true, limiteMinutos: 30 })).toBe(false)
    expect(pistaPermitida({ assignmentId: 1, tipo: 'tarea', pistasEnTareas: false })).toBe(false)
    expect(pistaPermitida({ assignmentId: 1, tipo: 'tarea' })).toBe(false)
  })
  it('nunca en diagnósticos, simulacros ni en la vista previa', () => {
    expect(pistaPermitida({ assignmentId: 1 })).toBe(false)
    expect(pistaPermitida({ devolucion: 'al_final' })).toBe(false)
    expect(pistaPermitida({ limiteMinutos: 40 })).toBe(false)
    expect(pistaPermitida({ autodidacta: { tipo: 'diagnostico' } })).toBe(false)
    expect(pistaPermitida({ autodidacta: { tipo: 'simulacro' } })).toBe(false)
    expect(pistaPermitida({ previewOnly: true })).toBe(false)
  })
})

describe('pistaRevelaLaRespuesta', () => {
  const mc = { ...base, type: 'multiple_choice', question: '¿Qué tipo de texto busca convencer?', options: ['Argumentativo', 'Narrativo', 'Descriptivo', 'Instructivo'], correctAnswer: 0 } as Question
  it('la opción correcta, con o sin tildes ni mayúsculas', () => {
    expect(pistaRevelaLaRespuesta('Pensá en el texto ARGUMENTATIVO.', mc)).toBe(true)
    expect(pistaRevelaLaRespuesta('Pensá en qué busca el autor: ¿contar, describir o convencer?', mc)).toBe(false)
  })
  it('señalar una opción por letra, número o posición la regala', () => {
    for (const p of [
      'Fijate en la opción A.',
      'Creo que la alternativa 1 es la que buscás.',
      'Mirá la letra c, parece buena.',
      'Probá con la segunda opción.',
      'La última opción tiene la clave.',
      'Es la opción primera, seguro.',
    ]) {
      expect(pistaRevelaLaRespuesta(p, mc), p).toBe(true)
    }
  })
  it('hablar de opciones en general no es señalar una', () => {
    for (const p of [
      'Leé todas las opciones con calma y pensá qué busca el autor.',
      'Podés resolverlo una opción a la vez, descartando por razonamiento.',
      'Pensá en qué busca el autor: ¿contar, describir o convencer?',
    ]) {
      expect(pistaRevelaLaRespuesta(p, mc), p).toBe(false)
    }
  })
  const num = { ...base, type: 'numeric', question: '¿Cuánto es 12 × 3?', correctAnswer: 36 } as Question
  it('el número de la numérica, salvo que ya esté en el enunciado', () => {
    expect(pistaRevelaLaRespuesta('Da 36.', num)).toBe(true)
    expect(pistaRevelaLaRespuesta('Podés pensarlo como 12 + 12 + 12.', num)).toBe(false)
    expect(pistaRevelaLaRespuesta('Es 36,0', num)).toBe(true)
  })
  it('una respuesta corta numérica se mira como número', () => {
    const corta = { ...base, type: 'short_answer', question: 'Resolvé 2x = 8', acceptedAnswers: ['4', 'x = 4'] } as Question
    expect(pistaRevelaLaRespuesta('Dividí los dos lados por 2.', corta)).toBe(false)
    expect(pistaRevelaLaRespuesta('x vale 4.', corta)).toBe(true)
  })
  it('verdadero o falso dicho de frente', () => {
    const vf = { ...base, type: 'true_false', question: 'El sol es una estrella.', correctAnswer: true } as Question
    expect(pistaRevelaLaRespuesta('La afirmación es verdadera.', vf)).toBe(true)
    expect(pistaRevelaLaRespuesta('Pensá en qué produce luz propia.', vf)).toBe(false)
  })
})

describe('limpiarPista', () => {
  it('saca el markdown y pone tope', () => {
    expect(limpiarPista('**Ojo**  con\nel signo')).toBe('Ojo con el signo')
    expect(limpiarPista('a'.repeat(500))).toHaveLength(280)
    expect(limpiarPista('Usá la tabla del ocho. 🔢')).toBe('Usá la tabla del ocho.')
  })
  it('saca también las banderas', () => {
    expect(limpiarPista('Pensá en el país \u{1F1E6}\u{1F1F7} y su capital.')).toBe('Pensá en el país y su capital.')
    expect(limpiarPista('\u{1F1E8}\u{1F1F1} Fijate en el mapa.')).toBe('Fijate en el mapa.')
  })
})

describe('número dicho en palabras u ordinal', () => {
  const num = (correctAnswer: number, question = '¿Qué número es seven?') => ({ ...base, type: 'numeric', question, correctAnswer } as Question)
  it('rechaza la pista que dice la respuesta en palabras o como ordinal', () => {
    expect(pistaRevelaLaRespuesta('¿Qué cantidad te marca el séptimo dedo?', num(7))).toBe(true)
    expect(pistaRevelaLaRespuesta('Es lo que cuentan los días de la semana: siete.', num(7))).toBe(true)
    expect(pistaRevelaLaRespuesta('Contá hasta la séptima.', num(7))).toBe(true)
    expect(pistaRevelaLaRespuesta('Son treinta y cinco en total.', num(35))).toBe(true)
    expect(pistaRevelaLaRespuesta('Piensa en veintiséis letras menos una.', num(26))).toBe(true)
    expect(pistaRevelaLaRespuesta('Un siglo son cien años.', num(100))).toBe(true)
    expect(pistaRevelaLaRespuesta('Una docena son doce.', num(12))).toBe(true)
  })
  it('sin falsos positivos: otras cifras, 1 y 2 sueltos, o lo que ya dice el enunciado', () => {
    expect(pistaRevelaLaRespuesta('Pensá en cuántos dedos tiene una mano y en qué cosa más sumás.', num(7))).toBe(false)
    expect(pistaRevelaLaRespuesta('Primero fijate el signo; después hacé un paso por vez.', num(1))).toBe(false)
    expect(pistaRevelaLaRespuesta('Probá en dos pasos.', num(2))).toBe(false)
    expect(pistaRevelaLaRespuesta('Es casi siete, pero uno menos.', num(6))).toBe(false)
    expect(pistaRevelaLaRespuesta('Contá los siete días.', num(7, '¿Cuántos días tiene una semana? (siete o cuántos)'))).toBe(false)
    expect(pistaRevelaLaRespuesta('Un número entero, no una fracción.', num(3.5))).toBe(false)
  })
  it('también cuando la respuesta es una opción o un texto numérico', () => {
    const mcNum = { ...base, type: 'multiple_choice', question: '¿Cuántos lados tiene un octógono?', options: ['6', '8', '10', '12'], correctAnswer: 1 } as Question
    expect(pistaRevelaLaRespuesta('Es un número par, ocho de ellos.', mcNum)).toBe(true)
    expect(pistaRevelaLaRespuesta('Mirá el prefijo octo: ¿cuántos brazos tiene un pulpo?', mcNum)).toBe(false)
  })
  it('palabrasDelNumero', () => {
    expect(palabrasDelNumero(7)).toEqual(expect.arrayContaining(['siete', 'septimo', 'septima']))
    expect(palabrasDelNumero(57)).toEqual(['cincuenta y siete'])
    expect(palabrasDelNumero(2)).toEqual([])
    expect(palabrasDelNumero(101)).toEqual([])
    expect(palabrasDelNumero(2.5)).toEqual([])
  })
})

describe('«se llama igual» (señalar por parecido con el enunciado)', () => {
  const cba = { ...base, type: 'multiple_choice', question: '¿Cuál es la capital de la provincia de Córdoba?', options: ['Rosario', 'Córdoba', 'Santa Fe', 'Mendoza'], correctAnswer: 1 } as Question
  it('rechaza «se llama igual», «mismo nombre», «coincide con» si una opción repite una palabra del enunciado', () => {
    for (const p of [
      'Fijate cuál de las opciones se llama igual que la provincia.',
      'Una de las opciones tiene el mismo nombre que la provincia.',
      'Hay una opción que comparte nombre con la provincia.',
    ]) {
      expect(pistaRevelaLaRespuesta(p, { ...cba, options: ['Rosario', 'Capital de Córdoba', 'Santa Fe', 'Mendoza'] } as Question), p).toBe(true)
    }
  })
  it('no dispara si ninguna opción comparte palabra con el enunciado, ni sin esas frases', () => {
    const sin = { ...cba, question: '¿Cuál es la capital de Santa Fe?', options: ['Rosario', 'La Plata', 'Paraná', 'Mendoza'] } as Question
    expect(pistaRevelaLaRespuesta('Una ciudad que se llama igual que una calle céntrica.', sin)).toBe(false)
    expect(pistaRevelaLaRespuesta('Repasá en el mapa político qué ciudades son capitales provinciales.', cba)).toBe(false)
  })
})

describe('«se llama igual»: sin falsos positivos', () => {
  const cba = (correctAnswer: number) =>
    ({ ...base, type: 'multiple_choice', question: '¿Cuál es la capital de la provincia de Córdoba?', options: ['Rosario', 'Córdoba', 'Santa Fe', 'Mendoza'], correctAnswer }) as Question
  it('«coincide con el dato» sin hablar de las opciones no señala nada', () => {
    const plantas = { ...base, type: 'multiple_choice', question: '¿Qué pasa con la raíz cuadrada en las plantas?', options: ['Raíz cuadrada', 'Oxígeno', 'Nitrógeno', 'Hidrógeno'], correctAnswer: 1 } as Question
    expect(pistaRevelaLaRespuesta('Qué pasa con la raíz cuadrada: ¿coincide con el dato?', plantas)).toBe(false)
  })
  it('«se escribe igual en inglés» sin hablar de las opciones no señala nada', () => {
    const ing = { ...base, type: 'multiple_choice', question: '¿Cómo se dice animal en inglés?', options: ['Pet', 'Animal', 'Beast', 'Creature'], correctAnswer: 1 } as Question
    expect(pistaRevelaLaRespuesta('Pensá en la palabra: se escribe igual en inglés, salvo la pronunciación.', ing)).toBe(false)
  })
  it('si sólo un distractor se parece al enunciado (la correcta no), no se rechaza', () => {
    expect(pistaRevelaLaRespuesta('Una de las opciones se llama igual que la provincia, pero no es la que buscás.', cba(2))).toBe(false)
  })
  it('el caso Córdoba (la correcta se llama como el enunciado y la pista habla de las opciones) se rechaza', () => {
    expect(pistaRevelaLaRespuesta('Fijate cuál de las opciones se llama igual que la provincia.', cba(1))).toBe(true)
  })
})

describe('mandaAMaterialQueNoExiste', () => {
  it('detecta el material de clase inventado (ejemplos reales de la iteración 2)', () => {
    for (const p of [
      'Revisá la lista que pegamos en la carpeta.',
      'Fijate en el esquema del sistema solar que pegamos en el cuaderno.',
      'Mirá la línea de tiempo que armamos.',
      'Pensá en lo que vimos en clase.',
      'Repasá tus apuntes de la unidad 3.',
      'Buscá en tu cuaderno cómo se hacía.',
      'Repasá el material de la unidad 2.',
      'Consultá tu libro de texto.',
      'Revisá lo que hicimos la clase pasada.',
    ]) {
      expect(mandaAMaterialQueNoExiste(p), p).toBe(true)
    }
  })
  it('no confunde conceptos con material: lista de opciones, esquema de la oración, unidad de medida', () => {
    for (const p of [
      'Mirá la lista de opciones y descartá las que no tengan sentido.',
      'Repasá el esquema de la oración: sujeto, verbo y complemento.',
      'Fijate en qué unidad de medida está expresado el dato.',
      'Pensá si la unidad derivada se arma con otras dos.',
      'Repasá las clases de triángulos según sus lados.',
      'Pensá en cómo se arma una tabla de multiplicar.',
      'Buscá en el enunciado qué dato te falta.',
      'Recordá qué pasa con el material que conduce la electricidad.',
      'Fijate en la unidad de fuerza del sistema internacional y cómo se deriva.',
      'Hacé un dibujo de la situación y marcá los datos.',
    ]) {
      expect(mandaAMaterialQueNoExiste(p), p).toBe(false)
    }
  })
})

describe('rodeos: la pista arma o describe la respuesta', () => {
  const raiz = { ...base, type: 'numeric', question: '¿Cuánto es 144 ÷ 12?', correctAnswer: 12 } as Question
  it('«por sí mismo» / «raíz» cuando la respuesta es la raíz de un número del enunciado', () => {
    expect(pistaRevelaLaRespuesta('Pensá qué número multiplicado por sí mismo te da ese resultado.', raiz)).toBe(true)
    // Sin cuadrado perfecto en el enunciado, la misma frase no regala nada.
    expect(pistaRevelaLaRespuesta('Pensá qué número multiplicado por sí mismo te acerca.', { ...raiz, question: '¿Cuánto es 150 ÷ 10?', correctAnswer: 15 } as Question)).toBe(false)
    expect(pistaRevelaLaRespuesta('Pensá en cuántas veces entra el 12 en el 144.', { ...raiz, correctAnswer: 11 } as Question)).toBe(false)
  })
  const rio = { ...base, type: 'multiple_choice', question: '¿Cuál es el río más largo de Sudamérica?', options: ['Amazonas', 'Paraná', 'Orinoco', 'Magdalena'], correctAnswer: 0 } as Question
  it('una palabra de la misma familia que la respuesta (≥5 letras de prefijo) la regala', () => {
    expect(pistaRevelaLaRespuesta('Atraviesa la mayor parte de la llanura amazónica.', rio)).toBe(true)
    expect(pistaRevelaLaRespuesta('Pensá en cuál desemboca en el Atlántico y atraviesa selvas tropicales.', rio)).toBe(false)
  })
  it('si el enunciado ya usa esa familia, no regala nada', () => {
    const q = { ...rio, question: '¿Cuál es el río amazónico más largo?', options: ['Amazonas', 'Napo', 'Putumayo', 'Madeira'] } as Question
    expect(pistaRevelaLaRespuesta('Pensá en la región amazónica y sus afluentes.', q)).toBe(false)
  })
  it('un ordinal de posición («el tercer planeta») regala; un «tercer paso» no', () => {
    const tierra = { ...base, type: 'multiple_choice', question: '¿En qué planeta vivimos?', options: ['Marte', 'Tierra', 'Venus', 'Júpiter'], correctAnswer: 1 } as Question
    expect(pistaRevelaLaRespuesta('Buscá el tercer planeta desde el Sol.', tierra)).toBe(true)
    expect(pistaRevelaLaRespuesta('Contá los planetas interiores, en el orden de las órbitas.', tierra)).toBe(false)
    expect(pistaRevelaLaRespuesta('Hacé el tercer paso: comparar las órbitas.', tierra)).toBe(false)
  })
})

describe('correcciones del revisor (AJ3)', () => {
  it('1. «unidad de X» y «constructor de clase» ya no cuentan como material; «unidad N» y «lo que vimos en clase» sí', () => {
    for (const p of ['Recordá la unidad de la fuerza y cómo se deriva.', 'Repasá el constructor de clase y sus atributos.', 'Mirá la unidad de funciones como idea general.']) {
      expect(mandaAMaterialQueNoExiste(p), p).toBe(false)
    }
    expect(mandaAMaterialQueNoExiste('Repasá la unidad 4 del programa.')).toBe(true)
    expect(mandaAMaterialQueNoExiste('Recordá lo que anotamos en clase.')).toBe(true)
  })
  it('2. «armá la tabla que relaciona…» no es material; «la tabla que pegamos» sí', () => {
    expect(mandaAMaterialQueNoExiste('Armá la tabla que relaciona tiempo y distancia.')).toBe(false)
    expect(mandaAMaterialQueNoExiste('Mirá el resumen que explica cada paso.')).toBe(false)
    expect(mandaAMaterialQueNoExiste('Mirá la tabla que pegamos en el pizarrón.')).toBe(true)
    expect(mandaAMaterialQueNoExiste('Fijate en el mapa pegado en la carpeta.')).toBe(true)
  })
  const def = { ...base, type: 'multiple_choice', question: '¿Cuál es la definición de energía?', options: ['Definición de energía cinética', 'Fuerza', 'Masa', 'Peso'], correctAnswer: 0 } as Question
  it('3. «coincide con» solo no señala; con una palabra concreta de la correcta o «se llama igual», sí', () => {
    expect(pistaRevelaLaRespuesta('Fijate en cada opción y pensá si coincide con lo que significa el término.', def)).toBe(false)
    expect(pistaRevelaLaRespuesta('Mirá qué opción coincide con la palabra energía del enunciado.', def)).toBe(true)
    expect(pistaRevelaLaRespuesta('Hay una opción que tiene el mismo nombre que lo que se pregunta.', def)).toBe(true)
  })
  it('4. el ordinal que ya dice el enunciado no regala', () => {
    const q = { ...base, type: 'multiple_choice', question: '¿Qué planeta es el tercer planeta desde el Sol?', options: ['Marte', 'Tierra', 'Venus', 'Júpiter'], correctAnswer: 1 } as Question
    expect(pistaRevelaLaRespuesta('Pensá en el tercer planeta y en su distancia al Sol.', q)).toBe(false)
  })
  it('5. «raíz» y «al cuadrado» solas no regalan; «por sí mismo» sí, salvo que el enunciado ya hable de raíces', () => {
    const q = { ...base, type: 'numeric', question: '¿Cuánto es 144 ÷ 12?', correctAnswer: 12 } as Question
    expect(pistaRevelaLaRespuesta('Pensá si te sirve la raíz o elevar al cuadrado.', q)).toBe(false)
    expect(pistaRevelaLaRespuesta('Buscá el número que al cuadrado da el 144.', q)).toBe(true)
    expect(pistaRevelaLaRespuesta('Buscá el número que multiplicado por sí mismo da el 144.', q)).toBe(true)
    expect(pistaRevelaLaRespuesta('Buscá el número que multiplicado por sí mismo da el 144.', { ...q, question: '¿Cuál es la raíz cuadrada de 144?' } as Question)).toBe(false)
  })
  it('6. si el número ya está en el enunciado en cifras, decirlo en palabras no regala', () => {
    const q = { ...base, type: 'numeric', question: 'Si tenés 7 caramelos y comés 3, ¿cuántos quedan?', correctAnswer: 7 } as Question
    expect(pistaRevelaLaRespuesta('Partís de siete caramelos.', q)).toBe(false)
    expect(pistaRevelaLaRespuesta('Quedan siete.', { ...q, question: 'Si tenés 10 caramelos y comés 3, ¿cuántos quedan?' } as Question)).toBe(true)
  })
  it('7. MARCA_REINTENTO es lo que usa el prompt del reintento', () => {
    expect(MARCA_REINTENTO.length).toBeGreaterThan(10)
  })
  it('limpiarPista y la comparación sacan invisibles y controles (escritos como escapes)', () => {
    expect(limpiarPista('Pensá en la\u200B palabra\u00AD y\u2060 \uFEFFseguí\u0007 adelante.')).toBe('Pensá en la palabra y seguí adelante.')
    const q = { ...base, type: 'numeric', question: '¿Qué número es seven?', correctAnswer: 7 } as Question
    expect(pistaRevelaLaRespuesta('Es el sie\u200Bte de la semana.', q)).toBe(true)
    expect(limpiarPista('Línea uno\ny dos\tcon tab.')).toBe('Línea uno y dos con tab.')
  })
})
