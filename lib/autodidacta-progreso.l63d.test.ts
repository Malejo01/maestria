/** ux84 · «Para reforzar» y «Lo que más te cuesta todavía» nombran los mismos temas, en el mismo orden. */
import { describe, expect, it } from 'vitest'
import { fotoDeNiveles, mensajeDeProgreso, temasAReforzar, type EstadoConConteo } from './autodidacta-progreso'
import { RESULTADOS } from './textos'

const flojo = (tema: string, correctas: number, total: number): EstadoConConteo => ({ tema, estado: 'reforzar', correctas, total })

describe('ux84', () => {
  const estados = [flojo('Dominio e imagen', 3, 10), flojo('Composición', 0, 3), flojo('Límite', 0, 2), flojo('Continuidad', 1, 5)]

  it('primero el que peor viene; con empate, el orden del programa', () => {
    expect(temasAReforzar(estados)).toEqual(['Composición', 'Límite', 'Continuidad', 'Dominio e imagen'])
  })
  it('el mensaje del final usa la misma lista', () => {
    const despues = fotoDeNiveles(estados)
    expect(mensajeDeProgreso({ antes: despues, resultadosAntes: 1, despues, diasAlExamen: 50, estados }).flojos).toEqual(temasAReforzar(estados))
  })
  it('hay un subtítulo del diagnóstico para cuando no hay temas firmes', () => {
    expect(RESULTADOS.autodidacta.diagnostico.subtituloSinFirmes).not.toMatch(/firme/)
  })
})
