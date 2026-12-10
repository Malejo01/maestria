# Lectura de programas (BK1)

Fuente: programas reales (carpeta local, fuera del repositorio). Lectura: `claude-haiku-5-5`. Solo números y tipos de error: ningún nombre de archivo ni texto de los documentos reales.

| Medida | Resultado | Meta |
|---|---|---|
| Programas medidos | 16 (13 con lectura comparable) | — |
| Unidades encontradas | 96,7 % | ≥ 95 % |
| Temas encontrados | 96,8 % | ≥ 90 % |
| Precisión (lo leído que es de verdad un tema) | 87,4 % | ≥ 80 % |
| Nombre de la materia | 13 de 13 | — |
| Tiempo por programa | p50 4,4 s · p90 8,3 s | — |
| Gasto | USD 0.0184 | ≤ USD 1 |

## Por programa

| Programa | Formato | Unidades | Temas | Precisión | Materia | Tiempo | Error |
|---|---|---|---|---|---|---|---|
| programa 01 | pdf | 100,0 % (5/5, leídas 5) | 98,1 % (53/54, leídos 64) | 85,9 % (9 de más) | sí | 13,9 s | ok |
| programa 02 | docx | 100,0 % (5/5, leídas 5) | 92,6 % (50/54, leídos 57) | 86,0 % (8 de más) | sí | 8,3 s | ok |
| programa 03 | docx | 100,0 % (7/7, leídas 7) | 100,0 % (34/34, leídos 35) | 91,4 % (3 de más) | sí | 4,8 s | ok |
| programa 04 | pdf | 100,0 % (7/7, leídas 7) | 97,1 % (33/34, leídos 37) | 83,8 % (6 de más) | sí | 5,3 s | ok |
| programa 05 | pdf | 100,0 % (5/5, leídas 5) | 94,4 % (51/54, leídos 62) | 83,9 % (10 de más) | sí | 6,8 s | ok |
| programa 06 | pdf | 100,0 % (4/4, leídas 4) | 93,5 % (29/31, leídos 35) | 85,7 % (5 de más) | sí | 4,4 s | ok |
| programa 07 | pdf | 100,0 % (4/4, leídas 4) | 100,0 % (36/36, leídos 43) | 97,7 % (1 de más) | sí | 4,4 s | ok |
| programa 08 | pdf | 100,0 % (4/4, leídas 4) | 100,0 % (36/36, leídos 45) | 100,0 % (0 de más) | sí | 4,3 s | ok |
| programa 09 | pdf | 100,0 % (3/3, leídas 3) | 100,0 % (37/37, leídos 39) | 89,7 % (4 de más) | sí | 3,9 s | ok |
| programa 10 | docx | 100,0 % (4/4, leídas 4) | 91,7 % (11/12, leídos 11) | 100,0 % (0 de más) | sí | 2,2 s | ok |
| programa 11 | docx | 100,0 % (4/4, leídas 4) | 100,0 % (18/18, leídos 19) | 100,0 % (0 de más) | sí | 2,6 s | ok |
| programa 12 | docx | 100,0 % (1/1, leídas 1) | 100,0 % (3/3, leídos 8) | 37,5 % (5 de más) | — | 2,0 s | no_es_programa |
| programa 13 | pdf | 33,3 % (1/3, leídas 17) | 91,7 % (33/36, leídos 57) | 68,4 % (18 de más) | sí | 7,7 s | texto_de_mas |
| programa 14 | docx | 100,0 % (5/5, leídas 5) | 100,0 % (39/39, leídos 50) | 88,0 % (6 de más) | sí | 4,4 s | ok |
| programa 15 | pdf-escaneado | — | — | — | — | 5,7 s | escaneado |
| programa 16 | foto | — | — | — | — | 2,4 s | escaneado |

## Tipos de error

| Tipo | Programas |
|---|---|
| ok | 12 |
| escaneado | 2 |
| no_es_programa | 1 |
| texto_de_mas | 1 |

## Sin texto: qué leería el modelo con el archivo entero

La app hoy rechaza estos archivos (422). Esto mide lo que se leería si el archivo entero fuera al modelo.

| Programa | Formato | Unidades | Temas | Materia | Tiempo |
|---|---|---|---|---|---|
| programa 15 | pdf-escaneado | 100,0 % (4/4) | 100,0 % (36/36) | sí | 5,7 s |
| programa 16 | foto | 100,0 % (4/4) | 100,0 % (6/6) | sí | 2,4 s |