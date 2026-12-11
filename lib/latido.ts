/**
 * LS240b · Un latido: llama a `latir` cada tanto hasta que se lo frena. Para el ndjson de la lectura de un programa: mientras el
 * servidor espera al modelo (hasta un minuto, sin etapas nuevas que contar) el cliente sigue viendo que la conexión está viva y no
 * se rinde a los 45 s. Lo que falla adentro de `latir` (un stream que ya se cerró) no tira el proceso. `parar` es idempotente.
 */
export function iniciarLatido(latir: () => void, cadaMs: number): () => void {
  let parado = false
  const id = setInterval(() => {
    if (parado) return
    try {
      latir()
    } catch {
      // El flujo ya no recibe: se deja de latir.
      parado = true
      clearInterval(id)
    }
  }, cadaMs)
  return () => {
    if (parado) return
    parado = true
    clearInterval(id)
  }
}
