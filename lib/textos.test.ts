import { describe, expect, it } from 'vitest'

describe('LS5 · vocabularioDe', () => {
  const casos = [
    ['+ Grupo', '+ Curso'],
    ['Ver tus grupos', 'Ver tus cursos'],
    ['Cerrar grupo', 'Cerrar curso'],
    ['Reabrir grupo', 'Reabrir curso'],
    ['Grupo cerrado: sus alumnos ya no ven las tareas.', 'Curso cerrado: sus alumnos ya no ven las tareas.'],
  ] as const
  it('con modalidad curso dice «curso» donde el resto dice «grupo»', async () => {
    const { vocabularioDe } = await import('./textos')
    for (const [antes, despues] of casos) expect(vocabularioDe('curso')(antes)).toBe(despues)
  })
  it('con particular o sin modalidad queda igual', async () => {
    const { vocabularioDe } = await import('./textos')
    for (const m of ['particular', null, undefined] as const) for (const [antes] of casos) expect(vocabularioDe(m)(antes)).toBe(antes)
  })
  it('no toca palabras que sólo contienen «grupo»', async () => {
    const { vocabularioDe } = await import('./textos')
    expect(vocabularioDe('curso')('Agrupá por grupal')).toBe('Agrupá por grupal')
  })
})

describe('EQB29.2 · «Mandada a…» y «Cerrada en…» con varios', () => {
  const nombres = ['Grupo azul', '3°B', '3°C']
  it('curso: cuenta cursos y no toca los nombres', async () => {
    const { MIS_TAREAS, vocabularioDe } = await import('./textos')
    const v = vocabularioDe('curso')
    expect(MIS_TAREAS.mandadaA(nombres, 0, null, null, v)).toBe('Mandada a 3 cursos: Grupo azul, 3°B y +1')
    expect(MIS_TAREAS.cerradaEn(nombres.slice(0, 2), v)).toBe('Cerrada en 2 cursos: Grupo azul, 3°B')
  })
  it('particular o sin modalidad: como estaba', async () => {
    const { MIS_TAREAS, vocabularioDe } = await import('./textos')
    expect(MIS_TAREAS.mandadaA(nombres, 0, null, null, vocabularioDe('particular'))).toBe('Mandada a 3 grupos: Grupo azul, 3°B y +1')
    expect(MIS_TAREAS.cerradaEn(nombres.slice(0, 2))).toBe('Cerrada en 2 grupos: Grupo azul, 3°B')
  })
})

describe('L35-c (C498) · el paso 1 y los textos del seguimiento y de la práctica sin cuenta', () => {
  it('el paso 1 dice que se crea la materia con su temario', async () => {
    const { PRIMEROS_PASOS } = await import('./textos')
    expect(PRIMEROS_PASOS.pasos.temario.titulo).toBe('Creá tu materia con su temario')
  })
  it('curso: ninguno dice «grupo»', async () => {
    const { PAGINA_DEL_GRUPO, PRACTICA_SIN_CUENTA, PRIMEROS_PASOS, vocabularioDe } = await import('./textos')
    const v = vocabularioDe('curso')
    const textos = [PRIMEROS_PASOS.pasos.temario.titulo, PAGINA_DEL_GRUPO.cargando, PAGINA_DEL_GRUPO.queCargamos, PRACTICA_SIN_CUENTA.docente.noSePudoLeer]
    for (const t of textos) expect(v(t)).not.toMatch(/grupo/i)
  })
  it('particular: sus textos no dicen «curso» (ni «grupo»)', async () => {
    const { PAGINA_DEL_GRUPO, PRACTICA_SIN_CUENTA, PRIMEROS_PASOS, vocabularioDe } = await import('./textos')
    const v = vocabularioDe('particular')
    const textos = [PRIMEROS_PASOS.pasos.temario.titulo, PAGINA_DEL_GRUPO.cargandoParticular, PAGINA_DEL_GRUPO.queCargamosParticular, PRACTICA_SIN_CUENTA.docente.noSePudoLeerParticular]
    for (const t of textos) expect(v(t)).not.toMatch(/curso|grupo/i)
  })
})
