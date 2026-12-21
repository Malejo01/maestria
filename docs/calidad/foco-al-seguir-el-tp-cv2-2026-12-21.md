# El foco al seguir un trabajo práctico con Enter (CV2, 21/12/2026)

La alumna vuelve a su materia de «Me preparo solo», aparece la capa «¿Seguís con tu trabajo práctico?» y aprieta Enter en «Seguir». El Cierre de CT vio una vez, a 1280 y en oscuro, que el foco quedaba en `<main>` y no en el campo. Esta página mide si pasa y deja la regla para decidir.

## Cómo se mide

Spec: `e2e/cv2-seguir-el-tp.spec.ts`. Sin IA: la ruta del trabajo práctico y `generate-quiz` se atajan y se cuentan (tiene que dar 0). Siembra `stg-cv2-` (una alumna y una materia) con limpieza en el `afterAll`. Cada combinación (390 y 1280, claro y oscuro) abre la materia con un borrador de dos consignas (la 1 con texto, la 2 vacía), va con Tab a «Seguir», aprieta Enter y registra `document.activeElement` a los 0, 150, 300, 600 y 1000 ms. El oscuro es de verdad: `localStorage['maestria-tema']='oscuro'` antes de cargar, y el spec afirma `html[data-theme="oscuro"]`.

La salida queda en `test-results/cv2-medicion.json` (por combinación: vueltas, cuántas terminaron en el campo; y las muestras de cada vuelta).

Comandos (con :3100 recién reiniciado y contra staging):

```
# Antes del arreglo (sobre 35366b42, sin el parche de la app)
CV2_VUELTAS=10 E2E_BASE=http://localhost:3100 npx playwright test e2e/cv2-seguir-el-tp.spec.ts --workers=1
# Después del arreglo
CV2_VUELTAS=10 E2E_BASE=http://localhost:3100 npx playwright test e2e/cv2-seguir-el-tp.spec.ts --workers=1
# Regresión
E2E_BASE=http://localhost:3100 node scripts/qa/regresion-sin-ia.mjs --solo=cv2-seguir-el-tp,cm1-tp-retomado,cq3-tp-siete-dias,teclado-capas
```

Guardar el JSON de «antes» con otro nombre antes de la segunda corrida (la segunda lo pisa).

## Regla

- Si en las 40 vueltas el foco ya termina en el campo de la consigna 2: la app no cambia, el spec queda como guardia y la pista se cierra como no reproducida.
- Si termina en `<main>`, `<body>` o un `h1` en alguna vuelta: va el arreglo (en un commit aparte).

## Medición en `35366b42` (antes del arreglo)

Foco a los 1000 ms, en cuántas de 10 vueltas terminó en el campo de la consigna 2:

| Combinación | En el campo de la consigna 2 | Dónde terminó en las demás |
| --- | --- | --- |
| 390, claro | _ / 10 | |
| 390, oscuro | _ / 10 | |
| 1280, claro | _ / 10 | |
| 1280, oscuro | _ / 10 | |

Pedidos a la IA durante la medición: _ (tiene que ser 0).

## Conclusión

_Pendiente de la medición._

## Después del arreglo

| Combinación | En el campo de la consigna 2 | Dónde terminó en las demás |
| --- | --- | --- |
| 390, claro | _ / 10 | |
| 390, oscuro | _ / 10 | |
| 1280, claro | _ / 10 | |
| 1280, oscuro | _ / 10 | |

Pedidos a la IA: _.

## El arreglo (solo si la medición lo pide)

- `components/autodidacta/trabajo-practico.tsx`: con `borrador`, al montar y una sola vez (`ref`, por StrictMode), enfoca el `textarea` de la primera consigna sin terminar (mismo criterio que `sinEscribir`: menos de `MINIMO_RESPUESTA`); si todas están terminadas, el primero. El campo se busca dentro de la sección propia; `EssayInput` no se toca. Sin `borrador`, nada cambia.
- `components/autodidacta/borrador-del-trabajo-practico.tsx`: `seguir` marca un `ref` y la limpieza del efecto de foco no mueve el foco si está marcado. «Empezar de nuevo» y Escape siguen como hoy.
