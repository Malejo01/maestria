import { useAppStore } from './store'

/**
 * EQC1.6 · Pone la pantalla de carga mientras se pide un cuestionario y devuelve la pregunta «¿sigue valiendo?»: si en el medio se
 * salió (aunque después se haya pedido otro), la respuesta tardía no reabre la pantalla. Se pregunta antes de usarla; preguntar
 * deja de escuchar. `alSalir` avisa en el momento, para soltar lo que no puede esperar a la respuesta.
 */
export function empezarAEsperar(alSalir?: () => void): () => boolean {
  useAppStore.getState().setActiveView('loading')
  let vigente = true
  const soltar = useAppStore.subscribe((estado) => {
    if (estado.activeView === 'loading' || !vigente) return
    vigente = false
    alSalir?.()
  })
  return () => {
    soltar()
    return vigente
  }
}
