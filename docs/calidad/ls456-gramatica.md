# LS456 · Gramática de los textos armados

## Cómo se buscó

`tests/textos-gramatica.test.ts` recorre todo lo exportado de `lib/textos.ts`: los textos fijos y las funciones, llamadas con argumentos de muestra (0, 1, 2, 3, 5, 150, «Ana», «Matemática», «Grupo 3A», verdadero y falso; hasta 400 combinaciones por función). Sobre cada texto resultante (más de mil) aplica estas reglas:

- «a el» en vez de «al» y «de el» en vez de «del»;
- palabra repetida («en el el», «de de»…);
- artículo que no concuerda con un sustantivo conocido («la grupo», «el tarea», «los materias», «las alumnos»…);
- «¿» sin «?», «?» sin «¿» y «¡» sin «!»;
- doble espacio y espacio antes de coma, punto o punto y coma;
- «undefined», «null», «NaN» y «[object» en los textos fijos.

Además se revisó a mano cada `el/la/los/las/del/al ${…}` de `lib/textos.ts`: todos van con números o fechas («el ${fecha}», «los ${n}»), ninguno con el nombre de un grupo, materia o tipo de pregunta, así que no hay desajustes de género por interpolación. En el código de componentes no hay «a el», «de el», «la grupo» ni «el tarea».

## Lo que apareció y se corrigió

Un solo defecto real: `nombreDeNivel(5)` devuelve «el tope» y se pegaba detrás de «pasá a».

| Texto | Antes | Ahora |
|---|---|---|
| `PLAN.limite.detalle` (nivel tope) | «Para sumar a uno más pasá a el tope, de hasta 150 alumnos. …» | «Para sumar a uno más pasá al tope, de hasta 150 alumnos. …» |
| `PLAN.limite.detalleGratis` (nivel tope) | «… Para sumar a uno más pasá a el tope: son 150 alumnos en total, …» | «… Para sumar a uno más pasá al tope: son 150 alumnos en total, …» |

Los demás niveles no cambian («pasá a 3 bloques»). Se agregó `aNivel(nivel)` (junto a `nombreDeNivel`), que arma «al tope» o «a N bloques»; `detalleCuestionarios` («Con el tope generás sin ese tope») ya estaba bien.

## Excepciones de la guardia (marcadas pero correctas)

| Texto | Regla | Motivo |
|---|---|---|
| `ORIGEN_DEL_TEMA.rango` | doble espacio | Recibe fechas; con palabras de muestra queda vacío. |
| `ATAJOS.*` | «?» sin «¿» y palabra repetida | Son teclas («?» abre los atajos, «A a»). |
| cualquier `.href` | «?» sin «¿» | URL con query string. |
| `EXAMEN_IMPRESO.*` | doble espacio | Hoja impresa: los espacios son el lugar donde se escribe o tilda. |
| `EMBUDO_FILTRO.activo` | espacio antes del punto | Con las dos entradas vacías la pantalla no dibuja ese texto. |

Un test aparte avisa si una excepción ya no hace falta.

## Fuera de alcance

Muchos textos con cantidad dicen «1 alumnos», «1 días»… con el número 1 (por ejemplo `PRECIOS.alumnos(1)`, `BANCO.llegaron(1)`). Casi todos son ramas de «varios» que la pantalla solo usa con 2 o más, así que no se agregó esa regla: es el tema de los plurales (`tests/textos-plurales.test.ts`, de prog-g), no de las uniones.

## Para Mauro (textos que cambian)

Solo los dos de arriba: «pasá a el tope» pasa a «pasá al tope» en el aviso de límite de alumnos.
