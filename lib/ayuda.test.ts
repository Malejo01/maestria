import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ayudaEnModalidad, guiaEnModalidad, GUIAS, GUIAS_PARA_BUSCAR, ordenarGuias, parsearGuia } from './ayuda'
import { MIS_GRUPOS } from './textos'

const guia = `---
titulo: Probar
resumen: Una línea.
orden: 2
accion: /teacher
accionTexto: Ir
---
Texto **con** negrita.

![Una captura](/ayuda/x.png)

- una lista
![no es imagen porque no está sola](/ayuda/y.png) en el medio
![de afuera](https://evil.com/a.png)
`

describe('parsearGuia (V6)', () => {
  it('lee los datos, el texto y las capturas', () => {
    const g = parsearGuia(guia, 'diagnostico')!
    expect(g).toMatchObject({ titulo: 'Probar', resumen: 'Una línea.', orden: 2, accion: '/teacher', accionTexto: 'Ir' })
    expect(g.partes.map((p) => p.tipo)).toEqual(['texto', 'imagen', 'texto'])
    expect(g.partes[1]).toEqual({ tipo: 'imagen', src: '/ayuda/x.png', alt: 'Una captura' })
    // Una imagen de afuera, o en medio de una línea, no se toma como captura.
    expect(g.partes[2]).toMatchObject({ tipo: 'texto' })
  })
  it('sin datos o sin título, null; una acción que no es de la app, no va', () => {
    expect(parsearGuia('# Hola', 'diagnostico')).toBeNull()
    expect(parsearGuia('---\nresumen: x\n---\nhola', 'diagnostico')).toBeNull()
    expect(parsearGuia('---\ntitulo: T\naccion: https://evil.com\n---\nhola', 'diagnostico')?.accion).toBeNull()
    expect(parsearGuia('---\ntitulo: T\naccion: //evil.com\n---\nhola', 'diagnostico')?.accion).toBeNull()
  })
  it('ordena por orden y deja afuera las que no se leyeron', () => {
    const a = parsearGuia('---\ntitulo: B\norden: 2\n---\nx', 'diagnostico')
    const b = parsearGuia('---\ntitulo: A\norden: 1\n---\nx', 'grupos-y-alumnos')
    expect(ordenarGuias([a, null, b]).map((g) => g.titulo)).toEqual(['A', 'B'])
  })
})

describe('parsearGuia — los comentarios HTML son notas de quien edita (AF5)', () => {
  const con = (cuerpo: string) => parsearGuia(`---\ntitulo: T\nresumen: Un resumen largo.\n---\n${cuerpo}`, 'diagnostico')!
  const textos = (g: ReturnType<typeof con>) => g.partes.filter((p) => p.tipo === 'texto').map((p) => (p as { markdown: string }).markdown)

  it('un comentario en una línea no sale en ninguna parte', () => {
    const g = con('Antes.\n<!-- CAPTURA: el panel en 390 px -->\nDespués.')
    expect(JSON.stringify(g.partes)).not.toMatch(/CAPTURA|<!--|-->/)
    expect(textos(g).join('\n')).toContain('Antes.')
    expect(textos(g).join('\n')).toContain('Después.')
  })

  it('un comentario en varias líneas tampoco, y no se come el texto de alrededor', () => {
    const g = con('Primer párrafo.\n\n<!-- CAPTURA:\n  la pantalla de Mis grupos,\n  en 390 px\n-->\n\nSegundo párrafo.')
    expect(JSON.stringify(g.partes)).not.toMatch(/CAPTURA|Mis grupos|<!--|-->/)
    const t = textos(g).join('\n')
    expect(t).toContain('Primer párrafo.')
    expect(t).toContain('Segundo párrafo.')
  })

  it('varios comentarios en la misma guía se sacan todos, sin comerse lo que hay entre ellos', () => {
    const g = con('Uno.\n<!-- a -->\nDos.\n<!-- nota\nsegunda línea -->\nTres.')
    const t = textos(g).join('\n')
    expect(t).toMatch(/Uno\.[\s\S]*Dos\.[\s\S]*Tres\./)
    expect(t).not.toMatch(/<!--|-->|nota|segunda línea/)
  })

  it('un comentario no corta las capturas de verdad: la imagen sigue siendo una parte aparte', () => {
    const g = con('Texto.\n<!-- CAPTURA: pendiente -->\n![Una captura](/ayuda/x.png)\nMás texto.')
    expect(g.partes.map((p) => p.tipo)).toEqual(['texto', 'imagen', 'texto'])
  })

  it('un comentario solo no deja una parte de texto vacía', () => {
    const g = con('<!-- CAPTURA: nada más -->\nHola.')
    expect(g.partes).toHaveLength(1)
    expect(textos(g)).toEqual(['Hola.'])
  })

  it('un comentario dentro de una lista o junto a un título deja intacto el markdown', () => {
    const g = con('## Título\n- **uno**\n<!-- CAPTURA: x -->\n- dos')
    const t = textos(g).join('\n')
    expect(t).toContain('## Título')
    expect(t).toContain('- **uno**')
    expect(t).toContain('- dos')
  })

  it('una guía sin comentarios se lee igual que antes', () => {
    const g = parsearGuia(guia, 'diagnostico')!
    expect(g.partes.map((p) => p.tipo)).toEqual(['texto', 'imagen', 'texto'])
  })
})

describe('las guías del repo', () => {
  it.each(GUIAS)('%s: se lee, tiene texto y sus capturas existen', (slug) => {
    const fuente = readFileSync(join(process.cwd(), 'content', 'ayuda', `${slug}.md`), 'utf8')
    const g = parsearGuia(fuente, slug)
    expect(g).not.toBeNull()
    expect(g!.resumen.length).toBeGreaterThan(10)
    expect(g!.partes.some((p) => p.tipo === 'texto')).toBe(true)
    for (const p of g!.partes) if (p.tipo === 'imagen') expect(existsSync(join(process.cwd(), 'public', p.src))).toBe(true)
    // Voseo y sin signo de exclamación de apertura (sistema de diseño).
    expect(fuente).not.toMatch(/¡/)
    // Los comentarios <!-- CAPTURA --> son notas de edición: no llegan a la página.
    expect(JSON.stringify(g!.partes)).not.toMatch(/<!--|-->/)
  })
})

describe('GUIAS_PARA_BUSCAR (AT1)', () => {
  it('tiene una entrada por guía, con el título y el resumen de su archivo', () => {
    expect(GUIAS_PARA_BUSCAR.map((g) => g.slug)).toEqual([...GUIAS])
    for (const g of GUIAS_PARA_BUSCAR) {
      const leida = parsearGuia(readFileSync(join(process.cwd(), 'content', 'ayuda', `${g.slug}.md`), 'utf8'), g.slug)!
      expect(g.titulo).toBe(leida.titulo)
      expect(g.resumen).toBe(leida.resumen)
    }
  })
})

describe('EQB29.2 · la ayuda en modalidad curso', () => {
  const leida = parsearGuia('---\ntitulo: Grupos y alumnos\nresumen: Se suman al grupo.\naccion: /teacher?vista=grupos\naccionTexto: Ir a Grupos\n---\nAbrí tu grupo. Ver /ayuda/grupos-y-alumnos.\n\n![El grupo](/ayuda/grupo.png)', 'grupos-y-alumnos')!
  it('curso: títulos, resumen, botón, cuerpo y leyenda; los links no cambian', () => {
    const g = guiaEnModalidad(leida, 'curso')
    expect(g).toMatchObject({ titulo: 'Cursos y alumnos', resumen: 'Se suman al curso.', accionTexto: 'Ir a Cursos', accion: '/teacher?vista=grupos' })
    expect(g.partes).toEqual([{ tipo: 'texto', markdown: 'Abrí tu curso. Ver /ayuda/grupos-y-alumnos.' }, { tipo: 'imagen', alt: 'El curso', src: '/ayuda/grupo.png' }])
  })
  it('sin modalidad: como está escrita', () => {
    expect(guiaEnModalidad(leida, null)).toEqual(leida)
  })
})

describe('EQB30.2 · en curso las guías no mandan a «Alumnos»', () => {
  const leer = (slug: (typeof GUIAS)[number]) => parsearGuia(readFileSync(join(process.cwd(), 'content', 'ayuda', `${slug}.md`), 'utf8'), slug)!
  const cuerpo = (g: ReturnType<typeof leer>) => g.partes.map((p) => (p.tipo === 'texto' ? p.markdown : '')).join('\n')

  it('curso: ninguna guía nombra el menú «Alumnos»; a la lista se llega por «Cursos»', () => {
    for (const slug of GUIAS) {
      const g = guiaEnModalidad(leer(slug), 'curso')
      expect(cuerpo(g)).not.toContain('**Alumnos**')
      expect(g.accionTexto).not.toBe('Ir a Alumnos')
      expect(cuerpo(g)).not.toContain('**Cursos** o **Cursos**')
    }
    expect(cuerpo(guiaEnModalidad(leer('grupos-y-alumnos'), 'curso'))).toContain('En **Cursos** › **Ver todos tus alumnos**, tocá **Agregar alumno**.')
    expect(cuerpo(guiaEnModalidad(leer('importar-alumnos'), 'curso'))).toContain('Abrí tu curso desde **Cursos**.')
    expect(guiaEnModalidad(leer('mandar-a-un-alumno'), 'curso')).toMatchObject({ accionTexto: 'Ir a Cursos', accion: '/teacher?seccion=alumnos&vista=grupos' })
  })
})

describe('EQB31.2 · en particular las guías no mandan a «Grupos»', () => {
  const leer = (slug: (typeof GUIAS)[number]) => parsearGuia(readFileSync(join(process.cwd(), 'content', 'ayuda', `${slug}.md`), 'utf8'), slug)!
  const todo = (g: ReturnType<typeof leer>) => [g.titulo, g.resumen, g.accionTexto ?? '', ...g.partes.map((p) => (p.tipo === 'texto' ? p.markdown : ''))].join('\n')

  it('ninguna guía manda al menú «Grupos» ni dice «Abrí tu grupo»', () => {
    for (const slug of GUIAS) {
      const t = todo(guiaEnModalidad(leer(slug), 'particular'))
      expect(t).not.toContain('Ir a Grupos')
      expect(t).not.toContain('Abrí tu grupo')
      expect(t).not.toContain('**Alumnos** o **Grupos**')
    }
  })

  it('importar una lista: el camino de su menú', () => {
    const g = guiaEnModalidad(leer('importar-alumnos'), 'particular')
    expect(g).toMatchObject({ resumen: 'Pegá los nombres o subí un CSV y se suman como invitaciones.', accionTexto: 'Ir a Alumnos', accion: '/teacher?seccion=alumnos&vista=alumnos' })
    expect(todo(g)).toContain(`En **Alumnos**, tocá **${MIS_GRUPOS.verLink}** y abrí tu materia.`)
    expect(todo(g)).not.toContain('grupo')
  })

  it('curso: importar sigue yendo a «Cursos»', () => {
    const g = guiaEnModalidad(leer('importar-alumnos'), 'curso')
    expect(g).toMatchObject({ accionTexto: 'Ir a Cursos', accion: '/teacher?seccion=alumnos&vista=grupos' })
    expect(todo(g)).toContain('Abrí tu curso desde **Cursos**.')
  })
})

describe('EQB32.1 · en particular las guías nombran lo que ella ve', () => {
  const leer = (slug: (typeof GUIAS)[number]) => parsearGuia(readFileSync(join(process.cwd(), 'content', 'ayuda', `${slug}.md`), 'utf8'), slug)!
  const todo = (g: ReturnType<typeof leer>) =>
    [g.titulo, g.resumen, g.accionTexto ?? '', ...g.partes.map((p) => (p.tipo === 'texto' ? p.markdown : p.alt))].join('\n')
  const particular = (slug: (typeof GUIAS)[number]) => todo(guiaEnModalidad(leer(slug), 'particular'))
  const curso = (slug: (typeof GUIAS)[number]) => todo(guiaEnModalidad(leer(slug), 'curso'))
  const entrar = `En **Alumnos**, tocá **${MIS_GRUPOS.verLink}**, abrí tu materia`

  it.each(GUIAS)('%s: no dice «grupo» (los links a guías no cuentan)', (slug) => {
    expect(particular(slug).replace(/\/ayuda\/[\w-]+(\.png)?/g, '')).not.toMatch(/grupo/i)
  })

  it.each([
    ['armar-una-tarea', ['La reciben tus alumnos de la materia.', 'Te damos el link de la materia'], 'Se manda al curso de la materia.'],
    ['cargar-el-programa', ['4. **Mandáselo a tu alumno**.'], '**Mandáselo a un curso**'],
    ['como-das-clases', ['En un curso, ves **Cursos**'], 'En un curso, ves **Cursos**'],
    ['diagnostico', [`${entrar} y tocá **Armar diagnóstico**.`, '**Diagnósticos** de la materia', 'El diagnóstico de una materia'], 'En la página del curso, tocá'],
    ['grupos-y-alumnos', ['Tus alumnos', 'Cada materia tiene su código y su link.', 'el código de la materia', 'La materia, con la planilla'], 'Cursos y alumnos'],
    ['mandar-a-un-alumno', ['tus otros alumnos no la ven', 'Elegí la materia y la tarea.', 'Nadie más la ve.'], 'Elegí el curso y la tarea.'],
    ['planes-y-pagos', ['tus materias y cómo le va'], 'tus materias, tus cursos'],
    ['practicar-y-mi-progreso', ['el temario de tu materia'], 'el temario de tu curso'],
    ['repartir-la-practica', ['Cuando tus alumnos rindieron un diagnóstico', `${entrar} y entrá a la pestaña **Diagnósticos**.`], 'En la página del curso, abrí'],
    ['reportar-un-problema', ['lo ves en la página de la materia'], 'lo ves en la página del curso'],
    ['seguimiento-en-vivo', [`${entrar} y entrá a la pestaña **Tareas**.`], 'Abrí tu curso y entrá'],
  ] as const)('%s: particular y curso', (slug, deParticular, deCurso) => {
    for (const frase of deParticular) expect(particular(slug)).toContain(frase)
    expect(curso(slug)).toContain(deCurso)
  })

  it('el buscador y «Cómo hago» ofrecen el mismo título y resumen que la guía', () => {
    for (const g of GUIAS_PARA_BUSCAR) {
      const vista = guiaEnModalidad(leer(g.slug), 'particular')
      expect(ayudaEnModalidad(g.titulo, 'particular')).toBe(vista.titulo)
      expect(ayudaEnModalidad(g.resumen, 'particular')).toBe(vista.resumen)
    }
  })

  it('sin modalidad: identidad', () => {
    for (const slug of GUIAS) expect(guiaEnModalidad(leer(slug), null)).toEqual(leer(slug))
  })
})

describe('EQD8.2 · los primeros pasos como los muestra cada modalidad', () => {
  const texto = (m: 'curso' | 'particular') =>
    guiaEnModalidad(parsearGuia(readFileSync(join(process.cwd(), 'content', 'ayuda', 'cargar-el-programa.md'), 'utf8'), 'cargar-el-programa')!, m)
      .partes.map((p) => (p.tipo === 'texto' ? p.markdown : ''))
      .join('\n')

  it('en curso el paso 2 es crear el curso y no habla de particulares', () => {
    expect(texto('curso')).toContain('2. **Creá tu curso.**')
    expect(texto('curso')).toContain('4. **Mandáselo a un curso**.')
    expect(texto('curso')).not.toContain('Mandáselo a tu alumno')
  })

  it('en particular, a tu alumno', () => {
    expect(texto('particular')).toContain('2. **Agregá un alumno.**')
    expect(texto('particular')).toContain('4. **Mandáselo a tu alumno**.')
  })
})
