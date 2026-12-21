import { describe, expect, it } from 'vitest'
import { errorDeGeneracion, hayAlgoAbajoDe,fechaDeFilaDelPlan, indiceDelSeparadorDelPlan } from '@/lib/autodidacta'
import { temasConPocasRespuestas, temasSinEvaluar, type EstadoConConteo } from '@/lib/autodidacta-progreso'
import { AUTODIDACTA as T } from '@/lib/textos'

describe('LS22 · errorDeGeneracion', () => {
  it('el 429 del tope trae el texto claro y el tiempo de espera', () => {
    const r = errorDeGeneracion({ status: 429, rateLimited: true, retryAfterSeconds: 7200, mensaje: 'x' })
    expect(r).toEqual({ tipo: 'tope', texto: 'Por hoy ya armaste todas las prácticas que se pueden. Podés volver en 2 horas; mientras, repasá lo que ya tenés abajo.' })
  })
  it('sin tiempo de espera, «más tarde»', () => {
    expect(errorDeGeneracion({ status: 429, rateLimited: true, mensaje: 'x' }).texto).toBe(T.topeDeIA.sinEspera)
    expect(T.topeDeIA.sinEspera).toContain('Podés volver a intentar más tarde')
  })
  it('otro fallo muestra el mensaje del servidor', () => {
    expect(errorDeGeneracion({ status: 500, mensaje: 'Se rompió' })).toEqual({ tipo: 'otro', texto: 'Se rompió' })
    expect(errorDeGeneracion({ status: 429, mensaje: 'sin marca' }).tipo).toBe('otro')
  })
})

describe('LS22 · el plan', () => {
  it('la fecha va en corto: jue 10/12', () => {
    expect(fechaDeFilaDelPlan('2026-12-10')).toBe('jue 10/12')
    expect(fechaDeFilaDelPlan('2027-01-05')).toBe('mar 5/1')
  })
  it('el separador va antes de los simulacros del final, sólo si el plan está plegado', () => {
    const f = (...s: boolean[]) => s.map((simulacro) => ({ simulacro }))
    expect(indiceDelSeparadorDelPlan(f(false, false, true, true), 5)).toBe(2)
    expect(indiceDelSeparadorDelPlan(f(false, false, true, true), 0)).toBe(-1)
    expect(indiceDelSeparadorDelPlan(f(false, false), 5)).toBe(-1)
    expect(indiceDelSeparadorDelPlan(f(true, true), 5)).toBe(-1)
  })
})

describe('LS22 · el aviso de «Sin datos»', () => {
  const e = (tema: string, estado: EstadoConConteo['estado'], correctas = 0, total = 0): EstadoConConteo => ({ tema, estado, correctas, total })
  it('alumno nuevo: lo que nunca se vio es «sin evaluar» y lo que tiene 1 respuesta, «pocas»', () => {
    const temas = Array.from({ length: 24 }, (_, i) => `T${i}`)
    const estados = temas.map((t, i) => (i < 8 ? e(t, 'sabido', 3, 3) : i < 20 ? e(t, 'sin_datos', 0, 1) : e(t, 'sin_datos', 0, 0)))
    expect(temasSinEvaluar(temas, estados)).toBe(4)
    expect(temasConPocasRespuestas(temas, estados)).toBe(12)
  })
  it('alumno viejo: los primeros 20 con 1 respuesta cuentan como «pocas» y el resto como «sin evaluar»', () => {
    const temas = Array.from({ length: 40 }, (_, i) => `T${i}`)
    const estados = temas.slice(0, 20).map((t) => e(t, 'sin_datos', 1, 1)) // sin fila para los otros 20
    expect(temasConPocasRespuestas(temas, estados)).toBe(20)
    expect(temasSinEvaluar(temas, estados)).toBe(20)
  })
  it('temas con nombre repetido: cada aparición cuenta con el estado de su nombre', () => {
    const estados = [e('A', 'sin_datos', 0, 1), e('B', 'sabido', 3, 3)]
    expect(temasConPocasRespuestas(['A', 'A', 'B', 'C'], estados)).toBe(2)
    expect(temasSinEvaluar(['A', 'A', 'B', 'C', 'C'], estados)).toBe(2)
  })
  it('el texto cuenta las dos cosas', () => {
    expect(T.sinDatosAviso(4, 8)).toBe('El diagnóstico dejó 4 temas sin evaluar. Otros 8 tienen pocas respuestas: practicalos para saber cómo vas.')
  })
  it('CD8 · sin diagnóstico hecho no dice «el diagnóstico dejó»', () => {
    expect(T.sinDatosSinDiagnostico(3, 20)).toBe('Practicaste 3 de 20 temas. Hacé el diagnóstico para cubrir el resto.')
    expect(T.sinDatosSinDiagnostico(1, 1)).toBe('Practicaste 1 de 1 tema. Hacé el diagnóstico para cubrir el resto.')
  })
  it('si una es 0 esa frase no va', () => {
    expect(T.sinDatosAviso(4, 0)).toBe('El diagnóstico dejó 4 temas sin evaluar.')
    expect(T.sinDatosAviso(0, 8)).toBe('8 temas tienen pocas respuestas: practicalos para saber cómo vas.')
    expect(T.sinDatosAviso(1, 1)).toBe('El diagnóstico dejó 1 tema sin evaluar. Otro tiene pocas respuestas: practicalo para saber cómo vas.')
  })
})

describe('BX1 · el tope sin nada para repasar abajo', () => {
  it('con «hayAlgoAbajo: false» no manda a repasar y devuelve la espera', () => {
    const r = errorDeGeneracion({ status: 429, rateLimited: true, retryAfterSeconds: 7200, mensaje: 'x', hayAlgoAbajo: false })
    expect(r).toEqual({ tipo: 'tope', texto: 'Por ahora no podemos armar más preguntas. Probá de nuevo en 2 horas.', sinSalida: true, segundos: 7200 })
    expect(r.texto).not.toContain('repasá')
  })
  it('sin tiempo de espera: «más tarde»', () => {
    expect(errorDeGeneracion({ status: 429, rateLimited: true, mensaje: 'x', hayAlgoAbajo: false }).texto).toBe(T.topeDeIA.sinSalida.sinEspera)
  })
  it('donde sí hay algo abajo el texto viejo sigue igual, sin «sinSalida»', () => {
    const r = errorDeGeneracion({ status: 429, rateLimited: true, retryAfterSeconds: 7200, mensaje: 'x', hayAlgoAbajo: true })
    expect(r.texto).toContain('repasá lo que ya tenés abajo')
    expect(r.sinSalida).toBeUndefined()
  })
  it('un error que no es el tope no cambia', () => {
    expect(errorDeGeneracion({ status: 500, mensaje: 'Se rompió', hayAlgoAbajo: false })).toEqual({ tipo: 'otro', texto: 'Se rompió' })
  })
})

describe('CY6 · el portal cuenta «algo abajo» como el resto', () => {
  it('una invitada nueva (sin diagnóstico ni prácticas) no tiene nada abajo: espera y botón deshabilitado', () => {
    expect(hayAlgoAbajoDe('practica', { hizoDiagnostico: false, practicas: 0 })).toBe(false)
    const r = errorDeGeneracion({ status: 429, rateLimited: true, retryAfterSeconds: 1800, mensaje: 'x', hayAlgoAbajo: false })
    expect(r.texto).toContain('Probá de nuevo en')
    expect(r.texto).not.toContain('repasá')
    expect(r.sinSalida).toBe(true)
  })
  it('con prácticas o diagnóstico hecho hay algo abajo; el diagnóstico mismo nunca', () => {
    expect(hayAlgoAbajoDe('practica', { hizoDiagnostico: false, practicas: 2 })).toBe(true)
    expect(hayAlgoAbajoDe('practica', { hizoDiagnostico: true, practicas: 0 })).toBe(true)
    expect(hayAlgoAbajoDe('diagnostico', { hizoDiagnostico: true, practicas: 3 })).toBe(false)
  })
  it('el pozo diario de invitados (429 sin espera) muestra lo que manda el servidor', () => {
    const mensaje = 'La práctica con IA para invitados llegó al límite de hoy. No hiciste nada mal: ingresá con tu cuenta de Google para seguir, o volvé a probar mañana.'
    for (const hayAlgoAbajo of [true, false]) {
      const r = errorDeGeneracion({ status: 429, rateLimited: true, guestBudgetExhausted: true, mensaje, hayAlgoAbajo })
      expect(r).toEqual({ tipo: 'otro', texto: mensaje })
    }
  })
  it('un 429 con espera no se confunde con el pozo de invitados', () => {
    const r = errorDeGeneracion({ status: 429, rateLimited: true, retryAfterSeconds: 600, mensaje: 'No hiciste nada mal: x', hayAlgoAbajo: false })
    expect(r.tipo).toBe('tope')
    // Sin la marca del servidor, aunque el texto se parezca, sigue siendo tope: se decide por el campo, no por el texto.
    expect(errorDeGeneracion({ status: 429, rateLimited: true, mensaje: 'No hiciste nada mal: x', hayAlgoAbajo: false }).tipo).toBe('tope')
  })
})
