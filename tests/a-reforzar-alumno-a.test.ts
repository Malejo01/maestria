import { describe, expect, it } from 'vitest'
import * as textos from '@/lib/textos'

/**
 * L16-a · F3/C382: el alumno de «Me preparo solo» y la invitada del portal leen «A reforzar», nunca «flojo» ni «floja».
 * La docente y el admin siguen viendo «Flojo» (E9).
 *
 * Fuera de esta guardia: `CURSOS_INSTITUTO` (consentimiento, texto legal versionado), `SEGUIMIENTO_CURSO` (compartido con la
 * docente, también en la vista previa «cómo te ve tu docente») y los de B (`MI_PROGRESO`, `RESULTADO_DEL_DIAGNOSTICO`,
 * `PROGRESO_POR_TEMA`).
 */
const EXPORTS_DEL_ALUMNO = [
  'AUTODIDACTA',
  'AUTODIDACTA_PROGRESO',
  'AUTODIDACTA_SIN_FECHA',
  'MENSAJE_DE_PROGRESO',
  'CALENDARIO_DE_EXAMENES',
  'TRABAJO_PRACTICO',
  'LECTURA_DE_PROGRAMA',
  'COMPARTIR_PROGRESO',
  'PORTAL',
  'PORTAL_MATERIA',
  'PORTAL_VUELTA',
  'PEDIR_MATERIA',
  'PEDIDO_LISTO',
] as const

/** Ruta -> por qué puede decir «flojo». */
const EXCEPCIONES: Record<string, string> = {
  'CALENDARIO_DE_EXAMENES.sinFlojos': 'El calendario es una pantalla de la docente (/teacher/calendario).',
}

const PROHIBIDO = /floj[oa]/i

/** Los textos de un export. De una función se mira su código, así entran todas sus ramas. */
function textosDe(valor: unknown, ruta: string): [string, string][] {
  if (typeof valor === 'string') return [[ruta, valor]]
  // Solo los literales: el nombre de una variable (p. ej. `flojos`) no es un texto visible.
  if (typeof valor === 'function') return [[ruta, (String(valor).match(/'[^']*'|"[^"]*"|`[^`]*`/g) ?? []).join(' ').replace(/\$\{[^}]*\}/g, '')]]
  if (!valor || typeof valor !== 'object') return []
  return Object.entries(valor).flatMap(([k, v]) => textosDe(v, `${ruta}.${k}`))
}

const conFlojo = EXPORTS_DEL_ALUMNO.flatMap((nombre) => textosDe((textos as Record<string, unknown>)[nombre], nombre))
  .filter(([, texto]) => PROHIBIDO.test(texto))
  .map(([ruta]) => ruta)

describe('L16-a · «A reforzar» para el alumno', () => {
  it('ningún texto del alumno de A ni del portal dice «flojo» o «floja»', () => {
    for (const nombre of EXPORTS_DEL_ALUMNO) expect(textos[nombre], nombre).toBeDefined()
    expect(conFlojo.filter((ruta) => !(ruta in EXCEPCIONES))).toEqual([])
  })

  it('no sobran excepciones', () => {
    expect(Object.keys(EXCEPCIONES).filter((ruta) => !conFlojo.includes(ruta))).toEqual([])
  })

  it('el nivel más bajo se llama «A reforzar» y en una frase va entre comillas', () => {
    const P = textos.AUTODIDACTA_PROGRESO
    expect(P.niveles.flojo).toBe('A reforzar')
    expect(P.cambioBaja('Fracciones', P.niveles.regular, P.niveles.flojo)).toBe('Fracciones bajó de «Regular» a «A reforzar». Con otra práctica lo recuperás.')
  })
})
