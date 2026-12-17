# Mensaje 2: reglas nuevas del negocio

Leé primero `diseno/LEEME.md`. Este mensaje cambia reglas y base de datos. Las pantallas nuevas van en el mensaje 3: acá solo ajustá las actuales para que todo siga funcionando.

Antes de programar, mostrale a Keane un plan corto y esperá su OK.

## 1. Precio fijo
El compañero ya no pone su precio. La tarifa es igual para todos:

- **Hasta 3 horas: Bs 130.**
- **Cada hora extra: Bs 35.** Una hora empezada se cobra entera.

| Duración | Total |
|---|---|
| 30 minutos a 3 horas | 130 |
| 3 horas y media | 165 |
| 4 horas | 165 |
| 6 horas | 235 |
| 8 horas | 305 |

- El monto lo calcula **la base de datos** al elegir compañero. Nunca se confía en un monto que mande el navegador.
- Guardá la tarifa en un solo lugar. Una prueba tiene que revisar que la app y la base den lo mismo para todos los casos de la tabla.
- Sacá el precio por hora del perfil, de los requisitos para verificar, de la respuesta del compañero y del panel. También la pregunta de precio o presupuesto del formulario de la portada.
- No borres columnas ni datos que ya existan: dejá de pedirlos y de usarlos. Los planes ya acordados conservan su monto.

## 2. Comisión
Todavía no está decidida. Agregá en la configuración `comisionBs: 0`.

- Con 0, no se muestra nada.
- Si es mayor que 0, el cliente ve dos líneas, "Compañero" y "Servicio Tagora", y el total. Al compañero nunca se le descuenta.
- Guardá en cada plan la comisión que tenía al acordarse, para que un cambio futuro no altere los planes viejos.

## 3. Anticipación de 2 horas
- Un plan se publica con al menos **2 horas** de anticipación, en lugar de 24. Cambialo en la base, en la app y en los textos.
- No confundas esto con la regla de que los perfiles se dejan de ver 24 horas después de terminar el plan. **Esa queda igual.**
- Siguen igual: empezar desde las 7:00, máximo 8 horas y terminar a más tardar a las 2:00.
- **Horario de atención:** de 8:00 a 22:00, hora de Bolivia. Es el horario en que hay alguien del equipo. Si un plan empieza en menos de 12 horas, solo se puede publicar dentro de ese horario. Fuera de él, el mensaje es: "Ahora no hay nadie del equipo. Atendemos de 8:00 a 22:00." Dejalo configurable: Keane lo tiene que confirmar.
- **Si nadie acepta o el cliente no elige:** una hora antes del inicio, el plan se cancela solo con el motivo "vencido". Hoy eso pasa recién a la hora de inicio. El cliente ve: "No conseguimos compañero esta vez."
- Ya no se puede elegir compañero ni aceptar cuando falta menos de una hora.

## 4. Lugares ya aprobados
- Tabla nueva `lugares_aprobados`: nombre, dirección y si está activo. Solo el administrador la cambia, desde una sección nueva del panel.
- El cliente puede elegir un lugar de esa lista o escribir otro.
- Si elige uno de la lista, el plan queda con el lugar aprobado al instante. Si escribe otro, lo revisa el administrador, como hoy. Escribir a mano el mismo nombre no cuenta como elegirlo.
- Empezá con la lista vacía. Keane la llena.

## 5. Datos nuevos del plan
- **Vestimenta del evento**, obligatoria, lista cerrada: Casual, Elegante sport, Formal, De gala. Es la vestimenta del evento, no un pedido sobre cómo se viste la otra persona.
- **Otro detalle**, opcional, hasta 240 letras. Pasa por los mismos filtros que el lugar: sin teléfonos, enlaces ni redes, y sin hoteles, moteles, alojamientos ni deptos.
- El compañero ve las dos cosas antes de aceptar.

## 6. Permisos
Guardá la fecha en que cada persona aceptó: las reglas, el uso de sus datos y compartir su ubicación durante la salida. Son tres aceptaciones separadas, más una opcional para recibir avisos. Sin las tres primeras no se puede verificar la cuenta.

## 7. Documentos
Actualizá `CLAUDE.md`: precio fijo (cambia la regla 6), 2 horas, horario de atención, lugares aprobados, vestimenta y permisos. En "Pendiente de decidir" dejá el monto de la comisión y agregá: "Si fijar la tarifa cambia la relación laboral con los compañeros (consulta con abogado laboral)".

## Pruebas
Agregá pruebas de todo lo anterior, con los límites exactos: 2 horas justas, 1 hora justa, 3 horas justas y un minuto más. También que nadie pueda saltarse una regla llamando directo al servidor, y que la migración funcione sobre una base con cuentas y planes ya creados.
