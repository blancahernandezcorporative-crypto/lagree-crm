# Log de uso de IA

**Herramienta:** Claude (Anthropic), en chat. La IA escribió casi todo el código, el SQL y el borrador de estos documentos, y me guio paso a paso en el despliegue (GitHub, Vercel y Supabase), porque no había programado antes. Las decisiones de negocio y las reglas sobre qué es un cliente las tomé yo, y revisé los resultados en la web en cada paso.

## Lo que pedí y salió bien a la primera

- La estructura de la app, el despliegue en Vercel y las tablas, partiendo del modelo del club de pádel del brief.
- Las funciones de limpieza (email, móvil, nombre y fechas), con la condición de que devolvieran vacío en lugar de adivinar.
- Los datos inventados, con defectos metidos a propósito y la lista exacta de cuáles y cuántos. Al cargarlos en la web, los números coincidieron con esa lista: se descartaron justo las 12 reservas y los 8 tickets duplicados.

## Lo que salió mal y cómo se detectó

1. **La regla "mismo email → misma persona".** La guía proponía fusionar automáticamente cuando coincide el email, y el esquema de partida no dejaba que dos personas tuvieran el mismo. Cuando la IA me preguntó si una pareja que reserva con el mismo email era una persona o dos, contesté que dos, y que cada uno tendría que reservar por su cuenta. Con esa respuesta, la regla de la guía no servía: habría juntado a las 8 parejas de mis datos. Cambiamos la regla (mismo email con móviles distintos va a revisión) y quitamos esa restricción. **Es la decisión que más pesa en el trabajo.**

2. **Los datos no tenían el defecto que decían tener.** La IA dijo que había metido 10 personas con dos emails y el mismo móvil, pero al ejecutar la regla solo apareció 1. Lo detectó la propia IA al comparar el recuento con su lista de defectos: casi todas dejaban de venir antes de cambiar de email. Se corrigió y ahora salen las 10.

3. **Faltaban permisos en la base de datos.** Al pulsar "Cargar datos" salió *permission denied*. Los proyectos nuevos de Supabase no dan permisos automáticos sobre las tablas, y la IA no lo había previsto. Se dieron permisos solo a la parte del servidor, nunca al público.

4. **La exportación sacaba datos de más.** Exporté el CSV del segmento y, al revisarlo, salió que algunas filas con canal "email" llevaban también el móvil. Lo vio la IA. Ahora sale un solo canal por persona y solo su dirección.

5. **Un nombre sin tildes.** En la lista del segmento apareció "Begona Sanchez Pastor". La IA lo señaló: el CRM cogía el nombre del primer sistema en el que aparecía la persona, aunque estuviera mal escrito. Ahora prefiere el de la app. Begoña sigue saliendo sin tilde porque solo existe en el formulario y lo escribió así, y el CRM no se inventa datos.

6. **Las fechas dependían del reloj.** La IA se dio cuenta de que, con datos fijos, cada día que pasara los bonos irían caducando solos y los segmentos se quedarían vacíos antes de la corrección. Ahora "hoy" es la fecha del último dato (09/12/2026).

7. **El botón de reconstruir no tenía permiso.** Al pulsarlo salió *must be owner of sequence*. No se perdió nada porque la operación se deshizo entera, y se corrigió con un pequeño cambio de SQL.

8. **El traductor de Chrome cambió el código.** Al copiar el SQL de una página traducida, se pegó "DEVUELVE texto" en vez de "returns text" y dio error. Desde entonces copio con el botón de GitHub, que copia el original.

9. **Un error mío.** Escribí mal el nombre de las dos variables en Vercel ("SUPBASE" en vez de "SUPABASE") y la web no conectaba. Lo encontramos al mirar la lista de variables.

## Lo que decidí yo

- El negocio: un estudio de Lagree con cafetería, y sus tres fuentes de datos.
- Quitar las suscripciones y dejar solo bonos, porque era más simple.
- Que una pareja con el mismo email son dos personas.
- Que dos móviles distintos, sin ningún otro dato en común, no se fusionan.
- La audiencia principal: gente que pidió la clase de prueba hace más de 14 días y no compró.
- Aceptar la propuesta de la IA de que dar el móvil en la caja para sumar puntos no es permiso para mandar publicidad (Ley 34/2002, LSSI, art. 21).
- En la cola de revisión, fusionar a Eva Mora: pidió la prueba 23 días antes de apuntarse en la app y la alumna no tenía prueba propia.

## Algo que ahora entiendo y antes no

> PENDIENTE: escribirlo yo.
