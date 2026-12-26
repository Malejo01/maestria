import { createHash } from 'node:crypto'
import { REGLA_SIN_FORMATO } from './consigna-sin-formato'
import { describe, expect, it } from 'vitest'
import {
  buildEducationSystemPrompt,
  buildExplainErrorPrompt,
  ejemplosDeCarrera,
  instruccionDeContexto,
  maxPreguntasConOrientacion,
  repartirCuotaDeOrientacion,
  esContenidoDeDidactica,
  getEducationContext,
  normalizarNivel,
  quitarEmojis,
  REGLAS_BIOLOGIA,
  REGLAS_FISICA,
  REGLAS_HISTORIA,
  REGLAS_INGLES,
  REGLAS_LENGUA,
  materiaConRevisionDeContenido,
  materiaEsIngles,
  reglasDeLaMateria,
  resolverNivelYGrado,
  type ContextoProfesionalCarrera,
} from './education-context'

/**
 * El contexto profesional es la diferencia entre que un alumno de una
 * tecnicatura en sistemas reciba "modelá el crecimiento de usuarios de una app"
 * y que reciba "hallá el dominio de f(x)". Lo que se prueba acá no es el texto
 * exacto del prompt sino las dos garantías que lo hacen funcionar: que la
 * sección aparezca con lo que declara el programa, y que desaparezca entera
 * cuando no hay programa que declarar.
 */
const SISTEMAS: ContextoProfesionalCarrera = {
  carrera: 'Tecnicatura Superior en Análisis de Sistemas',
  unidades: [
    {
      eje: 'Unidad 1 — Fundamentos de Lógica y Razonamiento Matemático',
      aplicacion: 'Diseño de algoritmos, validación de procesos',
      herramientas: ['GeoGebra', 'Simulador de lógica'],
    },
  ],
}

describe('buildEducationSystemPrompt · contexto profesional', () => {
  it('incluye carrera, aplicación y herramientas cuando el programa las declara', () => {
    const prompt = buildEducationSystemPrompt({
      nivel: 'Superior',
      grado: '1er Año',
      materia: 'Matemática',
      contextoProfesional: SISTEMAS,
    })

    expect(prompt).toContain('CONTEXTO PROFESIONAL DE LA CARRERA')
    expect(prompt).toContain('Tecnicatura Superior en Análisis de Sistemas')
    expect(prompt).toContain('Diseño de algoritmos, validación de procesos')
    expect(prompt).toContain('GeoGebra, Simulador de lógica')
    expect(prompt).toContain('Unidad 1 — Fundamentos de Lógica y Razonamiento Matemático')
  })

  it('exige contextualizar de forma cuantificada, no como sugerencia', () => {
    // Una indicación blanda se pierde entre las otras reglas del prompt y el
    // modelo vuelve al ejercicio genérico. Si alguien suaviza esta regla, la
    // funcionalidad deja de tener efecto sin que falle nada más.
    const prompt = buildEducationSystemPrompt({
      nivel: 'Superior',
      grado: '1er Año',
      materia: 'Matemática',
      contextoProfesional: SISTEMAS,
    })

    expect(prompt).toContain('COMO MÁXIMO')
    expect(prompt).not.toContain('MITAD')
  })

  it('omite la sección entera cuando no hay contexto profesional', () => {
    const prompt = buildEducationSystemPrompt({
      nivel: 'Superior',
      grado: '1er Año',
      materia: 'Matemática',
    })

    expect(prompt).not.toContain('CONTEXTO PROFESIONAL DE LA CARRERA')
  })

  it('omite la sección cuando la carrera no tiene unidades con contexto', () => {
    const prompt = buildEducationSystemPrompt({
      nivel: 'Superior',
      grado: '1er Año',
      materia: 'Matemática',
      contextoProfesional: { carrera: 'Tecnicatura en Enfermería', unidades: [] },
    })

    expect(prompt).not.toContain('CONTEXTO PROFESIONAL DE LA CARRERA')
  })

  it('no altera el prompt de K-12, que nunca lleva contexto profesional', () => {
    const prompt = buildEducationSystemPrompt({
      nivel: 'Secundario',
      grado: '4to Año',
      materia: 'Matemática',
    })

    expect(prompt).not.toContain('CONTEXTO PROFESIONAL DE LA CARRERA')
    expect(prompt).toContain('Nivel Educativo: Secundario')
  })

  it('tolera una unidad sin herramientas declaradas', () => {
    const prompt = buildEducationSystemPrompt({
      nivel: 'Superior',
      grado: '1er Año',
      materia: 'Matemática',
      contextoProfesional: {
        carrera: 'Tecnicatura Superior en Análisis de Sistemas',
        unidades: [{ eje: 'Unidad 7 — Derivadas', aplicacion: 'Optimización de recursos', herramientas: [] }],
      },
    })

    expect(prompt).toContain('Optimización de recursos')
    expect(prompt).not.toContain('Herramientas de la cátedra:')
  })
})

/**
 * A2 (16/11/2026): una explicación de un tema de 4.º año salió con el tono y
 * los emojis de Primario. No era el nivel por defecto —ese siempre fue
 * Secundario—: el formato de la explicación traía los emojis escritos a mano
 * para todos los niveles, y el nivel del grupo no llegaba a la ruta.
 */
const HAY_EMOJI = /\p{Extended_Pictographic}/u

function promptDeExplicacion(nivel: string, grado: string, materia = 'Lengua') {
  return buildExplainErrorPrompt({
    ctx: getEducationContext(nivel, grado, materia),
    question: '¿En qué tiempo verbal está "comió"?',
    selectedText: 'Futuro',
    correctText: 'Pasado',
    topic: 'El verbo',
    subject: materia,
  })
}

describe('registro de la explicación, por nivel', () => {
  it('Primario: registro infantil, con emojis pedidos', () => {
    const ctx = getEducationContext('Primario', '2do Grado', 'Lengua')
    const prompt = promptDeExplicacion('Primario', '2do Grado')
    expect(ctx.permiteEmojis).toBe(true)
    expect(prompt).toContain('LENGUAJE PARA NIÑOS')
    expect(prompt).toContain('Usa emojis sutiles')
    expect(prompt).toMatch(HAY_EMOJI)
  })

  it('Secundario: registro adolescente, sin un solo emoji en el prompt', () => {
    const ctx = getEducationContext('Secundario', '4to Año', 'Lengua')
    const prompt = promptDeExplicacion('Secundario', '4to Año')
    expect(ctx.permiteEmojis).toBe(false)
    expect(prompt).toContain('LENGUAJE PARA ADOLESCENTES DE 15 A 16 AÑOS')
    expect(prompt).toContain('TONO DE EXPLICACIÓN (SECUNDARIO)')
    expect(prompt).toContain('NO uses emojis')
    // Ni siquiera como ejemplo: un emoji en el prompt es una invitación.
    expect(prompt).not.toMatch(HAY_EMOJI)
    expect(prompt).not.toContain('a su edad')
  })

  it('Superior (terciario): registro académico, sin un solo emoji en el prompt', () => {
    const ctx = getEducationContext('Superior', '1er Año', 'Matemática')
    const prompt = promptDeExplicacion('Superior', '1er Año', 'Matemática')
    expect(ctx.permiteEmojis).toBe(false)
    expect(prompt).toContain('LENGUAJE DE EDUCACIÓN SUPERIOR')
    expect(prompt).toContain('TONO DE EXPLICACIÓN (SUPERIOR)')
    expect(prompt).toContain('Educación Superior')
    expect(prompt).toContain('NO uses emojis')
    expect(prompt).not.toMatch(HAY_EMOJI)
  })

  it('los cuatro títulos conservan su numeración en todos los niveles (la ruta los busca)', () => {
    for (const [nivel, grado] of [['Primario', '2do'], ['Secundario', '4to'], ['Superior', '1er']]) {
      const prompt = promptDeExplicacion(nivel, grado)
      for (const n of [1, 2, 3, 4]) expect(prompt, `${nivel} · sección ${n}`).toContain(`## ${n}. `)
    }
  })

  it('AJ4: el diagnóstico reconstruye el camino, no inventa y no usa plantillas', () => {
    for (const [nivel, grado] of [['Primario', '2do Grado'], ['Secundario', '4to Año'], ['Superior', '1er Año']]) {
      const prompt = promptDeExplicacion(nivel, grado)
      expect(prompt, nivel).toContain('DIAGNÓSTICO VERDADERO')
      expect(prompt, nivel).toContain('si tu hipótesis no da exactamente la respuesta del estudiante, NO la afirmes')
      expect(prompt, nivel).toContain('No se puede saber con seguridad')
      expect(prompt, nivel).toContain('No inventes trucos mnemotécnicos, etimologías')
      expect(prompt, nivel).toContain('"exclusivamente"')
      expect(prompt, nivel).toContain('¿Cómo llegaste a ese resultado?')
      expect(prompt, nivel).toContain('¿Por qué elegiste Verdadero?')
      expect(prompt, nivel).toContain('no abras con "¡Casi lo tenés!"')
      // Títulos literales por tipo, sin placeholders que puedan salir tal cual en pantalla.
      expect(prompt, nivel).toMatch(/## 1\.[^\n]*¿Por qué elegiste esta opción\?/)
      expect(prompt, nivel).not.toMatch(/## \d\.[^\n]*[<>]/)
      expect(prompt, nivel).not.toContain('Es muy normal confundirse aquí')
    }
  })

  it('AJ4: sólo 1.º y 2.º año de Secundario traen la regla de tecnicismos', () => {
    const regla = 'no uses tecnicismos que la pregunta no usó'
    expect(promptDeExplicacion('Secundario', '1er Año')).toContain(regla)
    expect(promptDeExplicacion('Secundario', '2do Año')).toContain(regla)
    expect(promptDeExplicacion('Secundario', '4to Año')).not.toContain(regla)
    expect(promptDeExplicacion('Secundario', '10mo Año')).not.toContain(regla)
    expect(promptDeExplicacion('Secundario', '12 Año')).not.toContain(regla)
    expect(promptDeExplicacion('Secundario', '2do ciclo')).toContain(regla)
    expect(promptDeExplicacion('Primario', '1er Grado')).not.toContain(regla)
    expect(promptDeExplicacion('Superior', '1er Año')).not.toContain(regla)
  })

  it('la generación de preguntas de Secundario y Superior también prohíbe los emojis', () => {
    for (const nivel of ['Secundario', 'Superior']) {
      const prompt = buildEducationSystemPrompt({ nivel, grado: '1er Año', materia: 'Historia' })
      expect(prompt, nivel).toContain('PROHIBIDO usar emojis')
      expect(prompt, nivel).not.toMatch(HAY_EMOJI)
    }
  })
})

describe('normalizarNivel', () => {
  it.each([
    ['Primario', 'Primario'],
    ['primaria', 'Primario'],
    ['Nivel Primario', 'Primario'],
    ['Secundario', 'Secundario'],
    ['SECUNDARIA', 'Secundario'],
    ['Superior', 'Superior'],
    ['Terciario', 'Superior'],
    ['Universitario', 'Superior'],
  ])('%s → %s', (entrada, esperado) => {
    expect(normalizarNivel(entrada)).toBe(esperado)
  })

  it('lo que no reconoce es null, no un nivel inventado', () => {
    expect(normalizarNivel('')).toBeNull()
    expect(normalizarNivel(undefined)).toBeNull()
    expect(normalizarNivel('4to Año')).toBeNull()
  })

  it('un nivel que antes caía al default ahora se respeta', () => {
    expect(getEducationContext('Terciario', '1er Año', 'Matemática').nivel).toBe('Superior')
    expect(getEducationContext('primaria', '3er Grado', 'Lengua').nivel).toBe('Primario')
  })

  it('sin nivel, el default es Secundario: nunca Primario', () => {
    expect(getEducationContext(undefined, undefined, 'Lengua').nivel).toBe('Secundario')
    expect(getEducationContext('cualquier cosa', '2do', 'Lengua').permiteEmojis).toBe(false)
  })
})

describe('resolverNivelYGrado: el grupo manda sobre el perfil', () => {
  const perfilPrimario = { nivel: 'Primario', grado: '4to Grado' }

  it('lo que manda el cuestionario gana', () => {
    expect(
      resolverNivelYGrado({ nivel: 'Secundario', grado: '4to Año', perfil: perfilPrimario }),
    ).toEqual({ nivel: 'Secundario', grado: '4to Año' })
  })

  it('sin eso, el contexto del programa gana sobre el perfil, y trae su propio año', () => {
    expect(
      resolverNivelYGrado({
        pedagogyContext: 'Nivel: Superior\nGrado/Año: 1er Año\nCarrera: Análisis de Sistemas',
        perfil: perfilPrimario,
      }),
    ).toEqual({ nivel: 'Superior', grado: '1er Año' })
  })

  it('el nivel del programa escrito a su manera también vale', () => {
    expect(resolverNivelYGrado({ pedagogyContext: 'Nivel: Terciario | Grado: 2do' })).toEqual({
      nivel: 'Superior',
      grado: '2do',
    })
  })

  it('sin grupo ni programa, el perfil (Mi progreso no manda nada más)', () => {
    expect(resolverNivelYGrado({ perfil: perfilPrimario })).toEqual({ nivel: 'Primario', grado: '4to Grado' })
  })

  it('sin nada, Secundario', () => {
    expect(resolverNivelYGrado({})).toEqual({ nivel: 'Secundario', grado: undefined })
    expect(resolverNivelYGrado({ perfil: { nivel: null, grado: null } }).nivel).toBe('Secundario')
  })
})

describe('quitarEmojis', () => {
  it('limpia títulos, texto y listas sin dejar huecos', () => {
    const sucio = [
      '## 1. 🧠 ¿Por qué elegiste esta opción?',
      '¡Casi! Elegiste futuro ☀️. Imaginá una manzana 🍎:',
      '- 🍎 **Presente:** la comés ahora 😋',
      '🔍✨ Un truco',
      '1️⃣ Primero',
    ].join('\n')
    expect(quitarEmojis(sucio)).toBe(
      [
        '## 1. ¿Por qué elegiste esta opción?',
        '¡Casi! Elegiste futuro. Imaginá una manzana:',
        '- **Presente:** la comés ahora',
        'Un truco',
        '1 Primero',
      ].join('\n'),
    )
    expect(quitarEmojis(sucio)).not.toMatch(HAY_EMOJI)
  })

  it('no toca lo que es contenido: fórmulas, flechas, símbolos y sangrías', () => {
    const contenido = [
      'Si $p \\rightarrow q$ entonces p → q, y p ↔ q ✓',
      '  - sublista con sangría © 2026 ™',
      'x² ≥ 0, ½ + ¼ = ¾ (100%)',
    ].join('\n')
    expect(quitarEmojis(contenido)).toBe(contenido)
  })

  it('emojis compuestos (familia, tono de piel, bandera) salen enteros', () => {
    expect(quitarEmojis('Hola 👨‍👩‍👧 y 👍🏽 desde 🇦🇷.')).toBe('Hola y desde.')
  })
})

describe('O3 · ejemplos del contexto profesional según la carrera', () => {
  const unidad = { eje: 'Unidad 2 — Números racionales', aplicacion: 'Enseñanza de fracciones en el segundo ciclo', herramientas: [] }

  it('Sistemas lleva los ejemplos de Sistemas', () => {
    const prompt = buildEducationSystemPrompt({ nivel: 'Superior', grado: '1er Año', materia: 'Matemática', contextoProfesional: SISTEMAS })
    expect(prompt).toContain('crecimiento de usuarios de una aplicación')
  })

  it('el Profesorado lleva situaciones de aula de primaria, nunca las de Sistemas', () => {
    const prompt = buildEducationSystemPrompt({
      nivel: 'Superior',
      grado: '1er Año',
      materia: 'Matemática y su Didáctica',
      contextoProfesional: { carrera: 'Profesorado de Educación Primaria', unidades: [unidad] },
    })
    expect(prompt).toContain('alumno de 4.º grado')
    expect(prompt).not.toMatch(/usuarios de una aplicación|base de datos|inventario/)
  })

  it('otra carrera: la regla queda, sin ejemplos de otra', () => {
    const prompt = buildEducationSystemPrompt({
      nivel: 'Superior',
      grado: '1er Año',
      materia: 'Matemática',
      contextoProfesional: { carrera: 'Tecnicatura en Enfermería', unidades: [unidad] },
    })
    expect(prompt).toContain('CONTEXTO PROFESIONAL DE LA CARRERA')
    expect(prompt).not.toMatch(/usuarios de una aplicación|alumno de 4\.º grado/)
    expect(ejemplosDeCarrera('Tecnicatura en Enfermería')).toBeNull()
  })

  it('sin carrera, nada', () => {
    const prompt = buildEducationSystemPrompt({ nivel: 'Superior', grado: '1er Año', materia: 'Matemática', contextoProfesional: { carrera: '', unidades: [unidad] } })
    expect(prompt).not.toContain('CONTEXTO PROFESIONAL DE LA CARRERA')
  })
})

describe('O3 · Superior + Matemática en una unidad de didáctica no exige demostración', () => {
  it('la materia de didáctica cambia la persona y la rúbrica', () => {
    const ctx = getEducationContext('Superior', '1er Año', 'Matemática y su Didáctica')
    expect(ctx.rolDocente).toContain('Didáctica de la Matemática')
    expect(ctx.registroLinguistico).toContain('NO pidas demostraciones')
    expect(ctx.rubricaRespuestaCorta).toContain('criterio didáctico')
    expect(ctx.registroLinguistico).not.toContain('Fomenta el pensamiento abstracto y la demostración')
  })

  it('una unidad de didáctica dentro de Matemática, también', () => {
    const ctx = getEducationContext('Superior', '1er Año', 'Matemática', { unidades: ['Unidad 4: La enseñanza de las fracciones en la escuela primaria'] })
    expect(ctx.rolDocente).toContain('Didáctica de la Matemática')
  })

  it('Matemática de Sistemas sigue siendo implacable con la demostración', () => {
    const ctx = getEducationContext('Superior', '1er Año', 'Matemática', { unidades: ['Unidad 2 — Funciones'], temas: ['Dominio e imagen', 'Función lineal'] })
    expect(ctx.rolDocente).toContain('implacable')
    expect(ctx.registroLinguistico).toContain('demostración')
  })

  it('la regla: materia, alguna unidad, o la mitad de los temas', () => {
    expect(esContenidoDeDidactica({ materia: 'Didáctica de la Matemática' })).toBe(true)
    expect(esContenidoDeDidactica({ materia: 'Matemática', temas: ['Errores de los alumnos al sumar fracciones', 'Fracciones equivalentes'] })).toBe(true)
    expect(esContenidoDeDidactica({ materia: 'Matemática', temas: ['Planificación de una clase', 'Límites', 'Derivadas'] })).toBe(false)
    expect(esContenidoDeDidactica({ materia: 'Matemática' })).toBe(false)
  })

  it('el prompt de generación recibe la persona según el contenido', () => {
    const prompt = buildEducationSystemPrompt({ nivel: 'Superior', grado: '1er Año', materia: 'Matemática', contenido: { unidades: ['Didáctica de la geometría'] } })
    expect(prompt).toContain('Didáctica de la Matemática')
  })
})

describe('AX3 · reglas de exactitud por materia', () => {
  const prompt = (materia: string, nivel = 'Secundario', grado = '3') => buildEducationSystemPrompt({ nivel, grado, materia, difficulty: 'avanzado' })

  it('Lengua separa en sílabas y ubica la tónica; no da una función discutida como única', () => {
    const p = prompt('Lengua')
    expect(p).toContain('REGLAS DE EXACTITUD EN LENGUA')
    expect(p).toMatch(/separala en sílabas y ubicá la sílaba tónica/)
    expect(p).toMatch(/no des como única una función discutida/)
  })
  it('Historia no inventa citas, no mezcla reformas y pide un solo hecho por afirmación', () => {
    const p = prompt('Historia')
    expect(p).toMatch(/No inventes citas textuales/)
    expect(p).toMatch(/sin mezclar lo que se agregó en reformas/)
    expect(p).toMatch(/UN solo hecho/)
  })
  it('Biología y Física llevan su bloque', () => {
    expect(prompt('Biología')).toContain('REGLAS DE EXACTITUD EN BIOLOGÍA')
    expect(prompt('Física')).toContain('REGLAS DE EXACTITUD EN FÍSICA')
  })
  it('un área de Lengua sigue recibiendo su bloque aunque venga el perfil del área', () => {
    expect(buildEducationSystemPrompt({ nivel: 'Superior', grado: '1', materia: 'Lengua', area: 'lengua' as never })).toContain('REGLAS DE EXACTITUD EN LENGUA')
  })
  it('matemática y el resto no cambian: mismo prompt que antes de AX3 (Inglés cambió en BE3; BF5 sumó la regla de voseo a todos)', () => {
    const hash = (t: string) => createHash('sha256').update(t).digest('hex').slice(0, 16)
    // BW0 sumó REGLA_SIN_FORMATO a todos: los hashes de abajo son los de antes más esa regla (sin regla, los viejos).
    const sinBW0 = (t: string) => t.replace(`\n${REGLA_SIN_FORMATO}`, '')
    expect(hash(sinBW0(prompt('Matemática')))).toBe('31721eb0e8597939')
    expect(prompt('Matemática')).toContain(REGLA_SIN_FORMATO)
    expect(hash(sinBW0(prompt('Análisis Matemático I', 'Superior', '1')))).toBe('507fcfbac3f9ea18')
    expect(hash(sinBW0(prompt('Geografía')))).toBe('371aa66d3760913e')
    expect(hash(prompt('Inglés'))).not.toBe('17eb7dbc6a5cf23a')
    expect(reglasDeLaMateria('Matemática')).toBe('')
  })
  it('los bloques están en voseo', () => {
    for (const t of [REGLAS_LENGUA, REGLAS_HISTORIA, REGLAS_BIOLOGIA, REGLAS_FISICA, REGLAS_INGLES]) {
      expect(t).not.toMatch(/(?<![\p{L}])(tú|puedes|tienes|fíjate|debes|usa|elige|evita|escribe|separa|ubica)(?![\p{L}])/iu)
      expect(t).toMatch(/\b(usá|elegí|preguntá|escribí|estés|dudás|resolvé|revisá|cuidado)\b/i)
    }
  })
})

describe('AX3 · segunda ronda de reglas', () => {
  const p = (materia: string) => buildEducationSystemPrompt({ nivel: 'Secundario', grado: '3', materia, difficulty: 'avanzado' })
  it('la explicación es la versión final en las cuatro materias, y matemática no lo lleva', () => {
    for (const m of ['Lengua', 'Historia', 'Biología', 'Física']) expect(p(m)).toMatch(/versión FINAL/)
    expect(p('Matemática')).not.toMatch(/versión FINAL/)
  })
  it('Lengua revisa cada sílaba; Historia verifica nombres, cargos y fechas del V/F', () => {
    expect(p('Lengua')).toMatch(/mur-cié-la-go/)
    expect(p('Historia')).toMatch(/cada nombre, cargo y fecha/)
  })
  it('Biología no suma propiedades laterales; Física pide datos consistentes y V/F inequívoco', () => {
    expect(p('Biología')).toMatch(/afirmaciones laterales/)
    expect(p('Física')).toMatch(/consistentes entre sí/)
    expect(p('Física')).toMatch(/inequívoca/)
  })
})

describe('AX3 · qué materias llevan reglas y revisión de contenido', () => {
  it('Lengua, Historia, Biología y Física, con nombres normales y con tildes o mayúsculas', () => {
    for (const m of ['Lengua', 'LENGUA Y LITERATURA', 'Historia', 'Biología', 'BIOLOGIA', 'Física', 'fisica']) {
      expect(reglasDeLaMateria(m), m).not.toBe('')
      expect(materiaConRevisionDeContenido(m), m).toBe(true)
    }
  })
  it('Educación Física, Lengua Extranjera, Inglés, Ciencias Sociales, Matemática y similares no llevan revisión de contenido; las reglas, sólo Inglés', () => {
    for (const m of ['Educación Física', 'EDUCACION FISICA', 'Lengua Extranjera: Inglés', 'Inglés', 'English', 'Ciencias Sociales', 'Ciencias Naturales', 'Matemática', 'Matemática y su Didáctica', 'Geografía', 'Química']) {
      if (/ingl|english/i.test(m)) expect(reglasDeLaMateria(m), m).toBe(REGLAS_INGLES)
      else expect(reglasDeLaMateria(m), m).toBe('')
      expect(materiaConRevisionDeContenido(m), m).toBe(false)
    }
  })
})

describe('BE3 · reglas de Inglés', () => {
  const p = (materia: string) => buildEducationSystemPrompt({ nivel: 'Secundario', grado: '3', materia, difficulty: 'avanzado' })
  it('Inglés recibe su bloque, con la regla de una sola correcta y las variantes aceptables', () => {
    for (const m of ['Inglés', 'English', 'Lengua Extranjera: Inglés', 'INGLES']) expect(p(m), m).toContain('REGLAS DE EXACTITUD EN INGLÉS')
    expect(p('Inglés')).toMatch(/UNA sola opción es correcta/)
    expect(p('Inglés')).toMatch(/británico\/americano/)
    expect(p('Inglés')).toMatch(/marcador/)
    expect(p('Inglés')).toMatch(/versión FINAL/)
  })
  it('las otras materias no reciben el bloque de Inglés y siguen con el suyo', () => {
    for (const m of ['Matemática', 'Geografía', 'Química', 'Educación Física', 'Lengua', 'Historia', 'Biología', 'Física']) expect(p(m), m).not.toContain('REGLAS DE EXACTITUD EN INGLÉS')
    expect(p('Lengua')).toContain('REGLAS DE EXACTITUD EN LENGUA')
  })
  it('otras lenguas extranjeras no llevan reglas de inglés', () => {
    expect(reglasDeLaMateria('Francés')).toBe('')
    expect(reglasDeLaMateria('Lengua Extranjera')).toBe('')
  })
})

/** BD14 · la orientación en como máximo un tercio de las preguntas; el resto, contextos cotidianos de la edad. */
describe('BD14 · contexto variado', () => {
  const ELECTRONICA = 'Técnico en Electrónica'

  it('el tope es un tercio hacia abajo: 10 → 3, 3 → 1, 2 → 0, 1 → 0, 30 → 10', () => {
    expect(maxPreguntasConOrientacion(10)).toBe(3)
    expect(maxPreguntasConOrientacion(3)).toBe(1)
    expect(maxPreguntasConOrientacion(2)).toBe(0)
    expect(maxPreguntasConOrientacion(1)).toBe(0)
    expect(maxPreguntasConOrientacion(30)).toBe(10)
    expect(maxPreguntasConOrientacion(0)).toBe(0)
    expect(maxPreguntasConOrientacion(Number.NaN)).toBe(0)
  })

  it('con 10 preguntas pide COMO MÁXIMO 3 con la orientación', () => {
    const t = instruccionDeContexto({ orientacion: ELECTRONICA, cantidad: 10, nivel: 'Secundario', grado: '4to Año' })
    expect(t).toContain('De las 10 preguntas, COMO MÁXIMO 3 se sitúan en la orientación (Técnico en Electrónica)')
  })

  it('con 3 preguntas, 1; con 2 y con 1, ninguna', () => {
    expect(instruccionDeContexto({ orientacion: ELECTRONICA, cantidad: 3, nivel: 'Secundario' })).toContain('COMO MÁXIMO 1 se sitúa')
    expect(instruccionDeContexto({ orientacion: ELECTRONICA, cantidad: 2, nivel: 'Secundario' })).toContain('NINGUNA se sitúa en la orientación')
    expect(instruccionDeContexto({ orientacion: ELECTRONICA, cantidad: 1, nivel: 'Secundario' })).toContain('Con 1 pregunta, NINGUNA')
  })

  it('sin cantidad conocida dice «un tercio» sin inventar un número', () => {
    const t = instruccionDeContexto({ orientacion: ELECTRONICA, nivel: 'Secundario' })
    expect(t).toContain('COMO MÁXIMO UN TERCIO')
    expect(t).not.toMatch(/MÁXIMO \d/)
  })

  it('sin orientación no menciona orientación ni contexto', () => {
    for (const o of [undefined, null, '', '   ']) {
      expect(instruccionDeContexto({ orientacion: o, cantidad: 10, nivel: 'Secundario' })).toBe('')
    }
    const prompt = buildEducationSystemPrompt({ nivel: 'Secundario', grado: '4to Año', materia: 'Matemática', cantidad: 10 })
    expect(prompt.toLowerCase()).not.toContain('orientación')
  })

  it('pide contextos cotidianos distintos entre sí y de la edad, con ejemplos por nivel', () => {
    const primario = instruccionDeContexto({ orientacion: ELECTRONICA, cantidad: 10, nivel: 'Primario', grado: '5to Año' })
    const secundario = instruccionDeContexto({ orientacion: ELECTRONICA, cantidad: 10, nivel: 'Secundario', grado: '4to Año' })
    const superior = instruccionDeContexto({ orientacion: ELECTRONICA, cantidad: 10, nivel: 'Superior', grado: '1er Año' })
    for (const t of [primario, secundario, superior]) {
      expect(t).toContain('contextos cotidianos DISTINTOS ENTRE SÍ')
      expect(t).toContain('No repitas el mismo escenario')
    }
    expect(primario).toContain('el recreo')
    expect(primario).toContain('estudiantes de 5to Año de Primario')
    expect(secundario).toContain('videojuegos')
    expect(superior).toContain('personas adultas')
    expect(superior).toContain('presupuesto del hogar')
    expect(superior).not.toContain('recreo')
  })

  it('no reparte contextos por género ni clase', () => {
    expect(instruccionDeContexto({ orientacion: ELECTRONICA, cantidad: 10, nivel: 'Secundario' })).toContain('no se reparten por género, origen ni clase social')
  })

  it('el prompt completo lleva el tope con la cantidad pedida y ya no pide la mitad', () => {
    const prompt = buildEducationSystemPrompt({ nivel: 'Superior', grado: '1er Año', materia: 'Matemática', contextoProfesional: SISTEMAS, cantidad: 10 })
    expect(prompt).toContain('COMO MÁXIMO 3')
    expect(prompt).toContain('Tecnicatura Superior en Análisis de Sistemas')
    expect(prompt).not.toContain('MITAD')
  })

  it('BD14b: la cuota del cuestionario entero se reparte entre los lotes y suma exacto', () => {
    expect(repartirCuotaDeOrientacion(10, [5, 5])).toEqual([2, 1])
    expect(repartirCuotaDeOrientacion(10, [3, 3, 4])).toEqual([1, 1, 1])
    expect(repartirCuotaDeOrientacion(10, [4, 3, 3]).reduce((a, b) => a + b, 0)).toBe(3)
    expect(repartirCuotaDeOrientacion(20, [4, 4, 4, 4, 4]).reduce((a, b) => a + b, 0)).toBe(6)
    expect(repartirCuotaDeOrientacion(2, [2])).toEqual([0])
    expect(repartirCuotaDeOrientacion(0, [3, 3])).toEqual([0, 0])
    expect(repartirCuotaDeOrientacion(9, [1, 1, 1, 1, 1, 1, 1, 1, 1])).toEqual([1, 1, 1, 0, 0, 0, 0, 0, 0])
  })

  it('BD14b: ningún lote lleva más cuota que preguntas, y la suma nunca pasa el tercio del total', () => {
    for (const total of [3, 6, 7, 10, 15, 25, 50]) {
      for (const tamanios of [[total], [Math.ceil(total / 2), Math.floor(total / 2)], Array(total).fill(1)]) {
        const cuotas = repartirCuotaDeOrientacion(total, tamanios)
        expect(cuotas.reduce((a, b) => a + b, 0)).toBe(Math.floor(total / 3))
        cuotas.forEach((c, i) => expect(c).toBeLessThanOrEqual(tamanios[i]))
      }
    }
  })

  it('BD14b: con cuota de lote la instrucción habla del grupo, no del cuestionario', () => {
    const t = instruccionDeContexto({ orientacion: 'Técnico en Electrónica', cantidad: 4, cuota: 1, nivel: 'Superior' })
    expect(t).toContain('En este grupo de 4 preguntas, COMO MÁXIMO 1 se sitúa')
    expect(instruccionDeContexto({ orientacion: 'Técnico en Electrónica', cantidad: 4, cuota: 0, nivel: 'Superior' })).toContain('En este grupo de 4 preguntas, NINGUNA')
    // El tercio de 4 sería 1, pero la cuota repartida manda.
    expect(instruccionDeContexto({ orientacion: 'X', cantidad: 6, cuota: 1, nivel: 'Superior' })).toContain('COMO MÁXIMO 1 ')
    const prompt = buildEducationSystemPrompt({ nivel: 'Superior', grado: '1er Año', materia: 'Matemática', contextoProfesional: SISTEMAS, cantidad: 4, cuotaOrientacion: 0 })
    expect(prompt).toContain('NINGUNA se sitúa')
  })
})

describe('BE3 · materiaEsIngles no atrapa de más', () => {
  it('es Inglés solo si el nombre empieza por la lengua', () => {
    for (const m of ['Inglés', 'INGLES', 'English', 'Inglés técnico', 'Lengua Extranjera: Inglés', 'Lengua extranjera - Inglés']) expect(materiaEsIngles(m)).toBe(true)
    for (const m of ['Historia del Imperio Inglés', 'Literatura Inglesa', 'Matemática en inglés', 'Francés', 'Lengua Extranjera', 'Englishman']) expect(materiaEsIngles(m)).toBe(false)
  })
})

describe('BF5 · voseo en lo que lee el alumno', () => {
  const p = (nivel: string, grado: string, materia: string) => buildEducationSystemPrompt({ nivel, grado, materia })
  it('la regla de voseo está en Primario, Secundario y Superior', () => {
    for (const [n, g] of [['Primario', '4'], ['Secundario', '3'], ['Superior', '1']]) {
      const t = p(n, g, 'Matemática')
      expect(t, n).toContain('VOSEO RIOPLATENSE')
      expect(t, n).toMatch(/observá/)
      expect(t, n).toMatch(/formas de vos|segunda persona singular/)
    }
  })
  it('con Inglés las consignas en inglés no exigen voseo', () => {
    const t = p('Secundario', '3', 'Inglés')
    expect(t).toContain('Las consignas en inglés se quedan en inglés')
    expect(t).not.toContain('TODOS LOS NIVELES')
  })
})

// L9-5 · El costo de generar está casi todo en la entrada: si el prompt del sistema crece, tiene que ser a propósito.
// Si esto falla, revisá que el cambio de largo valga lo que cuesta y actualizá el número medido.
describe('L9-5 · guardia del largo del prompt del sistema', () => {
  const MARGEN = 0.1
  // Caracteres medidos el 26/12: Superior, año «1», dificultad intermedia, sin contexto profesional ni perfil.
  const MEDIDOS: [materia: string, largo: number][] = [
    ['Matemática', 7392],
    ['Ciencias Sociales', 6776],
    ['Didáctica de la Matemática', 7427],
    ['Lengua', 7991],
  ]
  it.each(MEDIDOS)('Superior · %s', (materia, medido) => {
    const largo = buildEducationSystemPrompt({ nivel: 'Superior', grado: '1', materia }).length
    const mensaje = `El prompt de Superior · ${materia} mide ${largo} caracteres y el medido era ${medido}`
    expect(largo, mensaje).toBeLessThanOrEqual(Math.round(medido * (1 + MARGEN)))
    expect(largo, mensaje).toBeGreaterThanOrEqual(Math.round(medido * (1 - MARGEN)))
  })
})
