import { describe, it, expect } from 'vitest'
import { consignaSinFormato, problemaDeFormato, REGLA_SIN_FORMATO } from './consigna-sin-formato'

const cae = (t: string) => expect(problemaDeFormato(t), t).not.toBeNull()
const pasa = (t: unknown) => expect(problemaDeFormato(t), String(t)).toBeNull()

describe('consigna-sin-formato · lo que cae (pide mirar algo que no se ve)', () => {
  it('el caso de producción de Lengua, con y sin Markdown', () => {
    const t = 'Indicá en cada caso si la palabra **subrayada** presenta polisemia u homonimia: «Fui al banco a sentarme».'
    expect(problemaDeFormato(t)).toBe('subrayado')
    expect(problemaDeFormato('Indicá si la palabra subrayada es polisémica.')).toBe('subrayado')
    expect(consignaSinFormato(t)).toBe(false)
  })

  it('subrayado en sus variantes, y la orden de subrayar', () => {
    cae('¿Qué función cumplen las palabras subrayadas en el texto?')
    cae('Identificá el sujeto del fragmento subrayado.')
    cae('Subrayá el verbo de la oración y clasificalo.')
  })

  it('negrita, cursiva y resaltado', () => {
    expect(problemaDeFormato('¿Cuál es el significado de la palabra en negrita?')).toBe('estilo')
    cae('Reemplazá la expresión en cursiva por un sinónimo.')
    cae('La frase resaltada es una metáfora. ¿Verdadero o falso?')
  })

  it('palabras en un color', () => {
    expect(problemaDeFormato('La palabra en rojo es un adjetivo. ¿Verdadero o falso?')).toBe('color')
    cae('Clasificá las palabras marcadas en azul.')
  })

  it('DB7 · color que remite a un formato que no está', () => {
    expect(problemaDeFormato('¿Qué indica la palabra en rojo?')).toBe('color')
    cae('Mirá lo resaltado en amarillo y decí qué significa.')
    expect(problemaDeFormato('Identificá la frase de color azul del texto.')).toBe('color')
    cae('¿Qué representa el cuadrado de color rojo?')
    cae('Las palabras coloreadas en verde, ¿son sustantivos?')
    cae('Leé la oración en gris y completala.')
    cae('¿Cuál es el significado de lo escrito en azul?')
  })

  it('imagen, gráfico, mapa o tabla que no están', () => {
    expect(problemaDeFormato('Observá la imagen y describí qué ocurre.')).toBe('recurso-visual')
    cae('Según el gráfico, ¿en qué año hubo más ventas?')
    cae('A partir del mapa, ubicá la capital.')
    cae('¿Qué muestra la siguiente tabla?')
    cae('En la imagen adjunta, ¿qué organelas se ven?')
    cae('Completá la tabla de arriba con los valores que faltan.')
    cae('La figura siguiente representa un circuito en serie. ¿Cuánto vale la corriente?')
  })

  it('un texto al que se remite sin escribirlo', () => {
    expect(problemaDeFormato('Leé el siguiente texto y decí cuál es la idea central.')).toBe('texto-ausente')
    cae('Según el fragmento, ¿qué siente el narrador?')
    cae('¿Cuál es el tema del poema siguiente?')
    cae('A partir del texto anterior, ¿qué conclusión se puede sacar?')
  })
})

describe('consigna-sin-formato · lo que NO cae (conservador a propósito)', () => {
  it('el recurso se nombra en abstracto o lo arma el alumno', () => {
    pasa('Armá un mapa conceptual con los temas de la unidad.')
    pasa('El mapa conceptual que armaste, ¿qué relaciones muestra entre los temas?')
    pasa('¿Qué elemento de la tabla periódica tiene número atómico 8?')
    pasa('¿Qué es una imagen poética?')
    pasa('Analizá la imagen sensorial del tercer verso: «el mar era un espejo quieto».')
    pasa('La imagen de marca de una empresa, ¿es un activo intangible?')
  })

  it('la función o los datos están escritos en la consigna', () => {
    pasa('Observá el gráfico de f(x) = 2x + 1. ¿Cuál es su ordenada al origen?')
    pasa('Según el gráfico de y = x^2, ¿en qué punto está el vértice?')
    pasa('Según la tabla:\n| x | y |\n| 1 | 2 |\n| 2 | 4 |\n¿Cuál es la constante de proporcionalidad?')
  })

  it('el formato se menciona como tema, no como algo para mirar', () => {
    pasa('¿Para qué se usa el subrayado al estudiar un texto?')
    pasa('Los títulos de libros se escriben en cursiva. ¿Verdadero o falso?')
    pasa('En un trabajo escrito, las palabras extranjeras van en cursiva. ¿Verdadero o falso?')
    pasa('¿Qué es una fotografía en color frente a una en blanco y negro?')
    pasa('El sustancia es de color rojo y se disuelve en agua. ¿Qué tipo de mezcla es?')
    // Revisión de BW: Informática/procesador de textos habla del formato como acción.
    pasa('¿Qué atajo de teclado pone el texto en negrita en un procesador?')
    pasa('¿Qué botón aplica el formato en cursiva a una palabra?')
    pasa('¿Con qué opción se convierte la selección en negrita?')
  })

  it('DB7 · el color como tema no cae', () => {
    pasa('¿De qué color es el cielo?')
    pasa('Nombrá los colores primarios.')
    pasa('El rojo es un color cálido. ¿Verdadero o falso?')
    pasa('Mezclá azul y amarillo: ¿qué color resulta?')
    pasa('¿Qué opciones de color ofrece un procesador de textos?')
    pasa('¿Qué color se obtiene al mezclar rojo y blanco?')
    pasa('Una flor de color rojo, ¿atrae a más insectos que una blanca?')
    pasa('¿Cuáles son los colores secundarios del círculo cromático?')
    pasa('Analizá los títulos de Rosa.')
    pasa('Comentá las líneas de Rosa Luxemburgo.')
    pasa('Los números en negro del balance, ¿son ganancias?')
    pasa('Clasificá los datos marcados con gris.')
  })

  it('el texto está en la consigna', () => {
    pasa('Leé el siguiente texto: «La ciudad dormía bajo la lluvia y nadie salió a la calle esa noche.» ¿Cuál es el ambiente?')
    pasa('Leé el siguiente fragmento:\nLa ciudad dormía bajo la lluvia y nadie salió a la calle esa noche.\n¿Cuál es el ambiente?')
    pasa('Según el texto: "La fotosíntesis ocurre en los cloroplastos de las células vegetales", ¿dónde ocurre?')
  })

  it('consignas comunes y valores raros', () => {
    pasa('¿Cuál es el sujeto de la oración «Los chicos juegan en el patio»?')
    pasa('En la siguiente oración, ¿cuál es el sujeto? «Los chicos juegan en el patio».')
    pasa('Indicá si la palabra "banco" presenta polisemia u homonimia.')
    pasa('')
    pasa(undefined)
    pasa(42)
  })
})

describe('REGLA_SIN_FORMATO', () => {
  it('le dice al modelo qué no pedir y cómo señalar una palabra', () => {
    expect(REGLA_SIN_FORMATO).toMatch(/subrayad/)
    expect(REGLA_SIN_FORMATO).toMatch(/entre comillas/)
    expect(REGLA_SIN_FORMATO).toMatch(/gráfico/)
  })
})
