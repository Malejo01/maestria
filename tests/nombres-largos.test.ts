/**
 * EQD3.2 (2) · Un nombre largo sin espacios (materia, grupo, docente, tarea) parte en renglones y no ensancha la pantalla.
 * jsdom no mide: se fija que cada lugar tenga el corte. `break-words` no alcanza adentro de una fila flexible.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const lineas = (ruta: string) => readFileSync(join(__dirname, '..', ruta), 'utf8').split('\n')
const CORTE = '[overflow-wrap:anywhere]'

const LUGARES: [ruta: string, donde: string, loQueSeEscribe: RegExp][] = [
  ['components/alumno/tarjeta-de-tarea.tsx', 'título, materia y docente de la tarea', /min-w-0 flex-1 \[/],
  ['components/alumno/mis-aulas.tsx', 'nombre del grupo', /\{nombreDe\(classroom\)\}<\/h3>/],
  ['components/alumno/mis-aulas.tsx', '«Te invitó …»', /T\.grupos\.teInvito\(classroom\.teacherName\)/],
  ['components/alumno/mis-aulas.tsx', 'qué ve su docente', /T\.grupos\.queVe\(/],
  ['components/entrada/link-de-grupo.tsx', 'la tarjeta del link del grupo', /<TarjetaEntrada/],
  ['components/alumno/progreso/filtros-del-historial.tsx', 'las materias para filtrar', /<Opcion key=\{m\} activa=\{materia === m\}/],
  ['components/alumno/progreso/intento-del-historial.tsx', 'el título de cada intento', /<span title=\{titulo\}/],
  ['components/alumno/progreso/intento-del-historial.tsx', 'su materia', /\{materia && <span/],
  ['components/portal/portada.tsx', 'el saludo por el nombre', /PORTAL\.portada\.hola/],
  ['components/ui/toaster.tsx', 'el aviso que nombra el grupo al entrar', /gap-1/],
]

describe('EQD3.2 · los nombres largos parten en renglones', () => {
  it.each(LUGARES)('%s: %s', (ruta, _donde, patron) => {
    const halladas = lineas(ruta).filter((l) => patron.test(l))
    expect(halladas.length).toBeGreaterThan(0)
    for (const linea of halladas) expect(linea).toContain(CORTE)
  })

  it('el desplegable de materias no crece con la opción más larga', () => {
    expect(lineas('components/alumno/progreso/filtros-del-historial.tsx').find((l) => l.includes('<select'))).toContain('min-w-0')
  })
})
