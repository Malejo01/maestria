/**
 * LS456 · Gramática de los textos armados. Se recorren todos los textos exportados de `lib/textos.ts` (los fijos y los que son
 * funciones, llamadas con argumentos de muestra) y se buscan uniones mal hechas: «a el», «de el», «en el el», signos de apertura
 * sin cierre, dobles espacios, espacio antes de coma o punto, y un artículo que no concuerda con el sustantivo que sigue.
 */
import { describe, expect, it } from 'vitest'
import * as textos from '@/lib/textos'

type Hallazgo = { ruta: string; regla: string; texto: string }

const MUESTRAS: unknown[] = [0, 1, 2, 3, 5, 150, 'Ana', 'Matemática', 'Grupo 3A', true, false]
const MAX_COMBINACIONES = 400

/** Reglas: cada una devuelve el pedazo que está mal, o null. */
export const REGLAS: { nombre: string; mala: (t: string) => string | null }[] = [
  { nombre: '«a el» en vez de «al»', mala: (t) => t.match(/(?<![\p{L}\d])a el(?![\p{L}\d])/iu)?.[0] ?? null },
  { nombre: '«de el» en vez de «del»', mala: (t) => t.match(/(?<![\p{L}\d])de el(?![\p{L}\d])/iu)?.[0] ?? null },
  { nombre: 'palabra repetida («el el», «en en»)', mala: (t) => t.match(/(?<![\p{L}\d])(el|la|los|las|un|una|de|del|en|a|al|que|y|o|con|por|para|su|tu|mi) \1(?![\p{L}\d])/iu)?.[0] ?? null },
  { nombre: 'artículo que no concuerda (la/el + sustantivo conocido)', mala: (t) => t.match(/(?<![\p{L}\d])(el (tarea|materia|clase|pregunta|cuenta|lista|ficha|semana|prueba)|la (grupo|cuestionario|temario|alumno|curso|plan|tope|cupo|tema|nivel)|los (tareas|materias|preguntas|clases)|las (grupos|alumnos|cuestionarios|temarios|temas))(?![\p{L}\d])/u)?.[0] ?? null },
  { nombre: 'doble espacio', mala: (t) => (/\S {2,}\S/.test(t) ? t.match(/\S {2,}\S/)![0] : null) },
  { nombre: 'espacio antes de coma, punto o punto y coma', mala: (t) => t.match(/\S [,;.](?![\p{L}\d.])/u)?.[0] ?? null },
  { nombre: '«¿» sin «?»', mala: (t) => ((t.match(/¿/g) ?? []).length > (t.match(/\?/g) ?? []).length ? t : null) },
  { nombre: '«?» sin «¿»', mala: (t) => ((t.match(/\?/g) ?? []).length > (t.match(/¿/g) ?? []).length ? t : null) },
  { nombre: '«¡» sin «!»', mala: (t) => ((t.match(/¡/g) ?? []).length > (t.match(/!/g) ?? []).length ? t : null) },
  { nombre: '«undefined», «null», «NaN» o «[object»', mala: (t) => t.match(/(?<![\p{L}\d])(undefined|null|NaN)(?![\p{L}\d])|\[object/u)?.[0] ?? null },
]

function combinaciones(aridad: number): unknown[][] {
  if (aridad === 0) return [[]]
  let todas: unknown[][] = [[]]
  for (let i = 0; i < aridad; i++) {
    const siguientes: unknown[][] = []
    for (const base of todas) for (const m of MUESTRAS) siguientes.push([...base, m])
    todas = siguientes.length > MAX_COMBINACIONES * 4 ? siguientes.filter((_, k) => k % Math.ceil(siguientes.length / (MAX_COMBINACIONES * 4)) === 0) : siguientes
  }
  return todas.filter((_, k) => k % Math.max(1, Math.ceil(todas.length / MAX_COMBINACIONES)) === 0)
}

/** Todos los textos que salen de un valor exportado: strings, objetos (recursivo) y funciones (con los argumentos de muestra). */
export function recoger(valor: unknown, ruta: string, salida: { ruta: string; texto: string }[], profundidad = 0): void {
  if (profundidad > 8 || valor === null || valor === undefined) return
  if (typeof valor === 'string') return void salida.push({ ruta, texto: valor })
  if (typeof valor === 'function') {
    const vistos = new Set<string>()
    for (const args of combinaciones(valor.length)) {
      let r: unknown
      try {
        r = (valor as (...a: unknown[]) => unknown)(...args)
      } catch {
        continue
      }
      if (typeof r === 'string') {
        if (!vistos.has(r)) {
          vistos.add(r)
          salida.push({ ruta: `${ruta}(${args.map((a) => JSON.stringify(a)).join(', ')})`, texto: r })
        }
      } else if (r && typeof r === 'object') recoger(r, ruta, salida, profundidad + 1)
    }
    return
  }
  if (Array.isArray(valor)) return valor.forEach((v, i) => recoger(v, `${ruta}[${i}]`, salida, profundidad + 1))
  if (typeof valor === 'object') for (const [k, v] of Object.entries(valor)) recoger(v, `${ruta}.${k}`, salida, profundidad + 1)
}

export function hallazgosDe(textosSalida: { ruta: string; texto: string }[]): Hallazgo[] {
  const hallazgos: Hallazgo[] = []
  for (const { ruta, texto } of textosSalida) {
    for (const regla of REGLAS) {
      // «NaN», «undefined» y «null» salen de mezclar tipos al probar (un texto con un número recibe una palabra): solo cuentan en los textos fijos.
      if (regla.nombre.startsWith('«undefined»') && ruta.includes('(')) continue
      const mal = regla.mala(texto)
      if (mal) hallazgos.push({ ruta, regla: regla.nombre, texto: mal })
    }
  }
  return hallazgos
}

describe('gramática de los textos · LS456', () => {
  it('las reglas detectan lo que tienen que detectar', () => {
    const mal = (t: string) => hallazgosDe([{ ruta: 'x', texto: t }]).map((h) => h.regla)
    expect(mal('Pasá a el tope')).toEqual(['«a el» en vez de «al»'])
    expect(mal('Salís de el grupo')).toEqual(['«de el» en vez de «del»'])
    expect(mal('Mirá en el el grupo')[0]).toContain('repetida')
    expect(mal('Elegí la grupo')[0]).toContain('artículo')
    expect(mal('¿Seguro')).toEqual(['«¿» sin «?»'])
    expect(mal('Seguro?')).toEqual(['«?» sin «¿»'])
    expect(mal('Hola  mundo')).toEqual(['doble espacio'])
    expect(mal('Hola , mundo')).toEqual(['espacio antes de coma, punto o punto y coma'])
    expect(mal('Pasá al tope. ¿Seguro? ¡Dale!')).toEqual([])
  })

  it('ningún texto de lib/textos.ts tiene una unión mal hecha (salvo la lista de excepciones)', () => {
    const salida: { ruta: string; texto: string }[] = []
    for (const [nombre, valor] of Object.entries(textos)) recoger(valor, nombre, salida)
    expect(salida.length).toBeGreaterThan(1000)
    const sin = hallazgosDe(salida).filter((h) => !EXCEPCIONES.some((e) => e.ruta.test(h.ruta) && e.regla === h.regla))
    // Un renglón por hallazgo, sin repetir la misma ruta base con distintos argumentos.
    const unicos = [...new Map(sin.map((h) => [`${h.ruta.replace(/\(.*$/, '')}|${h.regla}`, `${h.ruta} · ${h.regla} · «${h.texto}»`])).values()]
    expect(unicos).toEqual([])
  })

  it('cada excepción sigue haciendo falta (si el texto se arregló, se saca de la lista)', () => {
    const salida: { ruta: string; texto: string }[] = []
    for (const [nombre, valor] of Object.entries(textos)) recoger(valor, nombre, salida)
    const todos = hallazgosDe(salida)
    const sobran = EXCEPCIONES.filter((e) => !todos.some((h) => e.ruta.test(h.ruta) && e.regla === h.regla)).map((e) => `${e.ruta} · ${e.regla}`)
    expect(sobran).toEqual([])
    expect(EXCEPCIONES.every((e) => e.motivo.length > 10)).toBe(true)
  })
})

/** Lo que la regla marca pero está bien, con el motivo. */
const EXCEPCIONES: { ruta: RegExp; regla: string; motivo: string }[] = [
  { ruta: /^ORIGEN_DEL_TEMA\.rango\(/, regla: 'doble espacio', motivo: 'Recibe fechas AAAA-MM-DD; con las palabras de muestra sale vacío entre los espacios.' },
  { ruta: /^ATAJOS\./, regla: '«?» sin «¿»', motivo: 'Es la tecla «?» que abre la lista de atajos, no una pregunta.' },
  { ruta: /^ATAJOS\./, regla: 'palabra repetida («el el», «en en»)', motivo: '«A a»: son las teclas A y a, no dos palabras.' },
  { ruta: /\.href$/, regla: '«?» sin «¿»', motivo: 'Es una URL con query string.' },
  { ruta: /^EXAMEN_IMPRESO\./, regla: 'doble espacio', motivo: 'Hoja impresa: los espacios son el lugar donde se escribe o se tilda a mano.' },
  { ruta: /^EMBUDO_FILTRO\.activo\(/, regla: 'espacio antes de coma, punto o punto y coma', motivo: 'Con las dos entradas vacías (0 de muestra) la pantalla no dibuja este texto: solo se muestra si hay campaña o anuncio.' },
]
