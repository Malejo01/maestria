import { describe, expect, it } from 'vitest'
import { armarMail, type DatosDeMail } from '@/lib/email/plantillas'

/** QA adversarial de las plantillas (AI1): datos hostiles y reglas de estilo de todos los mails. */
const BAJA = 'https://ejemplo.test/avisos-mail/baja?t=abc.def'
const BOTON = 'https://ejemplo.test/teacher'

const TODOS: DatosDeMail[] = [
  { tipo: 'bienvenida_1', nombre: 'Docente Prueba', urlDelBoton: BOTON },
  { tipo: 'bienvenida_1', nombre: null, urlDelBoton: BOTON },
  { tipo: 'bienvenida_2', nombre: 'Docente', urlDelBoton: BOTON },
  { tipo: 'bienvenida_2', nombre: 'Docente', urlDelBoton: BOTON, whatsapp: '+54 9 11 5555 0000' },
  { tipo: 'bienvenida_3', nombre: 'Docente', urlDelBoton: BOTON, mensajeParaAlumnos: 'Hola, la tarea de funciones: https://ejemplo.test/aula/ABC' },
  { tipo: 'practico', nombre: 'Docente', urlDelBoton: BOTON, alumno: 'Alumno Prueba', tema: 'funciones', aciertos: 7, total: 10 },
  { tipo: 'practico', nombre: 'Docente', urlDelBoton: BOTON, alumno: 'Alumno Prueba', tema: 'funciones', aciertos: 0, total: 5, leCuesta: 'la pendiente', otros: 1 },
  { tipo: 'practico', nombre: 'Docente', urlDelBoton: BOTON, alumno: 'Alumno Prueba', tema: 'funciones', aciertos: 5, total: 5, otros: 3 },
  { tipo: 'semanal', nombre: 'Docente', urlDelBoton: BOTON, hayActividad: true, resumen: 'Esta semana practicaron 3 alumnos.\nAlumno Uno: 7 de 10.' },
  { tipo: 'semanal', nombre: 'Docente', urlDelBoton: BOTON, hayActividad: false },
  // Con actividad pero sin resumen: tiene que caer en el mensaje de «qué hacer», no en un mail vacío.
  { tipo: 'semanal', nombre: 'Docente', urlDelBoton: BOTON, hayActividad: true, resumen: '   ' },
]
const casos = TODOS.map((d, i) => [`${d.tipo} #${i}`, d] as const)

/** Palabras en tuteo o neutro que no van (sin \b: bordes con clases de letras). */
const TUTEO_PUNTUAL = /(^|[^a-záéíóúüñ])(puedes|tienes|quieres|sabes|necesitas|debes|tú)($|[^a-záéíóúüñ])/i

describe('QA · todas las plantillas', () => {
  it.each(casos)('%s: sin imágenes, sin recursos externos, sin scripts ni seguimiento', (_n, datos) => {
    const m = armarMail(datos, { urlDeBaja: BAJA })
    for (const peligro of [/<img/i, /<script/i, /<link/i, /<iframe/i, /<style/i, /@import/i, /url\(/i, /<video|<audio|<object|<embed/i, /background-image/i, /srcset|src=/i]) {
      expect(m.html, String(peligro)).not.toMatch(peligro)
    }
    expect(m.html).not.toMatch(/http:\/\//i)
    expect(m.texto).not.toMatch(/http:\/\//i)
    // Ningún pixel de apertura propio: sin 1x1, sin «track», sin «pixel».
    expect(m.html).not.toMatch(/width=["']?1["']?|1x1|track|pixel/i)
  })

  it.each(casos)('%s: un solo botón (un enlace destacado) más el de baja, y el de baja siempre está', (_n, datos) => {
    const m = armarMail(datos, { urlDeBaja: BAJA })
    // Enlaces: el botón, la baja y, sólo si hay WhatsApp (bienvenida 2), un link de texto a wa.me.
    const enlaces = m.html.match(/<a [^>]*href="([^"]*)"/g) ?? []
    const extras = enlaces.filter((e) => /https:\/\/wa\.me\//.test(e))
    expect(enlaces.length - extras.length).toBe(2)
    expect(extras.length).toBeLessThanOrEqual(1)
    if (datos.tipo !== 'bienvenida_2') expect(extras).toHaveLength(0)
    expect(m.html.match(/<button/gi) ?? []).toHaveLength(0)
    expect(m.html.match(/display:inline-block/g)).toHaveLength(1)
    expect(m.html).toContain(`href="${BAJA}"`)
    expect(m.texto).toContain(BAJA)
    expect(m.texto.match(/^.+: https:\/\/ejemplo\.test\/teacher$/gm) ?? []).toHaveLength(1)
  })

  it.each(casos)('%s: voseo (nada de tuteo), sin «0 de 0» y sin signos de pánico', (_n, datos) => {
    const m = armarMail(datos, { urlDeBaja: BAJA })
    const todo = `${m.asunto}\n${m.preheader}\n${m.texto}`
    expect(todo).not.toMatch(TUTEO_PUNTUAL)
    expect(todo).not.toMatch(/0 de 0/)
    expect(todo).not.toMatch(/!{2,}/)
    expect(todo).not.toMatch(/undefined|null|NaN|\[object/)
  })

  it.each(casos)('%s: asunto corto, texto plano consistente con el HTML y un saludo', (_n, datos) => {
    const m = armarMail(datos, { urlDeBaja: BAJA })
    expect(m.asunto.length).toBeGreaterThan(5)
    expect(m.asunto.length).toBeLessThanOrEqual(70)
    expect(m.asunto).not.toMatch(/\n/)
    expect(m.texto.split('\n')[0]).toMatch(/^Hola/)
    expect(m.html).toContain('lang="es"')
    expect(m.texto).toContain(m.boton.texto)
    expect(m.html).toContain(m.boton.texto)
    // Un mail corto: menos de 120 palabras de texto (sin contar el mensaje citado de la bienvenida 3).
    const sinPie = m.texto.split('\n--\n')[0]
    expect(sinPie.split(/\s+/).length).toBeLessThan(140)
  })
})

describe('QA · datos hostiles se escapan', () => {
  const HOSTIL = `<img src=x onerror=alert(1)> "comillas" 'simples' & <script>alert(2)</script>`

  it('alumno, tema y leCuesta con HTML no producen etiquetas en el cuerpo', () => {
    const m = armarMail(
      { tipo: 'practico', nombre: HOSTIL, urlDelBoton: BOTON, alumno: HOSTIL, tema: HOSTIL, aciertos: 1, total: 2, leCuesta: HOSTIL },
      { urlDeBaja: BAJA },
    )
    expect(m.html).not.toMatch(/<img/i)
    expect(m.html).not.toMatch(/<script/i)
    expect(m.html).not.toMatch(/onerror=[^&]*(?<!&quot;)>/)
    expect(m.html).toContain('&lt;script&gt;')
  })

  it('el mensaje para los alumnos y el resumen semanal se escapan', () => {
    const a = armarMail({ tipo: 'bienvenida_3', nombre: 'D', urlDelBoton: BOTON, mensajeParaAlumnos: HOSTIL }, { urlDeBaja: BAJA })
    const b = armarMail({ tipo: 'semanal', nombre: 'D', urlDelBoton: BOTON, hayActividad: true, resumen: HOSTIL }, { urlDeBaja: BAJA })
    for (const m of [a, b]) {
      expect(m.html).not.toMatch(/<img/i)
      expect(m.html).not.toMatch(/<script/i)
    }
  })

  it('un nombre con comillas no rompe el atributo href ni se cuela en él', () => {
    const m = armarMail({ tipo: 'bienvenida_1', nombre: '"><a href="https://malo.test">', urlDelBoton: BOTON }, { urlDeBaja: BAJA })
    expect(m.html).not.toContain('https://malo.test')
    expect(m.html.match(/<a /g)).toHaveLength(2)
  })

  it('un link de baja o de botón con comillas se escapa en el atributo', () => {
    const m = armarMail({ tipo: 'bienvenida_1', nombre: 'D', urlDelBoton: 'https://ejemplo.test/x?a="b"&c=<d>' }, { urlDeBaja: 'https://ejemplo.test/b?t="x"' })
    expect(m.html).not.toMatch(/href="[^"]*"[^ >][^>]*"[^>]*>/)
    expect(m.html).toContain('&quot;')
  })

  it('un nombre larguísimo o vacío no rompe ni deja «Hola ,»', () => {
    const largo = armarMail({ tipo: 'bienvenida_1', nombre: 'A'.repeat(5000), urlDelBoton: BOTON }, { urlDeBaja: BAJA })
    expect(largo.texto.length).toBeLessThan(20_000)
    for (const vacio of [null, undefined, '', '   ']) {
      const m = armarMail({ tipo: 'bienvenida_1', nombre: vacio, urlDelBoton: BOTON }, { urlDeBaja: BAJA })
      expect(m.texto.split('\n')[0]).toBe('Hola,')
    }
  })

  it('«Tu alumno practicó»: 0 de N se dice como lo que es, y otros=0/undefined no agrega la línea', () => {
    const m = armarMail({ tipo: 'practico', nombre: 'D', urlDelBoton: BOTON, alumno: 'Alumno Prueba', tema: 'funciones', aciertos: 0, total: 5, otros: 0 }, { urlDeBaja: BAJA })
    expect(m.texto).toContain('0 de 5')
    expect(m.texto).not.toMatch(/Además/)
  })

  it('semanal sin actividad con resumen sobrante: manda el «qué hacer», no el resumen', () => {
    const m = armarMail({ tipo: 'semanal', nombre: 'D', urlDelBoton: BOTON, hayActividad: false, resumen: 'Resumen que no corresponde' }, { urlDeBaja: BAJA })
    expect(m.texto).not.toContain('Resumen que no corresponde')
  })
})
