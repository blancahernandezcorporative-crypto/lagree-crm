# Plan de activación

Dos segmentos que funcionan en el CRM y un disparador de journey especificado. No se envía nada: el CRM produce la audiencia y define cómo saber si funcionó. Las cifras son las de los datos a 09/12/2026 y se recalculan solas en **Segmentos**.

Regla común a todo: **el consentimiento no es un filtro opcional**. La base de datos excluye siempre a quien no lo ha dado, y el canal solo se usa si la dirección es válida.

## Segmento 1 · Prueba sin compra (más de 14 días) → conversión

| | |
|---|---|
| **Condición en los datos** | Pidió la clase de prueba hace más de 14 días y nunca ha comprado un bono |
| **Qué se hace** | Secuencia de conversión. Es la única audiencia del estudio donde un descuento está justificado: todavía no ha pagado nada |
| **Regla guardada** | `{"trial_no_purchase_days": 14, "exclude_pending_review": true, "holdout": "exclude"}` |
| **Tamaño** | 71 personas cumplen la condición → 52 con consentimiento → 45 sin duplicados pendientes → **34 para enviar** y **11 de control** |

El embudo ya es un hallazgo: **19 de 71 leads (27 %) no se pueden contactar** porque no marcaron la casilla en el formulario.

## Segmento 2 · Bono a punto de acabarse (≤ 2 clases) → renovación

| | |
|---|---|
| **Condición en los datos** | Tiene un bono en vigor al que le quedan 2 clases o menos |
| **Qué se hace** | Recordatorio de renovación en el momento justo, a su hora habitual de clase. Sin descuento: ya ha decidido seguir viniendo |
| **Regla guardada** | `{"max_classes_remaining": 2}` |
| **Tamaño** | 6 personas cumplen la condición → **3 con consentimiento** |

Es pequeño porque es una foto de un día. La regla se evalúa a diario y cada día entran las que acaban de gastar clases. Es el ingreso más fácil del CRM: no hay que convencer a nadie.

## Disparador de journey · de la clase de prueba al primer bono

| | |
|---|---|
| **Evento que lo inicia** | Pasan 14 días desde que la persona pidió la clase de prueba sin haber comprado ningún bono |
| **Quién entra** | Leads con consentimiento y un canal válido (segmento 1) |
| **Quién queda fuera** | Quien compra un bono (sale del journey en ese momento); quien no tiene consentimiento; quien tiene un posible duplicado sin revisar (podría ser ya alumna con otro email); quien recibió este journey en los últimos 90 días |
| **Mensajes** | Día 14: recordatorio de su clase de prueba y horarios a su hora preferida. Día 21: un único descuento en el primer bono de 5 clases. Día 28: fin. Quien no abre ni compra queda suprimido 90 días |
| **Grupo de control** | El 20 % de quienes entran no recibe nada. Se elige de forma fija por `contact_id` (resto de dividir entre 5 igual a 0), así que una persona no cambia de grupo entre envíos. En el CRM: "Excluir el grupo de control" da la lista de envío y "Solo el grupo de control", la de comparación |
| **Cómo se sabe si funcionó** | Conversión a primer bono en los 30 días siguientes: grupo que recibe frente a grupo de control. Si la diferencia no paga el descuento, se quita el descuento y se deja solo el recordatorio |

**Limitación honesta:** con 34 personas y 11 de control, una sola tanda no da una diferencia fiable. Hay que acumular varias semanas de entradas antes de concluir nada.

## Otras audiencias preparadas en el CRM

- **Cafetería sí, clases nunca** (venta cruzada): 67 personas cumplen la condición, pero **solo 7 tienen consentimiento**. Antes que una campaña, aquí hace falta pedir el consentimiento en la caja.
- **Ex-alumnas sin venir en 90 días** (reactivación con parada definida).
- **Mejores clientas, gasto ≥ 600 €** (sin descuento: acceso prioritario a horarios).
