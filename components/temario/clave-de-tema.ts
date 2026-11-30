/** La clave con la que se comparan nombres de temas y materias: sin espacios de los bordes y en minúscula. */
export function normalizeTopicKey(name: string): string {
  return name.trim().toLowerCase()
}
