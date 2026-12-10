/**
 * LS114c · «Dejar correr» las promesas que ya están en vuelo (un `fetch` simulado que responde, un `await` dentro de un
 * efecto) antes de afirmar que algo NO pasó. Reemplaza al `await new Promise((r) => setTimeout(r, 20))` suelto: no
 * depende del reloj sino de vueltas del bucle de eventos, así que no se acorta ni se alarga con la carga de la máquina.
 *
 * Solo sirve para vaciar lo que ya está en marcha. Si hay algo que se pueda ver en pantalla o en una simulación (un
 * texto, una llamada), se espera eso con `waitFor` / `findBy*`; esta ayuda es para afirmar una ausencia.
 * No sirve con `vi.useFakeTimers()` activo (los temporizadores falsos también tapan `setImmediate`).
 */
export async function vaciarPromesas(vueltas = 10): Promise<void> {
  for (let i = 0; i < vueltas; i++) {
    await new Promise<void>((resolver) => setImmediate(resolver))
  }
}
