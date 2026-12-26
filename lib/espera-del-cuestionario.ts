import { useAppStore } from './store'

/**
 * EQC1.6 · Pone la pantalla de carga mientras se pide un cuestionario y devuelve la pregunta «¿sigue valiendo?»: si en el medio se
 * salió (aunque después se haya pedido otro), la respuesta tardía no reabre la pantalla. Se pregunta una sola vez, antes de usarla.
 */
export function empezarAEsperar(): () => boolean {
  useAppStore.getState().setActiveView('loading')
  let vigente = true
  const soltar = useAppStore.subscribe((estado) => {
    if (estado.activeView !== 'loading') vigente = false
  })
  return () => {
    soltar()
    return vigente
  }
}
