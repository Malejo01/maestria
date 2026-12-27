import { describe, expect, it } from 'vitest'
import { textosDelLimite } from './pantalla-de-limite'
import type { CuerpoDeBloqueo } from '@/lib/planes'

/** EQD1.2 · En el plan Aula, el alta de un alumno no se frena por un tope de alumnos: la pantalla no puede decir eso. */
const bloqueo = {
  error: 'x',
  plan: { motivo: 'solo_particular', tipo: 'aula', estado: 'activo', alumnos: 3, cupo: 5, cupoGratis: 2, siguiente: { nivel: 1 } },
} as unknown as CuerpoDeBloqueo

describe('límite «solo_particular»', () => {
  it('dice que el plan Aula no lo incluye y cómo seguir, sin contar alumnos', () => {
    const { titulo, detalle } = textosDelLimite(bloqueo)
    expect(titulo).toBe('No viene con el plan Aula')
    expect(detalle).toBe('Las fichas, el diagnóstico y las tareas de cada alumno vienen con el plan Particular. Los de tu curso entran con el link o el código del grupo, y las tareas van para todo el grupo.')
  })
})
