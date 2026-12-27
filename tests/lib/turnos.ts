/**
 * EQC14.4 · Para «dejar pasar un rato» en una prueba (casi siempre, antes de afirmar que algo NO pasa). Un solo
 * `setTimeout(r, 80)` mide tiempo de reloj: con la máquina cargada, al despertar puede no haber corrido nada de lo que se
 * encadenaba (cada paso programa el siguiente). Acá se espera ese tiempo **y** un mínimo de vueltas del bucle de eventos,
 * así lo que se probaba tiene las mismas oportunidades de pasar cargada o libre.
 *
 * Para esperar que algo PASE, mejor `waitFor` / `findBy` sobre la condición.
 */
const VUELTAS_MINIMAS = 10

export async function dejarPasar(ms: number): Promise<void> {
  const desde = Date.now()
  for (let vuelta = 0; vuelta < VUELTAS_MINIMAS || Date.now() - desde < ms; vuelta++) {
    await new Promise((seguir) => setTimeout(seguir, Math.min(ms, 10)))
  }
}
