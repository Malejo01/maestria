# Lectura de programas (BK1)

Fuente: programas reales (carpeta local, fuera del repositorio). Lectura: `claude-haiku-5-5`. Solo números y tipos de error: ningún nombre de archivo ni texto de los documentos reales.

| Medida | Resultado | Meta |
|---|---|---|
| Programas medidos | 16 (13 con lectura comparable) | — |
| Unidades encontradas | 100,0 % | ≥ 95 % |
| Temas encontrados | 97,5 % | ≥ 90 % |
| Precisión (lo leído que es de verdad un tema) | 91,0 % | ≥ 80 % |
| Nombre de la materia | 13 de 13 | — |
| Tiempo por programa | p50 3,9 s · p90 6,2 s | — |
| Gasto | USD 0.0172 | ≤ USD 1 |

## Por programa

| Programa | Formato | Unidades | Temas | Precisión | Materia | Tiempo | Error |
|---|---|---|---|---|---|---|---|
| programa 01 | pdf | 100,0 % (5/5, leídas 5) | 96,3 % (52/54, leídos 39) | 94,9 % (2 de más) | sí | 7,8 s | ok |
| programa 02 | docx | 100,0 % (5/5, leídas 5) | 96,3 % (52/54, leídos 49) | 91,8 % (4 de más) | sí | 6,0 s | ok |
| programa 03 | docx | 100,0 % (7/7, leídas 7) | 100,0 % (34/34, leídos 36) | 91,7 % (3 de más) | sí | 4,8 s | ok |
| programa 04 | pdf | 100,0 % (7/7, leídas 7) | 100,0 % (34/34, leídos 36) | 91,7 % (3 de más) | sí | 4,7 s | ok |
| programa 05 | pdf | 100,0 % (5/5, leídas 5) | 98,1 % (53/54, leídos 32) | 96,9 % (1 de más) | sí | 6,0 s | ok |
| programa 06 | pdf | 100,0 % (4/4, leídas 4) | 100,0 % (31/31, leídos 21) | 95,2 % (1 de más) | sí | 3,9 s | ok |
| programa 07 | pdf | 100,0 % (4/4, leídas 4) | 100,0 % (36/36, leídos 12) | 100,0 % (0 de más) | sí | 3,7 s | ok |
| programa 08 | pdf | 100,0 % (4/4, leídas 4) | 100,0 % (36/36, leídos 12) | 100,0 % (0 de más) | sí | 3,6 s | ok |
| programa 09 | pdf | 100,0 % (3/3, leídas 3) | 100,0 % (37/37, leídos 20) | 95,0 % (1 de más) | sí | 3,7 s | ok |
| programa 10 | docx | 100,0 % (4/4, leídas 4) | 66,7 % (8/12, leídos 8) | 100,0 % (0 de más) | sí | 1,8 s | temas_agrupados |
| programa 11 | docx | 100,0 % (4/4, leídas 4) | 100,0 % (18/18, leídos 10) | 100,0 % (0 de más) | sí | 2,3 s | ok |
| programa 12 | docx | 100,0 % (1/1, leídas 1) | 100,0 % (3/3, leídos 3) | 100,0 % (0 de más) | — | 1,6 s | no_es_programa |
| programa 13 | pdf | 100,0 % (3/3, leídas 3) | 91,7 % (33/36, leídos 51) | 74,5 % (13 de más) | sí | 6,2 s | texto_de_mas |
| programa 14 | docx | 100,0 % (5/5, leídas 5) | 100,0 % (39/39, leídos 52) | 88,5 % (6 de más) | sí | 4,4 s | ok |
| programa 15 | pdf-escaneado | — | — | — | — | 4,9 s | escaneado |
| programa 16 | foto | — | — | — | — | 2,4 s | escaneado |

## Tipos de error

| Tipo | Programas |
|---|---|
| ok | 11 |
| escaneado | 2 |
| no_es_programa | 1 |
| temas_agrupados | 1 |
| texto_de_mas | 1 |

## Sin texto: qué leería el modelo con el archivo entero

Antes de BK1 la app rechazaba estos archivos (422). Esto mide lo que se leería si el archivo entero fuera al modelo.

| Programa | Formato | Unidades | Temas | Materia | Tiempo |
|---|---|---|---|---|---|
| programa 15 | pdf-escaneado | 100,0 % (4/4) | 97,2 % (35/36) | sí | 4,9 s |
| programa 16 | foto | 100,0 % (4/4) | 100,0 % (6/6) | sí | 2,4 s |

## Qué se cambió por estos números

- **Escaneo y foto (programas 15 y 16).** La app los rechazaba (la foto con 400, el escaneo con 422). Leídos por el modelo con el archivo entero dan 100 % de unidades y 97,2 % y 100 % de temas, en 2 a 5 s. Ahora la lectura del programa del alumno (`/api/curriculum/parse-program`) manda al modelo, con el mismo guard y el mismo tope que la lectura normal (cuenta como una lectura), una foto (JPG, PNG, WEBP) o un PDF sin capa de texto. Mismo tamaño máximo de siempre (5 MB). Un PDF que ni se puede abrir sigue siendo 422 sin gastar IA. Si el modelo no lee nada útil: «No pudimos leer este archivo. Probá con un PDF con texto o pegá los temas.»
- **Marcas de página.** Antes, el escaneo de 6 páginas «tenía texto» (92 caracteres de marcas «-- N of M --») y pasaba el umbral de la ruta: ahora esas marcas no cuentan como texto.
- **Prompt: se probó y se descartó (corrida 2).** Para el programa 10 y el 13 se probó agregar al pedido de lectura las reglas de temas del programa del docente, «cada línea o celda de una tabla es un tema propio» y «la bibliografía, la evaluación y la fundamentación no son temas». Resultado en [la corrida 2](lectura-programas-2026-12-10-corrida2.md): el 10 mejora (temas 91,7 %), pero el conjunto empeora y el 13 lee 17 unidades donde hay 3. **Queda el pedido de la corrida 1.**

| Medida | Corrida 1 (queda) | Corrida 2 (descartada) | Meta |
|---|---|---|---|
| Unidades encontradas | 100,0 % | 96,7 % | ≥ 95 % |
| Temas encontrados | 97,5 % | 96,8 % | ≥ 90 % |
| Precisión | 91,0 % | 87,4 % | ≥ 80 % |
| Tiempo p90 | 6,2 s | 8,3 s | — |
| Gasto | USD 0,017 | USD 0,018 | ≤ USD 1 |

- **Programa 12.** Es un acta, no un programa de una materia: lo leído (3 temas) es razonable. Sin cambio.

## Pendiente

- **Programa 10** (contenido en una tabla, un tema por línea): el modelo junta dos o tres temas por unidad (66,7 % de temas, error «temas agrupados»). Un ajuste de prompt lo arregla pero empeora el conjunto; hace falta otra vía (por ejemplo, tratar aparte los documentos con tablas de contenidos).
- **Programa 13** (contenidos por trimestre, sin unidades numeradas): 74,5 % de precisión por texto de más. Misma conclusión.
- El programa 12 es un acta y no cuenta.
