/**
 * LS447 · Lo que se toca con el mouse se tiene que poder usar con el teclado: nada de `onClick` en un `div`/`li`/`tr`… sin teclado,
 * ni `tabIndex` positivo, ni `<a>` sin `href`, ni un control dentro de otro. Lo preferido es un `<button type="button">`; una tarjeta
 * entera clickeable lleva el enlace o botón real adentro con el área extendida (`after:absolute after:inset-0`), no un `onClick`
 * en el contenedor. Fuente: `tests/lib/clics-con-teclado.ts`.
 */
import { describe, expect, it } from 'vitest'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { analizarClics, type MotivoClic } from './lib/clics-con-teclado'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')

/** Excepciones: archivo → motivos permitidos y por qué. Cada una tiene que seguir haciendo falta. */
const EXCEPCIONES: Record<string, { motivo: MotivoClic; porque: string }> = {
  'components/caparazon/buscador-de-la-barra.tsx': {
    motivo: 'click-en-no-interactivo',
    porque: 'opción (`role="option"`) de un combobox WAI-ARIA: el foco se queda en el campo y las flechas, Enter y Escape las maneja el campo (`aria-activedescendant`); el clic del mouse es el mismo `alElegir`',
  },
  'components/docente/buscador-de-alumnos.tsx': {
    motivo: 'click-en-no-interactivo',
    porque: 'opción (`role="option"`) de un combobox WAI-ARIA: el foco se queda en el campo, Enter abre la ficha del alumno marcado; el clic del mouse es el mismo `abrir`',
  },
}

function fuentes(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre.startsWith('.')) continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) fuentes(ruta, salida)
    else if (nombre.endsWith('.tsx') && !/\.test\./.test(nombre)) salida.push(ruta)
  }
  return salida
}

const m = (t: string) => analizarClics(t).map((h) => h.motivo)

describe('LS447 · analizador (autotest)', () => {
  it('onClick en un div sin teclado se marca; con role + tabIndex + onKeyDown pasa', () => {
    expect(m('const a = <div onClick={f}>x</div>')).toEqual(['click-en-no-interactivo'])
    expect(m('const a = <div role="button" tabIndex={0} onKeyDown={g} onClick={f}>x</div>')).toEqual([])
    expect(m('const a = <div role="button" tabIndex={0} onClick={f}>x</div>')).toEqual(['click-en-no-interactivo'])
  })
  it('también en li, tr, Card y motion.div; un botón no', () => {
    expect(m('const a = <li onClick={f} />')).toEqual(['click-en-no-interactivo'])
    expect(m('const a = <Card onClick={f} />')).toEqual(['click-en-no-interactivo'])
    expect(m('const a = <motion.div onClick={f} />')).toEqual(['click-en-no-interactivo'])
    expect(m('const a = <button type="button" onClick={f} />')).toEqual([])
  })
  it('un contenedor que solo corta la burbuja o es presentación no cuenta', () => {
    expect(m('const a = <div onClick={(e) => e.stopPropagation()} />')).toEqual([])
    expect(m('const a = <div role="presentation" onClick={f} />')).toEqual([])
  })
  it('tabIndex positivo', () => {
    expect(m('const a = <div tabIndex={3} />')).toEqual(['tabindex-positivo'])
    expect(m('const a = <div tabIndex={0} /><p tabIndex={-1} />')).toEqual([])
  })
  it('<a> sin href', () => {
    expect(m('const a = <a onClick={f}>x</a>')).toEqual(['enlace-sin-href'])
    expect(m('const a = <a {...resto} target="_blank">x</a>')).toEqual([])
    expect(m('const a = <a href="/x">x</a>')).toEqual([])
  })
  it('control dentro de control; asChild no es un control propio', () => {
    expect(m('const a = <a href="/x"><button type="button">y</button></a>')).toEqual(['control-dentro-de-control'])
    expect(m('const a = <button><Link href="/x">y</Link></button>')).toEqual(['control-dentro-de-control'])
    expect(m('const a = <Boton asChild><Link href="/x">y</Link></Boton>')).toEqual([])
    expect(m('const a = <Boton><Link href="/x">y</Link></Boton>')).toEqual(['control-dentro-de-control'])
  })
})

describe('LS447 · lo que se toca se puede usar con el teclado', () => {
  const hallazgos = [...fuentes(join(RAIZ, 'app')), ...fuentes(join(RAIZ, 'components'))].flatMap((f) => {
    const rel = f.slice(RAIZ.length + 1).replace(/\\/g, '/')
    return analizarClics(leerFuente(f), rel).map((h) => ({ rel, ...h }))
  })

  it('no hay hallazgos fuera de la lista de excepciones', () => {
    const sueltos = hallazgos.filter((h) => EXCEPCIONES[h.rel]?.motivo !== h.motivo).map((h) => `${h.rel}:${h.linea} ${h.motivo} <${h.etiqueta}>`)
    expect(sueltos).toEqual([])
  })

  it('cada excepción sigue haciendo falta', () => {
    for (const [rel, { motivo }] of Object.entries(EXCEPCIONES)) {
      expect(hallazgos.some((h) => h.rel === rel && h.motivo === motivo), `${rel} ya no necesita la excepción`).toBe(true)
    }
  })

  it('las dos opciones de combobox son `role="option"` y el campo maneja Enter', () => {
    for (const rel of Object.keys(EXCEPCIONES)) {
      const src = leerFuente(join(RAIZ, rel))
      expect(src, rel).toContain('role="option"')
      expect(src, rel).toMatch(/e\.key === 'Enter'|event\.key === 'Enter'/)
    }
  })
})
