# LookChat: React + ASP.NET Core 10 + Supabase

## Abrir y ejecutar

- Frontend: `frontend/`, React + Vite, abrir en VS Code.
- Backend: abrir `backend/LookChat.slnx` en Visual Studio Community 2026 y ejecutar LookChat.Api.
- Base de datos: las migraciones existentes permanecen en `supabase/migrations/`. No volver a ejecutar la migración ya aplicada.

Desde esta carpeta, usar dos terminales:

```powershell
npm install --prefix frontend
npm run dev:backend
```

```powershell
npm run dev
```

La API escucha en http://localhost:5080. Vite muestra la dirección disponible del frontend (normalmente 5173). El proxy `/api` conecta ambos. Si había servidores Vite abiertos antes de reorganizar las carpetas, cerrarlos y arrancar de nuevo desde esta estructura.

## Qué está conectado

React mantiene Supabase Auth para registro, login, correo/celular y verificaciones. La actividad social y los archivos pasan por la API C#. Esta verifica el token contra Supabase Auth en cada petición y transmite la identidad a las funciones PostgreSQL instaladas. No utiliza claves de administrador ni inventa identidades.

La API cubre perfiles, privacidad, publicaciones, reacciones, comentarios, guardados, compartir, seguidores/solicitudes, bloqueos, mensajes, notificaciones, reportes y moderación mediante el contrato transaccional existente. Las reglas de autorización finales permanecen en PostgreSQL. La búsqueda y el filtrado siguen en React sobre los datos visibles recibidos.

## Endpoints

| Método | Ruta | Función |
|---|---|---|
| GET | /api/health | Estado del proceso; no comprueba conectividad a Supabase |
| GET | /api/ready | Verifica sesión y lectura real de PostgreSQL |
| GET | /api/social | Datos permitidos de la sesión |
| POST | /api/social/operations | Transacción `{ "operations": [...] }` |
| POST | /api/media | Archivo binario, Content-Type permitido, máximo 2 MB |
| POST | /api/media/sign | `{ "path": "usuario/archivo" }`, enlace privado por 5 minutos |

Todos salvo health requieren `Authorization: Bearer <token de Supabase>`. Las operaciones admitidas y la validación están en Services/OperationValidator.cs y supabase/migrations/20260908_social.sql. Ejemplo de cuerpo: `{ "operations": [{ "kind": "like", "postId": "1" }] }`.

## Configuración

En desarrollo el backend lee solo VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY de frontend/.env. No imprime ni copia estos valores. Para alojarlo configurar `Supabase__Url` y `Supabase__PublicKey` en el entorno del servidor; no usar service_role. Configurar AllowedHosts y AllowedOrigins para el dominio real. El despliegue debe servir HTTPS y reenviar `/api` a ASP.NET Core; las demás rutas de React deben resolver index.html.

La configuración de Twilio permanece en Supabase. El rol administrador se valida desde app_metadata gestionada en Supabase; no se concede desde React.

## Validación

```powershell
npm test
npm run lint
npm run build
dotnet build backend/LookChat.slnx
dotnet run --project backend/LookChat.Api.Tests
```

Las pruebas C# son un ejecutable sin paquetes adicionales: falla con salida distinta de cero si hay una regresión. Comprueban validación, identidad transmitida y sanitización de errores. Las 30 pruebas Node incluyen PostgreSQL local, contratos de autenticación y transporte HTTP. Se comprobó health y rechazo 401 sin sesión a través del proxy Vite. No se hicieron escrituras ni envíos SMS de prueba en cuentas reales durante esta implementación.

## Límites actuales

El backend incluye servicios C# de validación, autorización y archivos; las transacciones y la segunda comprobación de permisos permanecen en PostgreSQL. Supabase Auth y Storage siguen siendo dependencias necesarias. La actividad se refresca cada cinco segundos y todavía carga el conjunto visible completo; para grandes volúmenes habrá que añadir paginación y un canal de actualizaciones. No incluye despliegue público, recuperación automática de archivos huérfanos ni prueba de extremo a extremo con dos cuentas reales. La carpeta frontend/README.md conserva la documentación de la interfaz anterior a esta separación; este archivo define el arranque actual.

## Servicios C# y comprobación de archivos

`SocialService` valida cuenta activa, permisos, moderación, propiedad de publicaciones/comentarios y existencia de medios antes de ejecutar la transacción. `OperationValidator` valida los contratos de las 24 órdenes sociales. `MediaService` limita la lectura del archivo, comprueba su firma, genera su nombre y lo almacena en el bucket privado. Los avatares usan `/api/media?purpose=avatar` y admiten 500 KB; publicaciones 2 MB. La comprobación de firma no sustituye un decodificador completo ni un antivirus.

Para probar desde React: iniciar sesión, crear una publicación con una imagen, recargar y comprobar que sigue visible; editar la foto de perfil y repetir. En Red del navegador deben aparecer POST `/api/media?purpose=post` o `avatar` (200), POST `/api/social/operations` (204) y GET `/api/social` (200). Una imagen inválida debe mostrar error sin anunciar un guardado exitoso. Las rutas `/api/ready` y `/api/social` requieren el token de la sesión; abrirlas directamente sin él devuelve 401.

Detener la depuración antes de recompilar y volver a ejecutar con F5 para cargar los servicios actualizados. No ejecutar simultáneamente otra copia en el puerto 5080.

La migración `supabase/migrations/20260909_sync_email.sql` fue aplicada con autorización al proyecto remoto el 9 de septiembre de 2026. Se verificó que el correo confirmado de santygood coincide entre Auth y usuarios y que el trigger está activo. No ejecutarla a ciegas en otro proyecto: depende del esquema español existente. Para migrar de alojamiento deben conservarse usuarios de Auth, esquema/datos PostgreSQL y objetos del bucket privado, además de configurar las variables del servidor; copiar únicamente las carpetas de código no traslada estos datos.


## Actualización de actividad
Las acciones se presentan inmediatamente y se revierten si falla el guardado. Las lecturas anteriores a una escritura se descartan. El endpoint autenticado GET /api/events transmite avisos SSE después de confirmar operaciones; React vuelve a consultar los datos permitidos. Existe recuperación periódica cada cinco segundos. El canal corresponde a una instancia del backend: un despliegue con varias instancias necesita un bus compartido. Los cambios efectuados directamente en la BD llegan mediante la recuperación periódica. Reiniciar el backend para activar el endpoint nuevo. Las pruebas automatizadas no sustituyen la comprobación con dos sesiones reales.

## Conversaciones y actividad
La extensión `20260910_conversations.sql` añade respuesta, fijado, reacciones y anulación de mensajes. Se probó en PostgreSQL local, incluyendo ejecución repetida y permisos. La instalación remota fue verificada después de la autorización: columnas, acciones y conservación de seguidores presentes. Se aplicó también `20260910_unsend_constraint.sql`, que retira el texto original dejando «Mensaje anulado» para respetar la restricción de contenido no vacío. Los permisos siguen limitados a sesiones autenticadas. Las acciones se muestran cuando la BD devuelve `reactions`; frontend y backend deben estar desplegados con el commit que incluye estas acciones.
Los mensajes tienen contador separado en el avión, se marcan al abrir la conversación y se excluyen de la actividad social. El compositor ofrece seguidos con @ y hashtags del contenido visible con #. No se añade un filtro de cuentas verificadas porque LookChat todavía no tiene un sistema de verificación de cuentas.
El canal de actividad ahora utiliza VITE_API_URL también en producción. Confirmar que frontend y backend se despliegan desde el mismo commit antes de probar la extensión de mensajes.

## Ajustes de interfaz del chat
El panel ocupa la altura disponible y desplaza únicamente su historial. El menú lateral reserva su ancho al expandirse. Las acciones aparecen al señalar la fila o enfocar sus controles; en dispositivos sin hover permanecen accesibles. Las reacciones se agrupan por emoji con contador. Los temas utilizan neutros e índigo. Verificación visual local: escritorio 1280×720, móvil 390×740 y espacio reducido 640×360; 35 pruebas automáticas aprobadas. No se han enviado mensajes de prueba a cuentas reales.

## Conversaciones reales y comentarios en hilos
La bandeja muestra solo contactos con historial y ordena por actividad; buscar permite iniciar conversaciones nuevas. La franja del inicio muestra seguidos con publicaciones y deja de presentar todas las cuentas recién creadas como recomendaciones. Se retiró el botón de tres puntos bajo el logo. Las reacciones flotan fuera de la burbuja.
La migración `20260911_comment_threads.sql` se ejecutó correctamente en Supabase. Añade referencias entre comentarios, Me gusta y fecha en la respuesta del servidor. Las pruebas comprueban respuestas, rechazo de padres inexistentes, Me gusta sin duplicados y conservación de hijos al eliminar el padre. El frontend permite desplegar respuestas; ambos servicios deben desplegarse desde el nuevo commit para aceptar las operaciones nuevas.
Validación: 36 pruebas Node aprobadas, lint sin incidencias, compilación frontend y C# correctas. La publicación automática de Cloudflare/Render se verifica por separado; push no equivale a despliegue confirmado.

## Adjuntos del chat
`20260912_message_media.sql` fue aplicada en Supabase y verificada: archivos, reenvíos, snapshot y respuestas de comentarios presentes. Añade columnas a mensajes y extiende la lectura privada de Storage a los participantes; no borra mensajes existentes. La prueba PostgreSQL ejecuta la migración dos veces y comprueba persistencia, reenvíos, propiedad del archivo y anulación. Los enlaces ya firmados caducan en cinco minutos.

El compositor incluye emojis con categorías y búsqueda, stickers de emoji, imágenes/videos de hasta 2 MB y notas de voz de hasta 60 segundos/2 MB. La grabación requiere permiso de micrófono y HTTPS; se puede escuchar o cancelar antes de enviar. Los archivos se suben por `/api/media?purpose=message`. El reenvío copia los datos del mensaje autorizado en el servidor, sin confiar en rutas arbitrarias del cliente. Anular elimina la referencia al adjunto de ese mensaje, sin borrar otros reenvíos independientes.

Para comprobar el backend desplegado, `/api/health` debe devolver `release: "chat-media-v1"`. El frontend de producción se comprobó antes de esta extensión: ya mostraba comentarios con Responder/Me gusta y el inicio filtrado por seguidos. Una pestaña abierta con un paquete anterior necesita cargar la versión nueva (Ctrl+F5); los cambios de datos continúan llegando por SSE sin recargar.
