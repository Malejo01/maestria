/**
 * LS114c · «Dejar correr» las promesas que ya están en vuelo (un `fetch` simulado que responde, un `await` dentro de un
 * efecto) antes de afirmar que algo NO pasó. Reemplaza al `await new Promise((r) => setTimeout(r, 20))` suelto: no
 * depende del reloj sino de vueltas del bucle de eventos, así que no se acorta ni se alarga con la carga de la máquina.
 *
 * Solo sirve para vaciar lo que ya está en marcha. Si hay algo que se pueda ver en pantalla o en una simulación (un
 * texto, una llamada), se espera eso con `waitFor` / `findBy*`; esta ayuda es para afirmar una ausencia.
 * No sirve con `vi.useFakeTimers()` activo (los temporizadores falsos también tapan `setImmediate`).
 *
 * LS114d · Las 10 vueltas son un MÍNIMO EMPÍRICO, no una garantía: alcanzan para un `await` o dos y un `fetch` simulado que devuelve
 * una `Response` ya armada, pero no hay un número que valga para toda cadena de promesas. Si la afirmación negativa depende de un
 * `fetch` simulado que responde con `Response.json()` o `.json()` (el cuerpo se lee por un stream, con más vueltas que esas), no confíes en
 * las vueltas: esperá antes algo observable (`await waitFor(() => expect(fetchMock).toHaveBeenCalled…)`) y recién después vaciá. Y si lo que
 * se prueba es el tiempo mismo (una latencia simulada), una espera de tiempo real con su comentario es lo correcto, no esto.
 */
export async function vaciarPromesas(vueltas = 10): Promise<void> {
  for (let i = 0; i < vueltas; i++) {
    await new Promise<void>((resolver) => setImmediate(resolver))
  }
}
