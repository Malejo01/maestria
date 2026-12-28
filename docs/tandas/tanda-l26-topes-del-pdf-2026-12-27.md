# Tanda L26 · Los topes al leer un PDF en los dos caminos de A (L16-c, 27/12)

Sale de la nota 12 de B en `para-equipo-a.md` (EQC14.5) y de C384 (tanda L16). El código de B ya está en `main` (#592) y en `loop10/pre`:
- `conTopes` en `extraerTextoDePrograma`;
- `mensajeDePdfGrande` en `lib/lectura-programa.ts`;
- `pdfDePrueba` en `tests/pdf-sintetico.ts`.

**Rama:** `loop10/pre`. **Sin migraciones y sin IA**: los tests usan PDF sintéticos y mocks.

## Decisiones del consejo
- **C438 (alcance):** L16-c tal como la dejó C384, en los dos caminos de A:
  - los programas compartidos (`lib/programas-compartidos-lectura-server.ts`);
  - el examen viejo (`lib/extraer-preguntas-server.ts` y `app/api/teacher/banco/examen-viejo/leer/route.ts`).
- **C439 (el orden en el `catch`):** la opción y el `mensajeDePdfGrande` van juntos, porque sin el mensaje el `catch` de hoy manda el PDF entero al modelo.
  - **Antes de abrir el uso de IA:** con un PDF grande se responde 422 con el texto, sin gastar cupo.
  - **Con el uso ya abierto:** se cierra como fallido.
  - **Por qué:** un PDF de 600 páginas no tiene que costar más que leerlo como texto.

## Ítems

### L26-a · Programas compartidos
- **Archivos:** `lib/programas-compartidos-lectura-server.ts`, su test y la ruta que lo llama, si responde el estado HTTP.
- **Aceptación:**
  - Con `pdfDePrueba({ paginas: 601 })`, la lectura responde 422 con el texto de `mensajeDePdfGrande`.
  - No se llama al modelo.
  - No queda ninguna fila de `ai_usage_log` abierta: o no se abre, o se cierra como `error`.
  - Un PDF chico se lee como hoy.
- **Verificación:** `npx vitest run lib/programas-compartidos-lectura-server app/api/teacher/programas-compartidos lib/lectura-programa tests/supuestos-institucion.test.ts`. Ajustá las rutas a lo que haya.

### L26-b · Examen viejo
- **Archivos:** `lib/extraer-preguntas-server.ts`, `app/api/teacher/banco/examen-viejo/leer/route.ts` y sus tests.
- **Aceptación:** la misma de L26-a en `/api/teacher/banco/examen-viejo/leer`, antes del cupo si se puede.
- **Verificación:** `npx vitest run lib/extraer-preguntas-server "app/api/teacher/banco/examen-viejo" lib/lectura-programa`

## Para Mauro
- Nada nuevo. El texto del 422 es el de B (`LECTURA_DE_PROGRAMA`), que ya está aprobado o en su Borrador.
