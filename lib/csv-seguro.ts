/**
 * LS381 · Un nombre que escribió otra persona (un alumno que entra como invitado, una lista pegada) puede empezar con `=`,
 * `+`, `-`, `@` o un tabulador: Excel y las planillas lo toman por una fórmula (`=HYPERLINK(...)`, `=cmd|...`) al abrir el
 * CSV que descarga el docente. Se le pone un apóstrofo delante, que la planilla no muestra y que deja el texto como texto.
 */
export function neutralizarFormula(valor: string): string {
  return /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor
}

/** El CSV de las planillas: BOM (para las tildes en Excel es-AR), «;» como separador y todo entre comillas. */
export function armarCsv(filas: string[][]): string {
  return '\uFEFF' + filas.map((fila) => fila.map(celdaCsvEntreComillas).join(';')).join('\r\n')
}

/** Una celda de CSV con todo entre comillas (las comillas dobles, duplicadas) y sin fórmulas. */
export function celdaCsvEntreComillas(valor: string): string {
  return `"${neutralizarFormula(String(valor)).replace(/"/g, '""')}"`
}
