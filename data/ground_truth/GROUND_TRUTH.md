# Verdad de referencia (ground truth)

Generado por `scripts/generate_data.py` (semilla fija 42). **Todos los datos son inventados**:
nombres combinados al azar, emails en dominios reservados para ejemplos (example.com/.net/.org)
y móviles aleatorios.

La app **no usa** estos ficheros. Sirven para comprobar si la resolución de identidad acierta.

## Filas por fuente (tal como llegan)

| Fichero | Filas en el CSV | Filas únicas (sin duplicados exactos) |
|---|---|---|
| bookings.csv | 3900 | 3888 |
| packs.csv | 439 | 439 |
| cafe.csv | 1226 | 1218 |
| trial.csv | 104 | 104 |

## Personas reales detrás de los datos

**191 personas distintas** aparecen en alguna fila identificable.
Además hay **254 tickets de café anónimos** (sin móvil): no pertenecen a nadie identificable.

| Grupo | Personas |
|---|---|
| alumna | 60 |
| alumna_pareja | 16 |
| lead | 52 |
| lead_homonimo | 3 |
| solo_cafe | 60 |

## Defectos inyectados a propósito

| Defecto | Cuántos |
|---|---|
| parejas que comparten email con móviles distintos (2 personas cada una) | 8 |
| personas con dos emails distintos y el mismo móvil | 10 |
| homónimos: dos personas distintas con el mismo nombre | 3 |
| alumnas que en la cafetería dan un móvil distinto al de la app (no enlazables) | 8 |
| alumnas que pidieron la prueba con otro email y sin móvil (solo coincide el nombre) | 7 |
| nombre con espacios dobles | 4 |
| email con mayúsculas | 14 |
| nombre en minúsculas | 9 |
| nombre en mayúsculas y sin tildes | 13 |
| email con espacios al principio o al final | 6 |
| email todo en mayúsculas | 3 |
| reservas con el móvil escrito en el campo nombre | 5 |
| clientes de cafetería que después piden clase de prueba con su móvil | 12 |
| tickets con el móvil mal tecleado (8 dígitos, inutilizable) | 6 |
| emails inválidos en el formulario de prueba (sin @ o sin dominio) | 5 |
| reservas duplicadas exactas | 12 |
| tickets duplicados exactos | 8 |

Formatos de fecha distintos por fuente (a propósito):

- bookings.csv → `dd/mm/aaaa HH:MM`
- packs.csv → `aaaa-mm-dd`
- cafe.csv → `aaaa-mm-dd HH:MM:SS`
- trial.csv → `dd/mm/aaaa`

Formatos de móvil mezclados: `612345678`, `612 34 56 78`, `+34612345678`, `+34 612 345 678`,
`612-345-678`, `0034612345678`.

Consentimiento en la app escrito de formas distintas: `sí`, `Si`, `true`, `1` / `no`, `false`, `0`.

## Qué debería hacer la regla de identidad

- Las **8 parejas** (mismo email, móviles distintos) **no** deben fusionarse: van a revisión (pasada 4).
- Las **10 personas con dos emails** y el mismo móvil deben acabar en un solo contacto, marcado (pasada 3).
- Las **7 alumnas** que pidieron la prueba con otro email y sin móvil solo coinciden por nombre:
  van a revisión, no se fusionan (pasada 5). Son la misma persona, pero la regla no tiene pruebas suficientes.
- Los **3 homónimos** también coinciden solo por nombre y van a revisión. Son personas distintas:
  si la pasada 5 fusionara automáticamente, juntaría a desconocidos. Es el argumento de por qué no se fusiona por nombre.
- Las **8 alumnas** que dan otro móvil en la cafetería **no se pueden enlazar**: su café queda como
  un contacto aparte de "solo café". Es una limitación conocida, no un error.
- Los tickets anónimos y los de móvil mal tecleado quedan sin resolver y se cuentan.
