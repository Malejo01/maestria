import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ACCIONES, accionPorId, accionesPara, articulosDeAyuda, indiceEnTexto, pasoDeLaAccion, respuestaEnModalidad } from '@/lib/como-hago'
import { GUIAS, type GuiaLeida } from '@/lib/ayuda'
import { resultadosDeAyuda } from '@/lib/buscador-de-la-barra'
import { CREAR_GRUPO, INFORME_IMPRESO, MENSAJES_WHATSAPP, PAGINA_DEL_GRUPO, MIS_GRUPOS, MIS_TAREAS, vocabularioDe } from '@/lib/textos'

function fuentes(dir: string, salida: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) fuentes(p, salida)
    else if (/\.tsx$/.test(n) && !/\.test\./.test(n)) salida.push(readFileSync(p, 'utf8'))
  }
  return salida
}
const CODIGO = [...fuentes(join(process.cwd(), 'components')), ...fuentes(join(process.cwd(), 'app'))].join('\n')

describe('índice de acciones (AN5)', () => {
  it('los id no se repiten', () => {
    expect(new Set(ACCIONES.map((a) => a.id)).size).toBe(ACCIONES.length)
  })

  it('cada acción apunta a un data-recorrido que existe en el código', () => {
    for (const a of ACCIONES) {
      // AT6a: «Mi cuenta» arma sus renglones con una lista (`recorrido: 'cuenta-avisos'`) y los pasa a `data-recorrido`.
      const literal = CODIGO.includes(`data-recorrido="${a.objetivo}"`) || CODIGO.includes(`recorrido: '${a.objetivo}'`)
      const pestana = a.objetivo.startsWith('tareas-') && CODIGO.includes('data-recorrido={`tareas-${p}`}')
      expect(literal || pestana, `${a.id} → ${a.objetivo}`).toBe(true)
    }
  })

  it('las rutas son internas y todas tienen texto y sinónimos', () => {
    for (const a of ACCIONES) {
      expect(a.ruta).toMatch(/^\/(teacher|cuenta)/)
      expect(a.texto.length).toBeGreaterThan(10)
      expect(a.sinonimos.length).toBeGreaterThan(2)
    }
  })

  it('accionPorId sólo conoce lo del índice', () => {
    expect(accionPorId('mandar-tarea')?.objetivo).toBe('asignar')
    expect(accionPorId('inventada')).toBeNull()
    expect(accionPorId(null)).toBeNull()
  })

  it('el paso del recorrido trae ruta, objetivo y texto', () => {
    expect(pasoDeLaAccion(ACCIONES[0])).toEqual({ ruta: ACCIONES[0].ruta, objetivo: ACCIONES[0].objetivo, texto: ACCIONES[0].texto })
  })

  it('el índice en texto lista acciones y artículos; descarta guías fuera de GUIAS', () => {
    const guia = (slug: string): GuiaLeida => ({ slug: slug as never, titulo: `T ${slug}`, resumen: 'r', orden: 1, accion: null, accionTexto: null, partes: [] })
    const arts = articulosDeAyuda([guia(GUIAS[0]), guia('rara')])
    expect(arts.map((a) => a.slug)).toEqual([GUIAS[0]])
    const t = indiceEnTexto(ACCIONES, arts)
    expect(t).toContain('mandar-tarea:')
    expect(t).toContain(`${GUIAS[0]}:`)
  })
})

describe('botón visible y paso previo (AN5b)', () => {
  it('cada acción dice cómo se ve su botón y su previa existe en el índice (sin ciclos)', () => {
    for (const a of ACCIONES) {
      expect(a.boton.length, a.id).toBeGreaterThan(2)
      if (a.previa) {
        const previa = accionPorId(a.previa.id)
        expect(previa, `${a.id} → ${a.previa.id}`).not.toBeNull()
        expect(previa?.previa?.id).not.toBe(a.id)
        expect(a.previa.aviso.length).toBeGreaterThan(15)
      }
    }
  })

  it('«mandar tarea» sin tareas: el paso avisa y ofrece armar una', () => {
    const paso = pasoDeLaAccion(accionPorId('mandar-tarea')!)
    expect(paso.sinObjetivo?.texto).toBe('Todavía no tenés tareas guardadas: primero armá una.')
    expect(paso.sinObjetivo?.accion?.paso).toMatchObject({ objetivo: 'tareas-armar' })
    // El paso previo no encadena otro aviso.
    expect(paso.sinObjetivo?.accion?.paso.sinObjetivo).toBeUndefined()
  })

  it.each([
    ['curso', 'Ir a: Crear un curso'],
    [null, 'Ir a: Crear un grupo'],
  ] as const)('EQB35.1 · el paso que falta se llama como en la modalidad de quien pregunta (%s)', (m, texto) => {
    const paso = pasoDeLaAccion(accionPorId('descargar-notas', m)!)
    expect(paso.sinObjetivo?.accion?.texto).toBe(texto)
    expect(paso.sinObjetivo?.accion?.paso.texto).toBe(accionPorId('crear-grupo', m)!.texto)
  })

  it('una acción sin previa no trae aviso', () => {
    expect(pasoDeLaAccion(accionPorId('armar-tarea')!).sinObjetivo).toBeUndefined()
  })

  it('el índice para la IA incluye el botón', () => {
    expect(indiceEnTexto(ACCIONES, [])).toContain('botón: «Mandar a mi curso»')
  })
})

describe('EQB28.3 · el índice habla como la pantalla de cada modalidad', () => {
  const textoDe = (a: (typeof ACCIONES)[number]) => [a.titulo, a.texto, a.boton, a.previa?.aviso ?? ''].join(' ')

  it('curso: nada dice «grupo» y los botones son los que se ven', () => {
    for (const a of accionesPara('curso')) expect(textoDe(a), a.id).not.toMatch(/\bgrupos?\b/i)
    expect(accionPorId('crear-grupo', 'curso')!.boton).toBe(`«${vocabularioDe('curso')(CREAR_GRUPO.boton)}»`)
    expect(accionPorId('crear-grupo', 'curso')!.titulo).toBe('Crear un curso')
    expect(accionPorId('mandar-tarea', 'curso')!.boton).toBe(`«${MIS_TAREAS.mandarSegun('curso', 3)}»`)
    expect(accionPorId('mandar-tarea', 'curso')!.titulo).toBe('Mandar una tarea a un curso')
  })

  it('particular: «Mandar» nombra el botón de sus alumnos', () => {
    const mandar = accionPorId('mandar-tarea', 'particular')!
    expect(mandar.boton).toContain(`«${MIS_TAREAS.mandarSegun('particular', 2)}»`)
    expect(mandar.boton).toContain(`«${MIS_TAREAS.mandarSegun('particular', 1)}»`)
    expect(textoDe(mandar)).not.toMatch(/grupo|curso/i)
  })

  it('el índice de la IA (sin modalidad) no repite nombres que al pasar a «curso» se dupliquen', () => {
    // EQB28.3b · «crear grupo» nombra uno solo: el de curso sale de `vocabularioDe` al mostrar.
    expect(accionPorId('crear-grupo')!.boton).toBe('«Crear grupo»')
    expect(accionPorId('mandar-tarea')!.boton).toContain('«Mandar a mis alumnos»')
  })

  it('sin dato: la tarjeta de la tarea dice «Mandar a mi curso» (mis-tareas), el resto «grupo»', () => {
    expect(accionPorId('mandar-tarea', null)!.boton).toBe(`«${MIS_TAREAS.mandarSegun('curso', 3)}»`)
    expect(accionPorId('crear-grupo', null)!.titulo).toBe('Crear un grupo')
  })

  it('no cambia ids ni sinónimos; curso y sin dato, tampoco rutas ni objetivos', () => {
    const firma = (l: typeof ACCIONES) => l.map((a) => [a.id, a.ruta, a.objetivo, a.sinonimos])
    const nombres = (l: typeof ACCIONES) => l.map((a) => [a.id, a.sinonimos])
    for (const m of ['curso', null] as const) expect(firma(accionesPara(m))).toEqual(firma(ACCIONES))
    expect(nombres(accionesPara('particular'))).toEqual(nombres(ACCIONES))
  })
})

describe('EQB32.2 · la particular lee lo que ve: Alumnos y la materia', () => {
  const de = (id: string, m: 'particular' | 'curso') => accionPorId(id, m)!
  const VER_LINK = `«${MIS_GRUPOS.verLink}»`
  const A_ALUMNOS = { ruta: '/teacher?seccion=alumnos&vista=alumnos', objetivo: 'link-materia' }

  it('ninguna acción, ni su paso del recorrido, dice «grupo» ni «curso»', () => {
    for (const a of accionesPara('particular')) {
      const paso = pasoDeLaAccion(a)
      const visto = [a.titulo, a.texto, a.boton, a.previa?.aviso, paso.texto, paso.sinObjetivo?.texto, paso.sinObjetivo?.accion?.texto, paso.sinObjetivo?.accion?.paso.texto].join(' ')
      expect(visto, a.id).not.toMatch(/\b(grupos?|cursos?)\b/i)
    }
  })

  it('EQB35.1 · curso: ningún paso del recorrido dice «grupo»', () => {
    for (const a of accionesPara('curso')) {
      const paso = pasoDeLaAccion(a)
      const visto = [paso.texto, paso.sinObjetivo?.texto, paso.sinObjetivo?.accion?.texto, paso.sinObjetivo?.accion?.paso.texto].join(' ')
      expect(visto, a.id).not.toMatch(/\bgrupos?\b/i)
    }
  })

  it('cada objetivo existe en el código', () => {
    for (const a of accionesPara('particular')) {
      const hay = CODIGO.includes(`data-recorrido="${a.objetivo}"`) || CODIGO.includes(`recorrido: '${a.objetivo}'`) || a.objetivo.startsWith('tareas-')
      expect(hay, `${a.id} → ${a.objetivo}`).toBe(true)
    }
  })

  it('crear-grupo: en particular es pasar el link de la materia', () => {
    expect(de('crear-grupo', 'particular')).toMatchObject({ ...A_ALUMNOS, titulo: 'Pasarles el link a mis alumnos', boton: VER_LINK })
    expect(de('crear-grupo', 'curso')).toMatchObject({ objetivo: 'crear-grupo', titulo: 'Crear un curso', boton: '«Crear curso»' })
  })

  it.each([
    ['importar-alumnos', '«Importar una lista» (dentro de la materia)', '«Importar una lista» (dentro del curso)'],
    ['en-vivo', '«rindiendo ahora» (en la tarea abierta de tu materia, pestaña Tareas)', '«rindiendo ahora» (en la tarea abierta de tu curso, pestaña Tareas)'],
    ['quien-falta', '«Quién falta» (en la tarea de tu materia, pestaña Tareas)', '«Quién falta» (en la tarea de tu curso, pestaña Tareas)'],
  ])('%s: entra por Alumnos a la materia; el curso, por su curso', (id, particular, curso) => {
    const a = de(id, 'particular')
    expect(a).toMatchObject({ ...A_ALUMNOS, boton: particular })
    expect(a.texto).toContain(VER_LINK)
    expect(a.texto).toContain('tu materia')
    // EQB34.2b · «Abrí tu curso» señala la lista; importar también se puede empezar creando uno.
    const objetivo = id === 'importar-alumnos' ? 'crear-grupo' : 'lista-de-grupos'
    expect(de(id, 'curso')).toMatchObject({ ruta: '/teacher?seccion=alumnos&vista=grupos', objetivo, boton: curso })
    expect(a.previa).toBeUndefined()
  })

  it.each(['curso', null] as const)('EQB34.2b · lo que manda a abrir un grupo no señala «Crear grupo» (%s)', (m) => {
    // La excepción dice «o creá uno con este botón»: ahí el botón iluminado es el que corresponde.
    const abren = accionesPara(m).filter((a) => /abrí tu (curso|grupo)/i.test(a.texto) && !a.texto.includes('creá uno con este botón'))
    expect(abren.map((a) => a.id)).toEqual(['descargar-notas', 'imprimir-informe', 'en-vivo', 'quien-falta', 'cerrar-tarea'])
    for (const a of abren) {
      expect(a.objetivo, a.id).toBe('lista-de-grupos')
      expect(a.previa?.id, a.id).toBe('crear-grupo')
    }
  })

  it.each(['particular', 'curso', null] as const)('quien-falta nombra el botón de recordar como se ve (%s)', (m) => {
    expect(accionPorId('quien-falta', m)!.texto).toContain(`«${MENSAJES_WHATSAPP.botones.recordarATodos}»`)
  })
})

describe('EQB28.3b · la respuesta de la IA en la modalidad de quien la lee', () => {
  it('curso: lo que la IA copia del índice no queda duplicado', () => {
    const copiado = `Tocá ${accionPorId('crear-grupo')!.boton}. ${accionPorId('crear-grupo')!.titulo}.`
    expect(respuestaEnModalidad(copiado, 'curso')).toBe('Tocá «Crear curso». Crear un curso.')
  })

  it('curso: si igual nombra las dos, queda una', () => {
    expect(respuestaEnModalidad('Tocá «Crear grupo» (o «Crear curso», si das cursos).', 'curso')).toBe('Tocá «Crear curso».')
    expect(respuestaEnModalidad('Tocá «Crear grupo» o «Crear curso».', 'curso')).toBe('Tocá «Crear curso».')
    expect(respuestaEnModalidad('Elegí tu grupo o curso.', 'curso')).toBe('Elegí tu curso.')
  })

  it('curso: los títulos de las guías y sus links quedan como son', () => {
    const texto = 'En tu grupo: leé «Grupos y alumnos» (/ayuda/grupos-y-alumnos). Grupos y alumnos lo explica.'
    expect(respuestaEnModalidad(texto, 'curso')).toBe('En tu curso: leé «Cursos y alumnos» (/ayuda/grupos-y-alumnos). Cursos y alumnos lo explica.')
  })

  it('sin modalidad: el texto queda igual', () => {
    const texto = 'Tocá «Crear grupo» (o «Crear curso», si das cursos). Leé «Grupos y alumnos».'
    expect(respuestaEnModalidad(texto, null)).toBe(texto)
  })

  it('EQB35.1 · particular: traduce los botones, menús, pestañas y frases de la ayuda', () => {
    const boton = `«${MIS_GRUPOS.verLink}»`
    for (const nombre of ['«Crear grupo»', '«Crear curso»', '«+ Grupo»', '«+ Curso»', 'Crear grupo', 'Crear curso']) {
      expect(respuestaEnModalidad(`Tocá ${nombre}.`, 'particular'), nombre).toBe(`Tocá ${boton}.`)
    }
    expect(respuestaEnModalidad('Tocá «Crear grupo» (o «Crear curso», si das cursos).', 'particular')).toBe(`Tocá ${boton}.`)
    expect(respuestaEnModalidad(`Tocá ${accionPorId('mandar-tarea')!.boton}.`, 'particular')).toBe('Tocá «Mandar a mis alumnos».')
    expect(respuestaEnModalidad('Tocá «Mandar a mi grupo».', 'particular')).toBe('Tocá «Mandar a mis alumnos».')
    expect(respuestaEnModalidad('Pasales el link del grupo.', 'particular')).toBe('Pasales el link de la materia.')
  })

  it.each([
    ['Entrá en Grupos.', 'Entrá en Alumnos.'],
    ['Abrí la pestaña Grupos.', 'Abrí la pestaña Alumnos.'],
    ['Tocá «Grupos».', 'Tocá «Alumnos».'],
    ['Mandá la tarea a tu grupo con «Mandar a mis alumnos».', 'Mandá la tarea a tu grupo con «Mandar a mis alumnos».'],
  ])('EQB35.1 · particular: «%s»', (texto, esperado) => {
    expect(respuestaEnModalidad(texto, 'particular')).toBe(esperado)
  })

  // Decisión 24 del consejo: el texto libre queda como lo escribió la IA.
  it.each([
    'Cada grupo trabaja con una materia.',
    'Tu grupo aparece ordenado.',
    'Abrí tu grupo y mirá los alumnos del grupo.',
    'Mirá tus grupos y cada grupo.',
    'Tenés que crear un grupo.',
    'No hace falta crear un grupo.',
    'Grupos chicos rinden mejor. Armá un grupo de preguntas.',
  ])('EQB35.1 · particular: no toca «%s»', (texto) => {
    expect(respuestaEnModalidad(texto, 'particular')).toBe(texto)
  })

  it('EQB34.1 · particular: el link de la guía no se toca', () => {
    expect(respuestaEnModalidad('Leé «Grupos y alumnos» (/ayuda/grupos-y-alumnos).', 'particular')).toBe('Leé «Tus alumnos» (/ayuda/grupos-y-alumnos).')
  })
})

describe('EQB33.3 · descargar las notas e imprimir el informe', () => {
  it.each([
    ['descargar-notas', '«Descargar notas»', PAGINA_DEL_GRUPO.planilla.descargar],
    ['imprimir-informe', '«Imprimir informe»', INFORME_IMPRESO.boton],
  ])('%s nombra el botón que existe, en curso y en particular', (id, nombre, enPantalla) => {
    expect(nombre).toBe(`«${enPantalla}»`)
    // EQB34.2 · Señala la lista de cursos, no «+ Crear curso»; sin lista, ofrece crear uno.
    expect(accionPorId(id, 'curso')).toMatchObject({ ruta: '/teacher?seccion=alumnos&vista=grupos', objetivo: 'lista-de-grupos' })
    expect(CODIGO).toContain('data-recorrido="lista-de-grupos"')
    expect(pasoDeLaAccion(accionPorId(id, 'curso')!).sinObjetivo).toMatchObject({ texto: 'Todavía no tenés cursos abiertos: primero creá uno.' })
    expect(accionPorId(id, 'particular')).toMatchObject({ ruta: '/teacher?seccion=alumnos&vista=alumnos', objetivo: 'link-materia' })
    expect(accionPorId(id, 'particular')!.previa).toBeUndefined()
    for (const m of ['curso', 'particular', null] as const) {
      expect(accionPorId(id, m)!.boton).toContain(nombre)
      expect(accionPorId(id, m)!.texto).toContain(nombre)
    }
  })
})

describe('EQB36.2 · «crear curso» sin materias', () => {
  it.each(['curso', null] as const)('modalidad %s: el globo avisa que sin materias primero se crea una', (m) => {
    const { texto } = pasoDeLaAccion(accionPorId('crear-grupo', m)!)
    expect(texto).toContain('Si todavía no tenés materias, primero creás una')
  })
})

describe('EQB39.3 · quitar un alumno', () => {
  it.each([
    ['curso', '«Quitar de mis cursos»'],
    ['particular', '«Quitar de mis alumnos»'],
    [null, '«Quitar de mis grupos»'],
  ] as const)('nombra el botón de la ficha como se ve (%s)', (m, boton) => {
    const a = accionPorId('quitar-alumno', m)!
    expect(a).toMatchObject({ titulo: 'Quitar un alumno', ruta: '/teacher?seccion=alumnos&vista=alumnos', objetivo: 'ficha' })
    expect(a.boton).toContain(boton)
    expect(a.texto).toContain(boton)
    expect(a.previa?.id).toBe('agregar-alumno')
  })
})

describe('EQD8.2 · lo que existe y el buscador no encontraba', () => {
  it.each([
    ['cerrar tarea', 'cerrar-tarea'],
    ['reabrir', 'cerrar-tarea'],
    ['cerrar sesión', 'cerrar-sesion'],
    ['salir de mi cuenta', 'cerrar-sesion'],
    ['modo oscuro', 'modo-oscuro'],
  ])('«%s» encuentra %s', (texto, id) => {
    const acciones = resultadosDeAyuda(accionesPara(null), [], texto).filter((r) => r.tipo === 'accion')
    expect(acciones[0]?.accionId).toBe(id)
  })

  it.each(['curso', 'particular', null] as const)('cerrar una tarea nombra el botón que se ve (%s)', (m) => {
    const a = accionPorId('cerrar-tarea', m)!
    expect(a.texto).toContain(`«${PAGINA_DEL_GRUPO.tareas.cerrar}»`)
    expect(a.texto).toContain(`«${PAGINA_DEL_GRUPO.tareas.reabrir}»`)
    if (m === 'particular') expect([a.objetivo, /grupo|curso/i.test(a.texto + a.boton)]).toEqual(['link-materia', false])
  })
})
