/**
 * LS358 · Un formulario que muestra errores de un campo se lo dice al lector de pantalla.
 *
 * Regla de fuente: un archivo con `<form`/`onSubmit`, un campo nativo (`<input>`, `<textarea>`, `<select>`) y un mensaje de error
 * (`role="alert"`, o el color de error `text-flojo`) tiene que marcar el campo con `aria-invalid` y asociarlo al mensaje con
 * `aria-describedby`, o usar el `Campo` del sistema (que lo hace solo). Los que no entran por una razón van en la lista de excepciones.
 * La mitad del contrato (el foco al primer campo con error) la prueban los tests de cada formulario: `components/errores-de-campo.test.tsx`.
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { leerFuente } from './lib/fuente'

const RAIZ = join(__dirname, '..')

export function cumpleErroresDeCampo(fuente: string): boolean {
  const esFormulario = /<form\b|<motion\.form\b|onSubmit=/.test(fuente)
  const tieneCampo = /<(input|textarea|select)\b/.test(fuente)
  const tieneError = /role="alert"|text-flojo/.test(fuente)
  if (!esFormulario || !tieneCampo || !tieneError) return true
  if (/<Campo\b/.test(fuente)) return true
  // propsDeError (lib/campo-con-error) pone aria-invalid y aria-describedby juntos.
  if (/propsDeError\(/.test(fuente)) return true
  return /aria-invalid/.test(fuente) && /aria-describedby/.test(fuente)
}

const EXCEPCIONES: Record<string, string> = {
  'components/admin/acreditar-plan.tsx': 'Herramienta interna del admin: el resultado del envío (ok o error del servidor) es de todo el formulario, no de un campo.',
  'components/admin/codigos.tsx': 'Herramienta interna del admin: el error del servidor es de todo el formulario, no de un campo.',
  'components/docente/compartir-informe.tsx': 'El error de armar o revocar un informe es de la acción (servidor), no del cuadro de «próximos pasos», que es opcional.',
  'components/admin/subir-programas.tsx': 'Los errores son una lista de archivos que no se pudieron subir (un aviso por archivo), no de un campo.',
  'components/docente/separar-tema.tsx': 'LS452 lo volvió formulario para que Enter guarde: el error es del guardado o de pedir la propuesta (servidor), no de un tema en particular.',
  'components/docente/importar-de-moodle.tsx': 'LS452 volvió formulario el título para que Enter guarde: los errores son de leer el archivo o de guardar (servidor), y el título es opcional.',
  'app/admin/embudo/page.tsx': 'Formulario de filtros por GET: el rojo es una etiqueta de estado del embudo, no un error de campo.',
}

function archivos(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre.startsWith('.')) continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) archivos(ruta, salida)
    else if (/\.tsx$/.test(nombre) && !/\.test\.tsx$/.test(nombre)) salida.push(ruta.replace(/\\/g, '/'))
  }
  return salida
}

describe('formularios con errores de campo', () => {
  const fuentes = ['app', 'components'].flatMap((d) => archivos(join(RAIZ, d))).map((abs) => [abs.slice(RAIZ.replace(/\\/g, '/').length + 1), leerFuente(abs)] as const)

  it('todo formulario con campo y error marca el campo (aria-invalid) y lo asocia al mensaje (aria-describedby), salvo excepciones', () => {
    const faltan = fuentes.filter(([ruta, f]) => !cumpleErroresDeCampo(f) && !(ruta in EXCEPCIONES)).map(([ruta]) => ruta)
    expect(faltan).toEqual([])
  })

  it('las excepciones siguen siendo necesarias y traen su razón', () => {
    const por = new Map(fuentes)
    for (const [ruta, razon] of Object.entries(EXCEPCIONES)) {
      expect(por.has(ruta), ruta).toBe(true)
      expect(cumpleErroresDeCampo(por.get(ruta)!), `${ruta} ya cumple: sacala de la lista`).toBe(false)
      expect(razon.length, ruta).toBeGreaterThan(40)
    }
  })

  it('autotest: detecta un formulario sin marcas y acepta los que las tienen o usan Campo', () => {
    const sin = '<form onSubmit={x}><input /><p role="alert">{e}</p></form>'
    expect(cumpleErroresDeCampo(sin)).toBe(false)
    expect(cumpleErroresDeCampo('<form onSubmit={x}><input aria-invalid={!!e} aria-describedby="e" /><p id="e" role="alert">{e}</p></form>')).toBe(true)
    expect(cumpleErroresDeCampo('<form onSubmit={x}><Campo error={e} /><input /></form>')).toBe(true)
    expect(cumpleErroresDeCampo('<form onSubmit={x}><input /></form>')).toBe(true)
    expect(cumpleErroresDeCampo('<div><input /><p role="alert">e</p></div>')).toBe(true)
    expect(cumpleErroresDeCampo('<form onSubmit={x}><input aria-invalid /><p role="alert">e</p></form>')).toBe(false)
  })
})
