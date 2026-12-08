# Pokédex Familiar v0.2 — GitHub Pages y Google Drive

Proyecto familiar no oficial. Datos e imágenes de referencia: PokéAPI; enlaces a WikiDex. Voz sintética básica, no audio original del anime. No requiere Vercel ni Node.js en producción.

## 1. GitHub Pages
Settings → Pages → Build and deployment → Deploy from a branch → main → /docs → Save. Los archivos HTML, CSS y JS no contienen secretos.

## 2. Google Apps Script
1. En https://script.google.com/ crear un proyecto llamado Pokédex Familiar. Copiar el contenido de google-apps-script/Code.gs al archivo Code.gs.
2. En Configuración del proyecto → Propiedades de la secuencia de comandos agregar ROOT_FOLDER_ID (ID de la carpeta privada creada en Drive), FAMILY_PASSWORD (contraseña familiar aleatoria de mínimo 16 caracteres), SESSION_SECRET (secreto aleatorio distinto de mínimo 32 caracteres, preferiblemente 64 hex), OPENAI_API_KEY (opcional, clave de un proyecto API con facturación habilitada) y opcionalmente OPENAI_MODEL (predeterminado gpt-4.1-mini). Nunca incluir estos valores en GitHub. Generar los secretos con un gestor de contraseñas.
3. Implementar → Nueva implementación → Aplicación web → Ejecutar como Yo → Acceso Cualquier persona (si está disponible). Autorizar Drive y solicitudes externas. El script ejecuta operaciones como propietario pero verifica la carpeta raíz, las marcas de la app y el parentesco de cada archivo. No cambiar la carpeta de Drive a pública. Todas las operaciones salvo login y diagnóstico GET requieren token firmado; 20 intentos globales de login cada 10 minutos, 30 consultas IA cada 24 horas, 20 perfiles nuevos cada 24 horas. Configurar alertas de gasto API.
4. Copiar la URL HTTPS terminada en /exec en docs/config.js. Solo la URL, ningún secreto. Actualizar el archivo en GitHub. En Apps Script, ante cambios de código, crear una nueva versión de la implementación.

## 3. Verificar antes de usar con niños
Abrir la página publicada. Debe permitir login y, después, crear perfil. Crear un perfil de prueba, verificar carpeta en Drive, buscar Pikachu sin IA, sacar una foto, confirmar y guardar, abrir la colección, crear otro perfil y comprobar que su lista no incluye la foto. Borrar una foto y comprobar la papelera de Drive. Probar reconocimiento automático si se configuró API. Probar instalación desde Safari iOS o Chrome Android. Si aparece error de conexión, comprobar acceso anónimo a Apps Script, URL /exec, redirección y CORS en la consola del navegador. La comunicación usa POST simple text/plain sin cabeceras personalizadas para evitar preflight; la compatibilidad real con GitHub Pages necesita verificarse.

## Privacidad y límites
Acceso familiar compartido, no autentica a cada niño de forma independiente: quien conoce la contraseña puede cambiar de perfil. Las fotos no se guardan en GitHub, solo en Drive al confirmar. El token de 24 horas se guarda en sessionStorage; salir lo elimina del navegador, no revoca tokens emitidos previamente. La IA recibe la fotografía recomprimida de la figura, no debe contener personas ni datos personales. El reconocimiento requiere confirmación. Los datos y reconocimiento requieren Internet. Las fotos borradas van a la papelera de Drive. Voz básica dependiente del navegador; modulación avanzada pendiente. Las claves permanecen en propiedades de Apps Script. No se ha comprobado en despliegue real ni en móviles.

Referencias: https://docs.github.com/en/pages/getting-started-with-github-pages ; https://developers.google.com/apps-script/guides/web ; https://developers.google.com/apps-script/guides/content ; https://pokeapi.co/docs/v2
