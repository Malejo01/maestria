// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { empezarAEsperar } from './espera-del-cuestionario'
import { useAppStore } from './store'

/** EQC1.6 · Si se salió mientras se armaba el cuestionario, la respuesta que llega tarde no lo reabre. */
const ver = (activeView: 'dashboard' | 'loading') => useAppStore.getState().setActiveView(activeView)

describe('empezarAEsperar', () => {
  it('pone la pantalla de carga y, si nadie se fue, la respuesta sigue valiendo', () => {
    const sigue = empezarAEsperar()
    expect(useAppStore.getState().activeView).toBe('loading')
    expect(sigue()).toBe(true)
  })

  it('después de salir ya no vale, aunque se haya vuelto a cargar otro', () => {
    const sigue = empezarAEsperar()
    ver('dashboard')
    const otro = empezarAEsperar()
    expect(sigue()).toBe(false)
    expect(otro()).toBe(true)
  })
})
