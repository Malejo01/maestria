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
