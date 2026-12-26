import { describe, it, expect } from 'vitest'
import ts from 'typescript'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { CAMINOS_TEMARIO } from '@/lib/textos'
import { CUPO_GRATIS_POR_DEFECTO } from '@/lib/planes'

/**
 * LS461 · La ayuda (`content/ayuda/*.md`) no puede citar un botón, un título o un aviso que ya no existe en la app.
 * Cada **negrita** y cada «cita» tiene que aparecer, entera, en `lib/textos.ts` (tal cual, o como el principio o el final
 * de un texto armado con un número o un nombre). Lo que no es un texto de la pantalla va en la lista de abajo, con motivo.
 */
const RAIZ = process.cwd()

const norm = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim().replace(/[.:…,;]+$/u, '').trim()

/** Todos los fragmentos de texto de textos.ts: literales y las partes fijas de las plantillas. */
function fragmentosDeTextos(): string[] {
  const ruta = join(RAIZ, 'lib/textos.ts')
  const sf = ts.createSourceFile(ruta, readFileSync(ruta, 'utf8'), ts.ScriptTarget.Latest, true)
  const salida: string[] = []
  const ver = (n: ts.Node) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) salida.push(n.text)
    else if (ts.isTemplateExpression(n)) {
      salida.push(n.head.text)
      for (const s of n.templateSpans) salida.push(s.literal.text)
    }
    ts.forEachChild(n, ver)
  }
  ver(sf)
  return salida.map(norm).filter(Boolean)
}

/** Lo que la ayuda cita pero no es un texto de la pantalla. */
const NO_ES_PANTALLA: Record<string, string> = {
  'sólo': 'énfasis de una palabra, no un texto de la pantalla',
  'área': 'el concepto, no un rótulo',
  'csv': 'el formato del archivo',
  'clave de respuestas': 'el nombre de la hoja impresa, que se describe en el texto',
  'una práctica por unidad': 'énfasis de una explicación',
  'sólo a los alumnos que acertaron menos del 60 %': 'énfasis de una explicación',
  'destildar': 'verbo',
  'un cuestionario': 'énfasis de una explicación',
  'banco de preguntas > importar': 'menú de Moodle, no de MaestrIA',
  'gratis con 2 alumnos particulares y 1 curso': 'énfasis de una explicación del plan',
  'clases particulares': 'viñeta de una explicación',
  'cursos en un instituto o escuela': 'viñeta de una explicación',
  'la planilla': 'viñeta de una explicación',
  'la ficha de cada alumno': 'viñeta de una explicación',
  'practicó': 'etiqueta de una fila que depende de la cuenta (con o sin cantidad)',
  'pedir una pista por pregunta': 'énfasis de una explicación',
  'rindiendo ahora': 'pastilla con un número delante («3 rindiendo ahora»)',
  'a sofía le quedan 3 días para la mesa': 'ejemplo con un nombre inventado',
  'entró con su nombre': 'se arma con el nombre de quien entró',
  'práctica parcial': 'ejemplo de título que escribe la persona',
  'apellido, nombre': 'ejemplo de formato de lo que se pega',
  'usar el plan oficial de salta': 'se arma con la provincia cargada (CAMINOS_TEMARIO.curriculum.titulo)',
  'es una materia de': 'se arma con el área (ES.esUnaMateriaDe)',
  'nos parece que es una materia de': 'se arma con el área (ES.nosParece)',
  'armar las 3 prácticas': 'ejemplo con número («Armar las ${n} prácticas»)',
  'guardar como pdf': 'opción del menú de imprimir del celular, no de la app',
  'tenés 2 de 2 alumnos': 'ejemplo con números',
}

function citas(texto: string): string[] {
  const sinImagenes = texto.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
  return [...sinImagenes.matchAll(/\*\*([^*]+)\*\*/g), ...sinImagenes.matchAll(/«([^»]+)»/g)].map((m) => m[1].trim()).filter(Boolean)
}

const guias = readdirSync(join(RAIZ, 'content/ayuda'))
  .filter((n) => n.endsWith('.md'))
  .map((n) => ({ archivo: n, citas: citas(readFileSync(join(RAIZ, 'content/ayuda', n), 'utf8')) }))
const textos = fragmentosDeTextos()
const existe = (c: string) => {
  const n = norm(c)
  return textos.some((t) => t === n || t.startsWith(`${n} (`) || t.endsWith(` ${n}`) || t.startsWith(`${n} `))
}

describe('LS461 · la ayuda cita textos que existen', () => {
  it('EQB30.1b · «Cargar el programa» nombra el plan oficial igual que el botón (la provincia sale de los datos)', () => {
    expect(readFileSync(join(RAIZ, 'content/ayuda/cargar-el-programa.md'), 'utf8')).toContain(CAMINOS_TEMARIO.curriculum.titulo)
  })

  it('EQB30.2b · «Grupos y alumnos» dice el cupo gratis del plan', () => {
    const guia = readFileSync(join(RAIZ, 'content/ayuda/grupos-y-alumnos.md'), 'utf8')
    const numeros = [...guia.matchAll(/(?:podés cargar|llega hasta|con los) (\d+)/g)].map((m) => Number(m[1]))
    expect(numeros).toEqual([CUPO_GRATIS_POR_DEFECTO, CUPO_GRATIS_POR_DEFECTO, CUPO_GRATIS_POR_DEFECTO])
  })

  it('cada negrita y cada «cita» sale de lib/textos.ts o está en la lista de lo que no es pantalla', () => {
    const faltan = guias.flatMap((g) => g.citas.filter((c) => !existe(c) && !NO_ES_PANTALLA[norm(c)]).map((c) => `${g.archivo}: ${c}`))
    expect(faltan).toEqual([])
  })

  it('la lista de excepciones no guarda citas que ya no están en la ayuda', () => {
    const todas = new Set(guias.flatMap((g) => g.citas.map(norm)))
    expect(Object.keys(NO_ES_PANTALLA).filter((k) => !todas.has(k))).toEqual([])
  })
})
