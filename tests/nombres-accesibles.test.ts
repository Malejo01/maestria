/**
 * LS337 · Todo control tiene nombre accesible.
 *
 * Un `<input>`, `<select>`, `<textarea>` o un botón de sólo ícono sin nombre lo lee el lector de pantalla como «campo de edición» o
 * «botón»: quien lo usa no sabe qué es. Recorre `app/` y `components/` con `tests/lib/nombres-accesibles.ts` y exige un nombre en cada
 * control, salvo los de la lista de excepciones (cada una con su razón: casi todas son envoltorios que reciben el nombre de quien los usa,
 * y a quien los usa sí se lo exige esta misma guardia).
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'
import { analizar, type Motivo } from './lib/nombres-accesibles'

const RAIZ = join(__dirname, '..')

type Excepcion = { ruta: string; tag: string; motivo: Motivo; cuantas: number; razon: string }

const EXCEPCIONES: Excepcion[] = [
  { ruta: 'components/admin/campo-de-una-linea.tsx', tag: 'textarea', motivo: 'campo-con-spread', cuantas: 1, razon: 'Envoltorio: el nombre llega por props (`aria-label`, `id`) y a CampoDeUnaLinea esta guardia le exige nombre en cada uso.' },
  { ruta: 'components/curriculum-selector.tsx', tag: 'input', motivo: 'campo-sin-etiqueta', cuantas: 1, razon: 'Input de archivo con `hidden` (display: none): no está en el árbol de accesibilidad. Lo abre un botón con texto que se describe con el párrafo de arriba (LS185).' },
  { ruta: 'components/entrada/elegir-rol.tsx', tag: 'button', motivo: 'boton-sin-texto', cuantas: 1, razon: 'El texto lo dibuja el componente hijo `<Contenido rol />` (título y detalle del rol), no un ícono.' },
  { ruta: 'components/sistema/boton.tsx', tag: 'Button', motivo: 'boton-sin-texto-con-spread', cuantas: 1, razon: 'Envoltorio del sistema: los hijos y el `aria-label` llegan en `...props`; a cada `<Boton>` esta guardia le exige nombre.' },
  { ruta: 'components/sistema/campo.tsx', tag: 'input', motivo: 'campo-con-spread', cuantas: 1, razon: 'Campo del sistema: siempre dibuja su <label htmlFor={id}> (visible o `sr-only`); el id va en `asociados`.' },
  { ruta: 'components/sistema/campo.tsx', tag: 'textarea', motivo: 'campo-con-spread', cuantas: 1, razon: 'Igual que el input de este mismo archivo: el <label htmlFor={id}> se dibuja siempre.' },
  { ruta: 'components/sistema/interruptor.tsx', tag: 'input', motivo: 'campo-con-spread', cuantas: 1, razon: 'Envoltorio: el nombre llega por props; a cada `<Interruptor>` esta guardia le exige nombre.' },
  { ruta: 'components/teacher-quiz-review.tsx', tag: 'Input', motivo: 'campo-sin-etiqueta', cuantas: 1, razon: 'CampoNumerico: todos sus usos están dentro de un <Campo label> (un <label> que lo envuelve).' },
  { ruta: 'components/ui/input.tsx', tag: 'input', motivo: 'campo-con-spread', cuantas: 1, razon: 'Primitivo de shadcn: el nombre lo pone quien lo usa, y a cada `<Input>` esta guardia le exige nombre.' },
  { ruta: 'components/ui/textarea.tsx', tag: 'textarea', motivo: 'campo-con-spread', cuantas: 1, razon: 'Primitivo de shadcn: el nombre lo pone quien lo usa, y a cada `<Textarea>` esta guardia le exige nombre.' },
]

function archivos(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre.startsWith('.')) continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) archivos(ruta, salida)
    else if (/\.tsx$/.test(nombre) && !/\.test\.tsx$/.test(nombre)) salida.push(ruta.replace(/\\/g, '/'))
  }
  return salida
}

const clave = (e: { ruta: string; tag: string; motivo: string }) => `${e.ruta} · <${e.tag}> · ${e.motivo}`

describe('nombres accesibles en app/ y components/', () => {
  const todos = ['app', 'components'].flatMap((d) => archivos(join(RAIZ, d))).flatMap((abs) => {
    const ruta = abs.slice(RAIZ.replace(/\\/g, '/').length + 1)
    return analizar(leerFuente(abs), ruta)
  })

  it('todo control tiene nombre, salvo los de la lista de excepciones', () => {
    const permitidos = new Map(EXCEPCIONES.map((e) => [clave(e), e.cuantas]))
    const vistos = new Map<string, number>()
    for (const h of todos) vistos.set(clave(h), (vistos.get(clave(h)) ?? 0) + 1)
    const sobran = todos.filter((h) => (vistos.get(clave(h)) ?? 0) > (permitidos.get(clave(h)) ?? 0))
    expect(sobran.map((h) => `${h.ruta}:${h.linea} <${h.tag}> ${h.motivo}: ${h.texto}`)).toEqual([])
  })

  it('la lista de excepciones no tiene entradas viejas: cada una sigue coincidiendo exactamente', () => {
    const vistos = new Map<string, number>()
    for (const h of todos) vistos.set(clave(h), (vistos.get(clave(h)) ?? 0) + 1)
    for (const e of EXCEPCIONES) expect(vistos.get(clave(e)) ?? 0, clave(e)).toBe(e.cuantas)
  })

  it('cada excepción trae su razón', () => {
    for (const e of EXCEPCIONES) expect(e.razon.length, clave(e)).toBeGreaterThan(30)
  })
})

describe('el analizador (autotest)', () => {
  const motivos = (fuente: string) => analizar(fuente, 'x.tsx').map((h) => h.motivo)

  it('un input sin nombre se marca; con aria-label, label htmlFor o dentro de un label, no', () => {
    expect(motivos('const a = <input value={v} />')).toEqual(['campo-sin-etiqueta'])
    expect(motivos('const a = <input aria-label="Nombre" />')).toEqual([])
    expect(motivos('const a = <><label htmlFor="n">Nombre</label><input id="n" /></>')).toEqual([])
    expect(motivos('const a = <label>Nombre <input /></label>')).toEqual([])
    expect(motivos('const a = <input aria-labelledby="t" />')).toEqual([])
  })

  it('un label que apunta a otro id no nombra al input', () => {
    expect(motivos('const a = <><label htmlFor="otro">X</label><input id="n" /></>')).toEqual(['campo-sin-etiqueta'])
  })

  it('el placeholder solo no es un nombre', () => {
    expect(motivos('const a = <input placeholder="Buscar" />')).toEqual(['campo-solo-placeholder'])
    expect(motivos('const a = <textarea placeholder="Buscar" aria-label="Buscar" />')).toEqual([])
  })

  it('selects, textareas y los componentes que los envuelven se revisan igual', () => {
    expect(motivos('const a = <select><option>1</option></select>')).toEqual(['campo-sin-etiqueta'])
    expect(motivos('const a = <textarea />')).toEqual(['campo-sin-etiqueta'])
    expect(motivos('const a = <Input value={v} />')).toEqual(['campo-sin-etiqueta'])
    expect(motivos('const a = <Textarea />')).toEqual(['campo-sin-etiqueta'])
    expect(motivos('const a = <Interruptor />')).toEqual(['campo-sin-etiqueta'])
  })

  it('un campo con spread se marca aparte; los ocultos y los botones de formulario no piden nombre', () => {
    expect(motivos('const a = <input {...props} />')).toEqual(['campo-con-spread'])
    expect(motivos('const a = <input type="hidden" name="x" />')).toEqual([])
    expect(motivos('const a = <input type="submit" value="Enviar" />')).toEqual([])
  })

  it('un componente local que dibuja un label alrededor de los hijos etiqueta lo que lleva adentro', () => {
    const f = 'function Campo({ children }) { return <label><span>X</span>{children}</label> }\nconst a = <Campo><input /></Campo>'
    expect(motivos(f)).toEqual([])
    expect(motivos('function Caja({ children }) { return <div>{children}</div> }\nconst a = <Caja><input /></Caja>')).toEqual(['campo-sin-etiqueta'])
  })

  it('un botón de sólo ícono se marca; con texto, aria-label o title, no', () => {
    expect(motivos('const a = <button><X /></button>')).toEqual(['boton-sin-texto'])
    expect(motivos('const a = <Boton><X className="a" /></Boton>')).toEqual(['boton-sin-texto'])
    expect(motivos('const a = <button><X />Cerrar</button>')).toEqual([])
    expect(motivos('const a = <button aria-label="Cerrar"><X /></button>')).toEqual([])
    expect(motivos('const a = <button title="Cerrar"><X /></button>')).toEqual([])
    expect(motivos('const a = <button><X /><span className="sr-only">Cerrar</span></button>')).toEqual([])
    expect(motivos('const a = <button>{T.cerrar}</button>')).toEqual([])
    expect(motivos('const a = <button>{`Ir a ${x}`}</button>')).toEqual([])
  })

  it('un botón cuyo único hijo es una variable con pinta de ícono se marca; con spread es otro motivo; una variable de texto no', () => {
    expect(motivos('const a = <button>{icono}</button>')).toEqual(['boton-sin-texto'])
    expect(motivos('const a = <button>{titulo}</button>')).toEqual([])
    expect(motivos('const a = <Button {...props}></Button>')).toEqual(['boton-sin-texto-con-spread'])
  })
})
