// @vitest-environment jsdom
/**
 * LS479 · La sesión vence a mitad de un formulario: con un 401 `sesion_vencida` lo escrito NO se borra de la pantalla, aparece el
 * aviso de sesión vencida y el texto que se ve dice qué hacer (nunca el código «sesion_vencida»).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Correcciones } from '@/components/docente/correcciones'
import { FeedbackButton } from '@/components/feedback-button'
import { EstadoDelGuardado } from '@/components/estado-del-guardado'
import { ColaDeGuardado, enviarPendiente, type Entorno } from '@/lib/guardado-pendiente'
import { EVENTO_SESION_VENCIDA, instalarAvisoDeSesionVencida, olvidarLaInstalacion } from '@/lib/sesion-vencida'
import { textoDelError } from '@/lib/mensaje-de-error'
import { CLAVE_ALGO_NO_ANDUVO } from '@/lib/algo-no-anduvo'
import { GUARDADO_DEL_RESULTADO, SESION_VENCIDA } from '@/lib/textos'
import type { EnsayoParaCorregir } from '@/lib/correcciones-server'

vi.mock('next/navigation', () => ({ usePathname: () => '/materias' }))

const vencida = () => new Response(JSON.stringify({ error: 'sesion_vencida' }), { status: 401, headers: { 'Content-Type': 'application/json' } })
let avisos = 0
const alAvisar = () => {
  avisos += 1
}

beforeEach(() => {
  avisos = 0
  window.localStorage.clear()
  window.addEventListener(EVENTO_SESION_VENCIDA, alAvisar)
})
afterEach(() => {
  cleanup()
  window.removeEventListener(EVENTO_SESION_VENCIDA, alAvisar)
  olvidarLaInstalacion()
  vi.unstubAllGlobals()
})

/** El `fetch` de la pantalla de verdad: el global envuelto que reconoce el 401 (lo instala el marco de la app). */
function conSesionVencida() {
  vi.stubGlobal('fetch', vi.fn(async () => vencida()))
  instalarAvisoDeSesionVencida()
}

const ensayo = {
  respuestaId: 1,
  alumno: 'Alumna',
  grupo: 'Grupo',
  tarea: 'Tarea',
  consigna: 'Explicá',
  respuesta: 'Texto',
  guia: null,
  rubrica: [{ criterio: 'Claridad' }],
  sugerencia: { criterios: [{ criterio: 'Claridad', nivel: 'logrado', devolucion: 'bien' }], nota: 8, devolucion: 'Muy bien' },
} as unknown as EnsayoParaCorregir

describe('LS479 · correcciones con devolución', () => {
  it('con un 401 al confirmar, la nota y las devoluciones siguen en pantalla, avisa y dice qué hacer', async () => {
    conSesionVencida()
    render(<Correcciones inicial={[ensayo]} />)
    const devolucion = screen.getByDisplayValue('Muy bien') as HTMLTextAreaElement
    fireEvent.change(devolucion, { target: { value: 'Muy bien, con una devolución larga que escribí a mano' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar y mostrar al alumno' }))
    // pedirJson y el fetch envuelto avisan los dos: el aviso es idempotente (una sola franja), alcanza con que llegue.
    await waitFor(() => expect(avisos).toBeGreaterThan(0))
    expect(await screen.findByText(SESION_VENCIDA.sinGuardar)).toBeTruthy()
    expect((screen.getByDisplayValue(/devolución larga que escribí a mano/) as HTMLTextAreaElement).value).toContain('larga')
    expect((screen.getByDisplayValue('8') as HTMLInputElement).value).toBe('8')
    expect(document.body.textContent).not.toContain('sesion_vencida')
  })
})

describe('LS479 · el reporte de error', () => {
  it('con un 401 al enviar, la descripción sigue escrita, avisa y el error no es el código', async () => {
    window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
    conSesionVencida()
    render(<FeedbackButton />)
    fireEvent.click(document.querySelector('button[aria-controls]') as HTMLButtonElement)
    const campo = screen.getByLabelText('Descripción del problema') as HTMLTextAreaElement
    fireEvent.change(campo, { target: { value: 'Se trabó al guardar la tarea de Lengua' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Enviar reporte' }))
    })
    await waitFor(() => expect(avisos).toBe(1))
    expect((screen.getByLabelText('Descripción del problema') as HTMLTextAreaElement).value).toBe('Se trabó al guardar la tarea de Lengua')
    expect(screen.getByText(SESION_VENCIDA.sinGuardar)).toBeTruthy()
    expect(document.body.textContent).not.toContain('sesion_vencida')
  })
})

describe('LS479 · el código nunca es el texto', () => {
  it('textoDelError no devuelve «sesion_vencida»', () => {
    expect(textoDelError(new Error('sesion_vencida'))).toBe(SESION_VENCIDA.sinGuardar)
  })

  it('el fetch envuelto devuelve un texto para personas y deja el código para reconocerlo', async () => {
    conSesionVencida()
    const res = await fetch('/api/teacher/programs', { method: 'POST' })
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: SESION_VENCIDA.sinGuardar, codigo: 'sesion_vencida' })
    expect(avisos).toBe(1)
  })
})

describe('LS479 · el resultado del alumno (el ensayo al mandar) no se pierde con la sesión vencida', () => {
  const pendiente = { clientAttemptId: 'a1', cuerpo: { clientAttemptId: 'a1', respuestas: [{ essay: 'Mi ensayo largo' }] }, creadoEl: '2026-12-12T10:00:00.000Z' }

  it('un 401 no es un error definitivo: se distingue y no se descarta', async () => {
    const fetchImpl = vi.fn(async () => vencida()) as unknown as typeof fetch
    expect(await enviarPendiente(fetchImpl, pendiente)).toEqual({ tipo: 'sesion-vencida' })
  })

  it('el pendiente sigue en el almacén y al volver a entrar se manda de nuevo', async () => {
    const guardado = new Map<string, string>()
    const almacen = {
      getItem: (k: string) => guardado.get(k) ?? null,
      setItem: (k: string, v: string) => void guardado.set(k, v),
      removeItem: (k: string) => void guardado.delete(k),
      get length() {
        return guardado.size
      },
      key: (i: number) => [...guardado.keys()][i] ?? null,
    }
    let respuestas = [vencida(), new Response(JSON.stringify({ quizAttemptId: 7 }), { status: 200 })]
    const fetchImpl = vi.fn(async () => respuestas.shift()!) as unknown as typeof fetch
    const entorno = { almacen, fetch: fetchImpl, setTimeout: vi.fn(), clearTimeout: vi.fn(), ahora: () => new Date('2026-12-12T10:00:00Z') } as unknown as Entorno
    const cola = new ColaDeGuardado('u1', entorno)

    cola.encolar('a1', pendiente.cuerpo)
    await vi.waitFor(() => expect(cola.estado('a1')).toEqual({ tipo: 'sesion-vencida' }))
    expect(guardado.size).toBe(1) // sigue guardado en el dispositivo
    expect(entorno.setTimeout).not.toHaveBeenCalled() // sin sesión, reintentar solo no sirve

    cola.reintentarTodos() // la persona volvió a entrar y cargó una pantalla
    await vi.waitFor(() => expect(cola.estado('a1')).toEqual({ tipo: 'guardado', quizAttemptId: 7 }))
    expect(guardado.size).toBe(0)
    respuestas = []
  })

  it('la pantalla de resultados lo dice, sin mostrar el código', () => {
    render(<EstadoDelGuardado estado={{ tipo: 'sesion-vencida' }} />)
    expect(screen.getByRole('status').textContent).toContain(GUARDADO_DEL_RESULTADO.sesionVencida)
    expect(document.body.textContent).not.toContain('sesion_vencida')
  })
})
