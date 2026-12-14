/**
 * LS348 · Imágenes e íconos con su texto alternativo.
 *
 * Recorre `app/` y `components/` con `tests/lib/alt-e-iconos.ts`:
 *  - toda `<img>` / `<Image>` lleva `alt` (vacío si es decorativa), sin «imagen de…» y sin repetir el texto que la acompaña;
 *  - todo `<svg>` es decorativo (`aria-hidden`) o tiene nombre (`role="img"` + `aria-label`, o `<title>`);
 *  - un ícono de lucide que parece informar algo y está solo (sin texto en su contenedor ni nombre) se marca para revisarlo.
 * Además lee en `lib/textos.ts` los textos que se usan como `alt` (propiedades `alt` y `captura`) y les aplica la misma regla de prefijo.
 * Lo que la lectura de la fuente no puede decidir va a la lista de excepciones, con su razón.
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'
import { analizar, esAltRedundante, type Motivo } from './lib/alt-e-iconos'

const RAIZ = join(__dirname, '..')

type Excepcion = { ruta: string; tag: string; motivo: Motivo; cuantas: number; razon: string }

const EXCEPCIONES: Excepcion[] = [
  { ruta: 'components/sistema/distintivo-plan.tsx', tag: 'svg', motivo: 'svg-sin-nombre', cuantas: 2, razon: 'El birrete y el reloj son funciones aparte, pero DistintivoPlan sólo las dibuja dentro de un <span aria-hidden="true"> (decorativos: el plan lo dice el texto de la cuenta).' },
  { ruta: 'components/sistema/logo.tsx', tag: 'svg', motivo: 'svg-con-spread', cuantas: 1, razon: 'El isotipo elige entre `aria-hidden` (decorativo) y `role="img"` con `aria-label` de la marca, con un spread según la prop `decorativo`.' },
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

describe('texto alternativo de imágenes e íconos en app/ y components/', () => {
  const todos = ['app', 'components'].flatMap((d) => archivos(join(RAIZ, d))).flatMap((abs) => analizar(leerFuente(abs), abs.slice(RAIZ.replace(/\\/g, '/').length + 1)))

  it('hay imágenes que mirar (la guardia no está ciega)', () => {
    const fuentes = ['app', 'components'].flatMap((d) => archivos(join(RAIZ, d))).map((f) => leerFuente(f))
    expect(fuentes.filter((t) => /<Image\b|<img\b/.test(t)).length).toBeGreaterThan(2)
  })

  it('todo cumple, salvo las excepciones', () => {
    const permitidos = new Map(EXCEPCIONES.map((e) => [clave(e), e.cuantas]))
    const vistos = new Map<string, number>()
    for (const h of todos) vistos.set(clave(h), (vistos.get(clave(h)) ?? 0) + 1)
    const sobran = todos.filter((h) => (vistos.get(clave(h)) ?? 0) > (permitidos.get(clave(h)) ?? 0))
    expect(sobran.map((h) => `${h.ruta}:${h.linea} <${h.tag}> ${h.motivo}: ${h.texto}`)).toEqual([])
  })

  it('las excepciones no tienen entradas viejas y traen su razón', () => {
    const vistos = new Map<string, number>()
    for (const h of todos) vistos.set(clave(h), (vistos.get(clave(h)) ?? 0) + 1)
    for (const e of EXCEPCIONES) {
      expect(vistos.get(clave(e)) ?? 0, clave(e)).toBe(e.cuantas)
      expect(e.razon.length, clave(e)).toBeGreaterThan(40)
    }
  })

  it('los textos de lib/textos.ts que se usan como alt no empiezan con «imagen de» ni están vacíos', () => {
    const sf = ts.createSourceFile('lib/textos.ts', leerFuente(join(RAIZ, 'lib/textos.ts')), ts.ScriptTarget.Latest, true)
    const alts: string[] = []
    const visitar = (n: ts.Node): void => {
      if (ts.isPropertyAssignment(n) && (ts.isIdentifier(n.name) || ts.isStringLiteral(n.name)) && ['alt', 'captura'].includes(n.name.text) && ts.isStringLiteralLike(n.initializer)) alts.push(n.initializer.text)
      ts.forEachChild(n, visitar)
    }
    visitar(sf)
    expect(alts.length).toBeGreaterThan(3)
    for (const alt of alts) {
      expect(alt.trim(), alt).not.toBe('')
      expect(esAltRedundante(alt), alt).toBe(false)
    }
  })
})

describe('el analizador de alt (autotest)', () => {
  const motivos = (f: string) => analizar(f, 'x.tsx').map((h) => h.motivo)

  it('una imagen sin alt se marca; con alt vacío o con texto, no', () => {
    expect(motivos('const a = <img src="x" />')).toEqual(['img-sin-alt'])
    expect(motivos('const a = <Image src="x" width={1} height={1} />')).toEqual(['img-sin-alt'])
    expect(motivos('const a = <img src="x" alt="" />')).toEqual([])
    expect(motivos('const a = <Image src="x" alt="El plan hasta el examen" />')).toEqual([])
    expect(motivos('const a = <Image src="x" alt={T.alt} />')).toEqual([])
  })

  it('«imagen de…», «foto de…» e «ícono de…» se marcan; «Imagen» sin «de» y palabras parecidas, no', () => {
    expect(motivos('const a = <img alt="Imagen de un gráfico" />')).toEqual(['alt-con-prefijo'])
    expect(motivos('const a = <img alt="Foto del aula" />')).toEqual(['alt-con-prefijo'])
    expect(motivos('const a = <img alt="icono de ajustes" />')).toEqual(['alt-con-prefijo'])
    expect(motivos('const a = <img alt="Imágenes del curso" />')).toEqual([])
    expect(motivos('const a = <img alt="Fotosíntesis, paso a paso" />')).toEqual([])
  })

  it('un alt que repite el texto de al lado se marca', () => {
    expect(motivos('const a = <figure><img src="x" alt="Mapa del aula" />Mapa del aula</figure>')).toEqual(['alt-repite-texto'])
    expect(motivos('const a = <figure><Image src="x" alt={t.titulo} /><p>{t.titulo}</p></figure>')).toEqual(['alt-repite-texto'])
    expect(motivos('const a = <figure><img src="x" alt="Mapa del aula" /><figcaption>Planta baja</figcaption></figure>')).toEqual([])
  })

  it('un svg sin nombre se marca; oculto, con role img y nombre, con <title> o dentro de algo oculto, no', () => {
    expect(motivos('const a = <svg viewBox="0 0 1 1" />')).toEqual(['svg-sin-nombre'])
    expect(motivos('const a = <svg aria-hidden="true" />')).toEqual([])
    expect(motivos('const a = <svg role="img" aria-label="Logo" />')).toEqual([])
    expect(motivos('const a = <svg><title>Logo</title></svg>')).toEqual([])
    expect(motivos('const a = <span aria-hidden="true"><svg /></span>')).toEqual([])
    expect(motivos('const a = <svg {...props} />')).toEqual(['svg-con-spread'])
  })

  it('un ícono de lucide solo se marca; con texto al lado, con nombre, oculto o dentro de algo oculto, no', () => {
    const i = "import { Check } from 'lucide-react'\n"
    expect(motivos(i + 'const a = <span><Check /></span>')).toEqual(['icono-suelto'])
    expect(motivos(i + 'const a = <button><Check />Listo</button>')).toEqual([])
    expect(motivos(i + 'const a = <span><Check aria-label="Correcta" /></span>')).toEqual([])
    expect(motivos(i + 'const a = <span><Check aria-hidden="true" /></span>')).toEqual([])
    expect(motivos(i + 'const a = <span aria-label="Correcta"><Check /></span>')).toEqual([])
    expect(motivos(i + 'const a = <div><span>{ok ? <Check /> : <Check />}</span><p>Listo</p></div>')).toEqual([])
    expect(motivos('const a = <span><Check /></span>')).toEqual([])
  })
  it('LS415 · un botón o enlace solo-ícono lleva aria-label (title no alcanza); con un sr-only o con texto ya tiene nombre', () => {
    const imp = "import { X, Check } from 'lucide-react'\n"
    expect(motivos(imp + 'const a = <button title="Cerrar"><X /></button>')).toEqual(['control-solo-icono-sin-nombre'])
    expect(motivos(imp + 'const a = <a href="/x"><X /></a>')).toContain('control-solo-icono-sin-nombre')
    expect(motivos(imp + 'const a = <Boton><svg /></Boton>')).toContain('control-solo-icono-sin-nombre')
    expect(motivos(imp + 'const a = <button aria-label="Cerrar"><X /></button>')).toEqual([])
    expect(motivos(imp + 'const a = <button aria-labelledby="t"><X /></button>')).toEqual([])
    expect(motivos(imp + 'const a = <button><X /><span className="sr-only">Cerrar</span></button>')).toEqual([])
    expect(motivos(imp + 'const a = <button><X /> Cerrar</button>')).toEqual([])
    expect(motivos(imp + 'const a = <button {...props}><X /></button>')).not.toContain('control-solo-icono-sin-nombre')
  })

  it('LS415 · un ícono con aria-label o title junto a texto visible repite el nombre: va aria-hidden', () => {
    const imp = "import { X, Check } from 'lucide-react'\n"
    expect(motivos(imp + 'const a = <button><Check aria-label="Listo" /> Guardar</button>')).toEqual(['icono-con-nombre-junto-a-texto'])
    expect(motivos(imp + 'const a = <button><Check title="Listo" /> Guardar</button>')).toEqual(['icono-con-nombre-junto-a-texto'])
    expect(motivos(imp + 'const a = <button><Check aria-hidden="true" /> Guardar</button>')).toEqual([])
    expect(motivos(imp + 'const a = <button><Check /> Guardar</button>')).toEqual([])
  })
})
