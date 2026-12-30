import { describe, expect, it } from 'vitest'
import { hrefDeTarea } from '@/lib/avisos-alumno'
import { linkDeLaTarea } from '@/lib/compartir-tarea'

describe('K9 · el link de una tarea, sin el código del grupo', () => {
  it('es el mismo de los avisos de Mis tareas', () => {
    expect(linkDeLaTarea('https://x.test', 77)).toBe(`https://x.test${hrefDeTarea(77)}`)
  })
})
