/** EQC10.7 · Lo que se usa de adentro de mammoth (versión fija en package-lock): qué partes de un .docx va a leer. */
declare module 'mammoth/lib/zipfile' {
  export function openArrayBuffer(datos: Uint8Array): Promise<unknown>
}
declare module 'mammoth/lib/docx/docx-reader' {
  export function _findPartPaths(zip: unknown): Promise<Record<string, string>>
}
