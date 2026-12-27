import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AI_LIMITS } from '@/lib/ai-rate-limit'
import { DEFAULT_GUEST_DAILY_BUDGET_USD } from '@/lib/ai-usage'
import { reglaDeTope } from '@/lib/tope-de-escrituras'
vi.mock('@/lib/tope-de-escrituras', async (original) => {
  const real = await original<typeof import('@/lib/tope-de-escrituras')>()
  return { ...real, reglaDeTope: vi.fn(real.reglaDeTope) }
})

import {
  ESCRITURAS_DE_UNA_PRACTICA, pedidoEstaEn, escenariosDeEscrituras, escenariosDeLosLinks, escenariosDeLosLinksDelPiloto, escriturasPorPractica,
  CONSULTA_DE_COSTOS, costosDeFilas, escenarios, escenariosDelPiloto, esSoloLectura, topesDelCodigo,
  type CostosPorUso, type TopesDelPortal,
} from './capacidad-del-piloto'

// Costos inventados y redondos para que las cuentas se hagan a mano.
// Una generación = 0,02 (mediana) o 0,04 (p90) + 1 verificación de 0,01 (mediana) o 0,02 (p90).
const COSTOS: CostosPorUso = {
  generacion: { mediana: 0.02, p90: 0.04 },
  verificador: { mediana: 0.01, p90: 0.02 },
  verificacionesPorGeneracion: 1,
}
// Topes inventados: pozo 6, 8 por día, 6 por hora, 60 altas por hora, global 15.
const TOPES: TopesDelPortal = { pozoInvitadosUsd: 6, pozoGlobalUsd: 15, porInvitadoPorDia: 8, porInvitadoPorHora: 6, altasPorHoraPorIp: 60 }

describe('escenarios', () => {
  it('un curso de 30 que practica una vez cada uno: no corta nada', () => {
    const [a] = escenarios(COSTOS, TOPES, [{ nombre: 'A', invitados: 30, generacionesPorInvitado: 1, horasDeClase: 2, horaDeInicio: 8 }])
    // mediana por generación: 0,02 + 1 × 0,01 = 0,03; p90: 0,04 + 0,02 = 0,06
    expect(a.costoPorGeneracion).toEqual({ mediana: 0.03, p90: 0.06 })
    // 30 × 1 × 0,03 = 0,90 ; p90: 30 × 0,06 = 1,80
    expect(a.gastoDelDiaUsd.mediana).toBeCloseTo(0.9, 6)
    expect(a.gastoDelDiaUsd.p90).toBeCloseTo(1.8, 6)
    expect(a.cortaPrimero).toBe('ninguno')
    expect(a.generacionesQueLeQuedan).toBe(7)
    expect(a.invitadosQueAlcanzaElPozo.mediana).toBe(200) // 6 / 0,03
    expect(a.invitadosQueAlcanzaElPozo.p90).toBe(100) // 6 / 0,06
    expect(a.horaDeCorte.mediana).toBeNull()
  })

  it('tres cursos de 30 detrás de una IP: corta primero la IP (90 altas > 60 por hora)', () => {
    const [b] = escenarios(COSTOS, TOPES, [{ nombre: 'B', invitados: 90, generacionesPorInvitado: 2, horasDeClase: 3, horaDeInicio: 8 }])
    expect(b.cortaLaIp).toBe(true)
    expect(b.invitadosQueQuedanAfuera).toBe(30) // 90 - 60 en la primera hora
    expect(b.cortaPrimero).toBe('ip')
    // gasto: 90 × 2 × 0,03 = 5,40 (no llega a 6) ; p90: 90 × 2 × 0,06 = 10,80 (sí llega)
    expect(b.gastoDelDiaUsd.mediana).toBeCloseTo(5.4, 6)
    expect(b.gastoDelDiaUsd.p90).toBeCloseTo(10.8, 6)
    expect(b.horaDeCorte.mediana).toBeNull()
    // p90: 6 / 10,8 = 5/9 de las 3 horas = 1,6667 h después de las 8
    expect(b.horaDeCorte.p90).toBeCloseTo(8 + (3 * 6) / 10.8, 6)
  })

  it('el peor caso: todos agotan sus 8; el pozo corta antes que el tope por invitado', () => {
    const [c] = escenarios(COSTOS, TOPES, [{ nombre: 'C', invitados: 90, generacionesPorInvitado: 8, horasDeClase: 4, horaDeInicio: 8 }])
    // 90 × 8 × 0,03 = 21,6 ; supera el pozo de 6 y el global de 15
    expect(c.gastoDelDiaUsd.mediana).toBeCloseTo(21.6, 6)
    expect(c.cortaPrimero).toBe('ip') // la IP corta en la primera hora, antes que el pozo
    expect(c.alcanzaElPozo.mediana).toBe(true)
    expect(c.alcanzaElGlobal.mediana).toBe(true)
    // 6 / 21,6 de 4 horas = 1,1111 h
    expect(c.horaDeCorte.mediana).toBeCloseTo(8 + (4 * 6) / 21.6, 6)
    // después del pozo, cada invitado se queda con lo que no gastó
    expect(c.generacionesQueLeQuedan).toBe(0)
  })

  it('sin IP que corte, en el peor caso corta primero el pozo', () => {
    const [d] = escenarios(COSTOS, TOPES, [{ nombre: 'D', invitados: 50, generacionesPorInvitado: 8, horasDeClase: 4, horaDeInicio: 8 }])
    // 50 × 8 × 0,03 = 12 > 6
    expect(d.cortaLaIp).toBe(false)
    expect(d.cortaPrimero).toBe('pozo')
  })

  it('el ritmo por hora topa el sublímite por hora: 8 en 1 hora corta por hora', () => {
    const [e] = escenarios(COSTOS, TOPES, [{ nombre: 'E', invitados: 5, generacionesPorInvitado: 8, horasDeClase: 1, horaDeInicio: 8 }])
    expect(e.cortaPrimero).toBe('por-invitado-hora')
  })

  it('pedir más de 8 por invitado corta por día', () => {
    const [f] = escenarios(COSTOS, TOPES, [{ nombre: 'F', invitados: 5, generacionesPorInvitado: 10, horasDeClase: 8, horaDeInicio: 8 }])
    expect(f.cortaPrimero).toBe('por-invitado-dia')
    expect(f.generacionesQueLeQuedan).toBe(0)
  })

  it('cambiar un tope cambia el resultado', () => {
    const def = { nombre: 'B', invitados: 90, generacionesPorInvitado: 2, horasDeClase: 3, horaDeInicio: 8 }
    expect(escenarios(COSTOS, TOPES, [def])[0].cortaLaIp).toBe(true)
    expect(escenarios(COSTOS, { ...TOPES, altasPorHoraPorIp: 100 }, [def])[0].cortaLaIp).toBe(false)
    expect(escenarios(COSTOS, { ...TOPES, pozoInvitadosUsd: 3 }, [def])[0].alcanzaElPozo.mediana).toBe(true)
  })
})

describe('topes del código (importados, no copiados)', () => {
  it('lee las constantes reales', () => {
    const t = topesDelCodigo(6)
    expect(t.pozoInvitadosUsd).toBe(6)
    expect(t.porInvitadoPorDia).toBe(AI_LIMITS.autodidacta.guest.perDay)
    expect(t.porInvitadoPorHora).toBe(AI_LIMITS.autodidacta.guest.perHour)
    expect(t.altasPorHoraPorIp).toBe(reglaDeTope('POST', '/api/i/x/entrar', false)?.max)
    expect(topesDelCodigo().pozoInvitadosUsd).toBe(DEFAULT_GUEST_DAILY_BUDGET_USD)
  })

  it('COM1a · con los topes del código, el escenario B (90 × 2) no corta la IP y no deja a nadie afuera', () => {
    const [, b] = escenariosDelPiloto(COSTOS, topesDelCodigo(6))
    expect(b.invitados).toBe(90)
    expect(b.cortaLaIp).toBe(false)
    expect(b.invitadosQueQuedanAfuera).toBe(0)
  })

  it('escenariosDelPiloto devuelve los tres escenarios del documento', () => {
    const r = escenariosDelPiloto(COSTOS, topesDelCodigo(6))
    expect(r.map((e) => e.nombre)).toHaveLength(3)
  })
})

describe('costosDeFilas', () => {
  it('arma los costos con generación y verificador, y la razón de verificaciones por generación', () => {
    const costos = costosDeFilas([
      { endpoint: 'autodidacta', model: 'm', llamadas: 10, mediana: 0.02, p90: 0.04, total: 0.3 },
      { endpoint: 'verificar_pregunta', model: 'm', llamadas: 20, mediana: 0.005, p90: 0.01, total: 0.1 },
    ])!
    expect(costos.generacion).toEqual({ mediana: 0.02, p90: 0.04 })
    expect(costos.verificador).toEqual({ mediana: 0.005, p90: 0.01 })
    expect(costos.verificacionesPorGeneracion).toBe(2)
  })
  it('la razón cuenta también las generaciones de cuestionarios, que se verifican igual', () => {
    const costos = costosDeFilas([
      { endpoint: 'autodidacta', model: 'm', llamadas: 10, mediana: 0.02, p90: 0.04, total: 0.3 },
      { endpoint: 'quiz_generation', model: 'm', llamadas: 10, mediana: 0.02, p90: 0.04, total: 0.3 },
      { endpoint: 'verificar_pregunta', model: 'm', llamadas: 60, mediana: 0.005, p90: 0.01, total: 0.1 },
    ])
    expect(costos?.verificacionesPorGeneracion).toBe(3) // 60 / (10 + 10)
  })
  it('sin filas de generación devuelve null', () => {
    expect(costosDeFilas([])).toBeNull()
  })
})

describe('la consulta del script', () => {
  it('es de solo lectura y no nombra personas ni contenido', () => {
    expect(esSoloLectura(CONSULTA_DE_COSTOS)).toBe(true)
    const select = CONSULTA_DE_COSTOS.slice(0, CONSULTA_DE_COSTOS.search(/\bFROM\b/i))
    for (const prohibido of [/user_id/i, /\bname\b/i, /\bemail\b/i, /prompt/i]) {
      expect(select).not.toMatch(prohibido)
    }
    expect(CONSULTA_DE_COSTOS).not.toMatch(/\bname\b|\bemail\b|prompt/i)
    expect(CONSULTA_DE_COSTOS).not.toMatch(/GROUP BY[^)]*user_id/i)
  })
})

describe('CY3 · los topes de los links', () => {
  const real = reglaDeTope as unknown as ReturnType<typeof vi.fn>
  const original = real.getMockImplementation()! as typeof reglaDeTope
  afterEach(() => { real.mockImplementation(original) })

  const conTopeDelLink = (max: number) => real.mockImplementation((metodo: string, ruta: string, conCuenta: boolean) => {
    const regla = original(metodo, ruta, conCuenta)
    return regla && regla.grupo === 'link-de-curso' ? { ...regla, max } : regla
  })

  it('el tope del link se lee de la regla del código: 200 por hora, por IP', () => {
    const [e] = escenariosDeLosLinks([{ alumnas: 1, cursos: 1, vistasPorAlumna: 1, vistasDeLaDocente: 0 }])
    expect(e.tope.grupo).toBe('link-de-curso')
    expect(e.tope.max).toBe(200)
    expect(e.tope.ventanaMs).toBe(60 * 60 * 1000)
  })

  it('un curso de 30, 2 vistas cada una y 1 de la docente: el corte llega en la vista 61 y queda afuera 1 alumna en su vuelta', () => {
    // 30 × 2 + 1 = 61 vistas contra 60 (el tope de antes de COM1b, fijado acá para conservar la cuenta). Sobra 1 (la 61, la vuelta de Google de la última). La primera vez entran todas: 1 + 30 = 31 <= 60.
    conTopeDelLink(60)
    const [e] = escenariosDeLosLinks([{ alumnas: 30, cursos: 1, vistasPorAlumna: 2, vistasDeLaDocente: 1 }])
    expect(e.vistasEnLaHora).toBe(61)
    expect(e.vistasDeMas).toBe(1)
    expect(e.vistaDelCorte).toBe(61)
    expect(e.alumnasAfuera).toBe(1)
    expect(e.alumnasSinLaPrimeraVista).toBe(0)
  })

  it('dos cursos de 30 detrás de una IP: 60 alumnas afuera, 2 sin ver el link ni la primera vez', () => {
    conTopeDelLink(60) // el tope de antes de COM1b, fijado acá para conservar la cuenta
    // 60 alumnas × 2 + 2 docentes × 1 = 122 vistas; sobran 62. Las últimas 62 son de 60 alumnas distintas (hay 60): afuera 60.
    // Primera vez: 2 + 60 = 62 contra 60: 2 alumnas no lo ven ni la primera vez.
    const [e] = escenariosDeLosLinks([{ alumnas: 30, cursos: 2, vistasPorAlumna: 2, vistasDeLaDocente: 1 }])
    expect(e.vistasEnLaHora).toBe(122)
    expect(e.vistasDeMas).toBe(62)
    expect(e.alumnasAfuera).toBe(60)
    expect(e.alumnasSinLaPrimeraVista).toBe(2)
  })

  it('COM1b · un curso de 90, 2 vistas cada una y 1 de la docente: 181 vistas contra 200, no queda nadie afuera', () => {
    const [e] = escenariosDeLosLinks([{ alumnas: 90, cursos: 1, vistasPorAlumna: 2, vistasDeLaDocente: 1 }])
    expect(e.vistasEnLaHora).toBe(181)
    expect(e.vistaDelCorte).toBeNull()
    expect(e.alumnasAfuera).toBe(0)
  })

  it('COM1b · mutación: con el tope en 199 el curso de 90 no deja a nadie afuera; con 180, deja a 1', () => {
    const entrada = { alumnas: 90, cursos: 1, vistasPorAlumna: 2, vistasDeLaDocente: 1 }
    conTopeDelLink(199)
    expect(escenariosDeLosLinks([entrada])[0].alumnasAfuera).toBe(0)
    conTopeDelLink(180)
    expect(escenariosDeLosLinks([entrada])[0].alumnasAfuera).toBe(1)
  })

  it('sin pasarse del tope, no hay corte', () => {
    const [e] = escenariosDeLosLinks([{ alumnas: 20, cursos: 1, vistasPorAlumna: 2, vistasDeLaDocente: 1 }])
    expect(e.vistasEnLaHora).toBe(41)
    expect(e.vistaDelCorte).toBeNull()
    expect(e.alumnasAfuera).toBe(0)
  })

  it('cambiar el max del link cambia el resultado: se lee la regla, no un número copiado', () => {
    real.mockImplementation((metodo: string, ruta: string, conCuenta: boolean) => {
      const regla = original(metodo, ruta, conCuenta)
      return regla && regla.grupo === 'link-de-curso' ? { ...regla, max: 100 } : regla
    })
    // 61 vistas contra 100: ya no corta. Con 60 alumnas: 121 contra 100, sobran 21.
    const [e] = escenariosDeLosLinks([{ alumnas: 30, cursos: 1, vistasPorAlumna: 2, vistasDeLaDocente: 1 }])
    expect(e.tope.max).toBe(100)
    expect(e.vistaDelCorte).toBeNull()
    expect(escenariosDeLosLinks([{ alumnas: 60, cursos: 1, vistasPorAlumna: 2, vistasDeLaDocente: 1 }])[0].alumnasAfuera).toBe(21)
  })

  it('las escrituras sin cuenta se leen de la regla: 300 por minuto, y cambiarla cambia el resultado', () => {
    const [a] = escenariosDeEscrituras([{ alumnas: 30, cortasPorPractica: 0 }])
    expect(a.tope.grupo).toBe('escrituras-sin-cuenta')
    expect(a.tope.max).toBe(300)
    expect(a.tope.ventanaMs).toBe(60 * 1000)
    real.mockImplementation((metodo: string, ruta: string, conCuenta: boolean) => {
      const regla = original(metodo, ruta, conCuenta)
      return regla && regla.grupo === 'escrituras-sin-cuenta' ? { ...regla, max: 100 } : regla
    })
    // 40 × 3 = 120 contra 100: floor(100 / 3) = 33 entran y 7 no.
    expect(escenariosDeEscrituras([{ alumnas: 40, cortasPorPractica: 0 }])[0].practicasQueNoEntran).toBe(7)
  })

  it('una práctica son 3 escrituras (materia, generación, resultado) más una por cada respuesta corta', () => {
    expect(escriturasPorPractica(0)).toBe(3)
    expect(escriturasPorPractica(8)).toBe(11)
  })

  it('30 a la vez, sin cortas: 90 de 300, entran todas', () => {
    const [e] = escenariosDeEscrituras([{ alumnas: 30, cortasPorPractica: 0 }])
    expect(e.escriturasEnElMinuto).toBe(90)
    expect(e.practicasQueNoEntran).toBe(0)
  })

  it('30 a la vez, con 8 cortas cada una: 30 × 11 = 330 de 300; entran floor(300 / 11) = 27 y 3 no', () => {
    const [e] = escenariosDeEscrituras([{ alumnas: 30, cortasPorPractica: 8 }])
    expect(e.escriturasEnElMinuto).toBe(330)
    expect(e.practicasQueEntran).toBe(27)
    expect(e.practicasQueNoEntran).toBe(3)
  })

  it('90 a la vez, sin cortas: 270 de 300, entran todas', () => {
    const [e] = escenariosDeEscrituras([{ alumnas: 90, cortasPorPractica: 0 }])
    expect(e.escriturasEnElMinuto).toBe(270)
    expect(e.practicasQueNoEntran).toBe(0)
  })

  describe('el conteo cita sus rutas', () => {
    const raiz = join(__dirname, '..')
    for (const e of ESCRITURAS_DE_UNA_PRACTICA) {
      it(`${e.que}: ${e.ruta} existe en app/api y el pedido está en ${e.archivo}`, () => {
        const carpeta = e.ruta.replace(/^\//, '').split('/').map((p) => (/^\d+$/.test(p) ? '[id]' : p === 'x' ? '[slug]' : p))
        expect(existsSync(join(raiz, 'app', ...carpeta, 'route.ts'))).toBe(true)
        expect(pedidoEstaEn(readFileSync(join(raiz, e.archivo), 'utf8'), e.ruta)).toBe(true)
      })
      it(`${e.que}: si el fetch de ${e.ruta} desaparece de ${e.archivo}, la guardia falla`, () => {
        const fuente = readFileSync(join(raiz, e.archivo), 'utf8')
        const sin = fuente.split('\n').map((l) => (pedidoEstaEn(l, e.ruta) ? '' : l)).join('\n')
        expect(sin).not.toBe(fuente)
        expect(pedidoEstaEn(sin, e.ruta)).toBe(false)
      })
      it(`${e.que}: sin cuenta cae en escrituras-sin-cuenta`, () => {
        expect(original('POST', e.ruta, false)?.grupo).toBe('escrituras-sin-cuenta')
      })
    }
  })

  describe('pedidoEstaEn', () => {
    const portada = () => readFileSync(join(__dirname, '..', 'components/portal/portada.tsx'), 'utf8')
    it('no depende de la línea: una línea en blanco arriba no la rompe (la guardia por número de línea sí se rompía)', () => {
      const fuente = portada()
      const antes = fuente.split('\n').findIndex((l) => l.includes('fetch(') && l.includes('/materias'))
      expect(antes).toBeGreaterThan(-1)
      const corrida = `\n${fuente}`.split('\n')
      expect(corrida[antes]).not.toContain('/materias')
      expect(pedidoEstaEn(`\n${fuente}`, '/api/i/x/materias')).toBe(true)
    })
    it('da true en cualquier línea, con comillas, con template literal y con encodeURIComponent', () => {
      expect(pedidoEstaEn("fetch('/api/generate-quiz', {})", '/api/generate-quiz')).toBe(true)
      expect(pedidoEstaEn('\n\n\nconst r = await fetch(`/api/i/${encodeURIComponent(p.slug)}/materias`, {})', '/api/i/x/materias')).toBe(true)
      expect(pedidoEstaEn('fetch(`/api/autodidacta/${ad.programId}/resultados`, {})', '/api/autodidacta/1/resultados')).toBe(true)
      expect(pedidoEstaEn('fetch(\n  `/api/autodidacta/${id}/resultados`)', '/api/autodidacta/1/resultados')).toBe(true)
    })
    it('EQC1.2: `enviarResultado` cuenta como el pedido, con la ruta de segundo argumento', () => {
      expect(pedidoEstaEn('enviarResultado(clave(ad, q.inicio), `/api/autodidacta/${ad.programId}/resultados`, {})', '/api/autodidacta/1/resultados')).toBe(true)
      expect(pedidoEstaEn('enviarResultado(clave, otra)\nconst u = `/api/autodidacta/${id}/uso`', '/api/autodidacta/1/resultados')).toBe(false)
    })
    it('da false sin el fetch, o con otra ruta que comparte el prefijo', () => {
      expect(pedidoEstaEn('const x = 1', '/api/generate-quiz')).toBe(false)
      expect(pedidoEstaEn('fetch(`/api/i/${s}/salir`, {})', '/api/i/x/materias')).toBe(false)
      expect(pedidoEstaEn('fetch(`/api/autodidacta/${id}/uso`)', '/api/autodidacta/1/resultados')).toBe(false)
      expect(pedidoEstaEn("fetch('/api/generate-quiz-v2', {})", '/api/generate-quiz')).toBe(false)
      expect(pedidoEstaEn("fetch('/api/generate-quiz?x=1', {})", '/api/generate-quiz')).toBe(true)
    })
    it('da false si la ruta aparece solo en un comentario o en un href', () => {
      expect(pedidoEstaEn("// fetch('/api/generate-quiz')", '/api/generate-quiz')).toBe(false)
      expect(pedidoEstaEn(" * await fetch('/api/generate-quiz')", '/api/generate-quiz')).toBe(false)
      expect(pedidoEstaEn('<a href="/api/generate-quiz">x</a>', '/api/generate-quiz')).toBe(false)
      expect(pedidoEstaEn('const u = `/api/i/${s}/materias`', '/api/i/x/materias')).toBe(false)
    })
  })

  it('los escenarios del documento salen de la función', () => {
    const { links, escrituras } = escenariosDeLosLinksDelPiloto()
    expect(links.map((l) => l.alumnasAfuera)).toEqual([0, 0, 0])
    expect(escrituras.map((e) => e.practicasQueNoEntran)).toEqual([0, 3, 0])
  })
})
