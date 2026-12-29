import { describe, expect, it } from 'vitest'
import * as textos from '@/lib/textos'

/**
 * Guardia de LS448: ningún texto con cantidad dice «1 alumnos», «1 días» o
 * «1 preguntas», ni «0 alumno». Recorre todo lo que exporta `lib/textos.ts`,
 * llama a cada función con un número en cada posición y mira lo que devuelve.
 *
 * Las formas salen de `contar(n, singular, plural)` (lib/textos.ts). Lo que
 * queda en `EXCEPCIONES` es lo que el recorrido no puede juzgar, con el motivo.
 */

/** Palabras que terminan en «s» y son singulares o no cuentan nada: «1 más», «1 mes», «la opción 1 es…». */
const PALABRAS_QUE_NO_CUENTAN = new Set(['más', 'mas', 'menos', 'es', 'mes', 'vos', 'gratis', 'veintitrés', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes'])

/** Singulares de lo que se cuenta en la app: con 0 va en plural («0 alumnos»). */
const SINGULARES = [
  'alumno', 'pregunta', 'día', 'tema', 'tarea', 'intento', 'respuesta', 'grupo', 'curso', 'unidad', 'cuestionario', 'práctica',
  'aviso', 'error', 'docente', 'ejercicio', 'programa', 'bloque', 'llamada', 'invitado', 'pago', 'archivo', 'paso', 'ingreso',
  'dato', 'profe', 'consigna', 'palabra', 'resultado', 'carácter', 'letra', 'materia', 'examen', 'minuto', 'punto', 'problema',
]

/**
 * Funciones que solo se llaman con 2 o más, o cuyos argumentos no son cantidades: el recorrido las
 * llama con números igual y arma una frase que la app nunca arma.
 */
export const EXCEPCIONES: Record<string, string> = {
  'ESTA_SEMANA.nadiePractico.entraron.varios': 'Va junto a `uno`: solo se usa con 2 o más alumnos.',
  'REPORTE_DOS.todaviaNoEntro.varios': 'Va junto a `uno`: solo se usa con 2 o más alumnos.',
  'INICIO_DOCENTE.entregaron.muchos': 'Va junto a `uno`/`algunos`: solo se usa con muchos alumnos.',
  'INICIO_DOCENTE.sinPracticar.muchos': 'Va junto a `uno`/`algunos`: solo se usa con muchos alumnos.',
  'AVISO_DE_REPORTE.varios': 'Va junto a `uno`: solo se usa con 2 o más reportes.',
  'AUTODIDACTA.topeDelBasico.practica': 'El segundo argumento es una fecha («1 de febrero»), no una cantidad: «El 1 de febrero tenés 4 más» (E13).',
  'AUTODIDACTA.topeDelBasico.practicaSinPase': 'El segundo argumento es una fecha, como en `topeDelBasico.practica` (L40-a).',
  'AUTODIDACTA.topeDelBasico.diagnostico': 'El segundo argumento es una fecha («1 de febrero»), no una cantidad: «El 1 de febrero tenés 4 más» (E13).',
  'PANTALLA_DE_RESULTADOS.correctasDeTotal': 'LS496: movido sin cambiar la redacción. «1 de 1 correctas» ya se leía así en la pantalla de resultados (un cuestionario de una pregunta); queda anotado para Mauro.',
}

function recorrer(valor: unknown, ruta: string, salida: [string, (...a: unknown[]) => unknown][], vistos = new Set<unknown>()) {
  if (typeof valor === 'function') {
    salida.push([ruta, valor as (...a: unknown[]) => unknown])
    return
  }
  if (valor === null || typeof valor !== 'object' || vistos.has(valor)) return
  vistos.add(valor)
  for (const [k, v] of Object.entries(valor as Record<string, unknown>)) recorrer(v, ruta ? `${ruta}.${k}` : k, salida, vistos)
}

/** Las frases que arma una función con `n` en cada posición (y con `n` en todas). */
export function frases(fn: (...a: unknown[]) => unknown, n: number): string[] {
  const largo = Math.max(fn.length, 1)
  const juegos: unknown[][] = [Array.from({ length: largo }, () => n)]
  for (let i = 0; i < largo; i += 1) juegos.push(Array.from({ length: largo }, (_, j) => (j === i ? n : 5)))
  const salida: string[] = []
  for (const args of juegos) {
    try {
      const r = fn(...args)
      if (typeof r === 'string') salida.push(r)
    } catch {
      // Argumentos que la función no admite como número: no arma ninguna frase.
    }
  }
  return salida
}

/** «1 alumnos»: el 1 suelto seguido de una palabra plural. */
export function unoEnPlural(frase: string): string | null {
  for (const m of frase.matchAll(/(?<![\w.,/:$%])1 ([a-záéíóúñ]{3,})/gi)) {
    const palabra = m[1].toLowerCase()
    if (palabra.endsWith('s') && !PALABRAS_QUE_NO_CUENTAN.has(palabra)) return `1 ${m[1]}`
  }
  return null
}

/** «0 alumno»: el 0 suelto seguido de un sustantivo en singular. */
export function ceroEnSingular(frase: string): string | null {
  for (const m of frase.matchAll(/(?<![\w.,/:$%])0 ([a-záéíóúñ]+)/gi)) {
    if (SINGULARES.includes(m[1].toLowerCase())) return `0 ${m[1]}`
  }
  return null
}

/** «2 alumno»: el 2 suelto seguido de un sustantivo en singular. */
export function dosEnSingular(frase: string): string | null {
  for (const m of frase.matchAll(/(?<![\w.,/:$%])2 ([a-záéíóúñ]+)/gi)) {
    if (SINGULARES.includes(m[1].toLowerCase())) return `2 ${m[1]}`
  }
  return null
}

const funciones: [string, (...a: unknown[]) => unknown][] = []
recorrer(textos, '', funciones)

describe('LS448 · singular y plural en los textos con cantidad', () => {
  it('recorre una cantidad razonable de funciones', () => {
    expect(funciones.length).toBeGreaterThan(300)
  })

  it('con 1 no sale «1 <palabra en plural>»', () => {
    const mal: string[] = []
    for (const [ruta, fn] of funciones) {
      if (ruta in EXCEPCIONES) continue
      for (const f of frases(fn, 1)) {
        const uno = unoEnPlural(f)
        if (uno) {
          mal.push(`${ruta}: «${uno}» en «${f.slice(0, 90)}»`)
          break
        }
      }
    }
    expect(mal, `Usá contar(n, 'singular', 'plural') o elegí la forma de 1:\n${mal.join('\n')}`).toEqual([])
  })

  it('con 0 sale en plural', () => {
    const mal: string[] = []
    for (const [ruta, fn] of funciones) {
      if (ruta in EXCEPCIONES) continue
      for (const f of frases(fn, 0)) {
        const cero = ceroEnSingular(f)
        if (cero) {
          mal.push(`${ruta}: «${cero}» en «${f.slice(0, 90)}»`)
          break
        }
      }
    }
    expect(mal, mal.join('\n')).toEqual([])
  })

  it('con 2 sale en plural', () => {
    const mal: string[] = []
    for (const [ruta, fn] of funciones) {
      for (const f of frases(fn, 2)) {
        const dos = dosEnSingular(f)
        if (dos) {
          mal.push(`${ruta}: «${dos}» en «${f.slice(0, 90)}»`)
          break
        }
      }
    }
    expect(mal, mal.join('\n')).toEqual([])
  })

  it('cada excepción existe y dice por qué', () => {
    const rutas = new Set(funciones.map(([r]) => r))
    for (const [ruta, motivo] of Object.entries(EXCEPCIONES)) {
      expect(rutas.has(ruta), `${ruta} ya no existe en textos.ts: sacala de EXCEPCIONES`).toBe(true)
      expect(motivo.length, ruta).toBeGreaterThan(15)
    }
  })

  it('cada excepción sigue haciendo falta', () => {
    const innecesarias = Object.keys(EXCEPCIONES).filter((ruta) => {
      const fn = funciones.find(([r]) => r === ruta)?.[1]
      if (!fn) return false
      return !frases(fn, 1).some((f) => unoEnPlural(f)) && !frases(fn, 0).some((f) => ceroEnSingular(f))
    })
    expect(innecesarias, `Ya no fallan: ${innecesarias.join(', ')}. Sacalas de EXCEPCIONES.`).toEqual([])
  })

  it('el detector distingue lo correcto de lo que no', () => {
    expect(unoEnPlural('1 alumnos')).toBe('1 alumnos')
    expect(unoEnPlural('hace 1 días')).toBe('1 días')
    expect(unoEnPlural('1 alumno')).toBeNull()
    expect(unoEnPlural('y 1 más')).toBeNull()
    expect(unoEnPlural('por 1 mes')).toBeNull()
    expect(unoEnPlural('1 de 5 alumnos')).toBeNull()
    expect(unoEnPlural('21 alumnos')).toBeNull()
    expect(unoEnPlural('$1 alumnos')).toBeNull()
    expect(ceroEnSingular('0 alumno')).toBe('0 alumno')
    expect(ceroEnSingular('0 alumnos')).toBeNull()
    expect(ceroEnSingular('10 alumno')).toBeNull()
    expect(dosEnSingular('2 alumno')).toBe('2 alumno')
    expect(dosEnSingular('2 alumnos')).toBeNull()
  })
})

describe('contar()', () => {
  it('elige la forma con 0, 1 y 2', () => {
    expect(textos.contar(0, 'tarea', 'tareas')).toBe('0 tareas')
    expect(textos.contar(1, 'tarea', 'tareas')).toBe('1 tarea')
    expect(textos.contar(2, 'tarea', 'tareas')).toBe('2 tareas')
  })
})
