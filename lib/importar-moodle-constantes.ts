/** La categoría con la que queda una pregunta importada sin categoría. Aparte para no traer todo el importador. */
export const CATEGORIA_POR_DEFECTO = 'Importadas'

/** EQD7.2 · El tema que pone el importador cuando el archivo no trae categoría. Escrito a mano tiene otro id y es un tema más. */
export const esTemaDeRelleno = (tema: unknown): boolean =>
  typeof tema === 'object' && tema !== null && (tema as { id?: unknown }).id === 'importada' && String((tema as { name?: unknown }).name ?? '').trim() === CATEGORIA_POR_DEFECTO
