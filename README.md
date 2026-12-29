# Chellnova Mobile

Aplicación móvil React Native con Expo para consumir la API `/api/v1` del ERP Chellnova. Este proyecto vive separado del ERP y no modifica sus tablas, migraciones ni procesos.

## Requisitos

- Node.js 22.13 o superior, requerido por Expo SDK 58.
- Expo Go compatible con Expo SDK 58 para ejecutar la app en Android/iOS.
- La API Chellnova en ejecución y accesible desde el dispositivo.

## Configurar la API

1. Copia `.env.example` como `.env`.
2. Asigna `EXPO_PUBLIC_API_BASE_URL` a la URL base de la API, incluido `/api/v1` (por ejemplo `http://192.168.1.11:8000/api/v1`).
3. Para Expo Go en un teléfono, usa la IP o el dominio del PC/servidor que el teléfono pueda alcanzar; `localhost` significa el propio teléfono.
4. La API debe aceptar conexiones desde la red y el origen de desarrollo móvil.

En desarrollo local, desde el proyecto ERP se puede levantar Laravel con `php artisan serve --host=0.0.0.0 --port=8000`. Úsalo únicamente en una red de desarrollo de confianza y deja el servicio accesible solo mientras haces pruebas móviles.

## Iniciar

```powershell
npm install
npm run start
```

Escanea el QR con Expo Go. `npm run android` inicia Expo apuntando al emulador/dispositivo Android conectado.

## Probar desde el navegador del PC

La app también puede abrirse en el navegador del mismo PC para revisar pantallas y flujos:

```powershell
npm install
npm run web
```

Abre `http://localhost:8082` (el puerto 8081 queda libre para phpMyAdmin). Si Laravel corre en ese mismo PC, configura en `.env` `EXPO_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1`. Como navegador y API usan puertos distintos, Laravel debe permitir el origen local `http://localhost:8082` en CORS. El token de esta vista web de desarrollo se guarda en `sessionStorage` y se borra al cerrar la pestaña; en Android/iOS sigue usando `expo-secure-store`. Esta vista sirve para desarrollo y pruebas, no como distribución web de producción.

## Funcionalidad disponible

- Inicio de sesión solo con usuarios operativos `USER`.
- Selección de empresa cuando la API responda `409 company_required`.
- Token Bearer guardado con `expo-secure-store` y consulta de `/me` al restaurar sesión.
- Cierre de sesión revocando el token del dispositivo.
- Barra inferior para Inicio, Clientes, Productos, Cotizaciones y Facturas.
- Inicio: cotizaciones y facturas totales, abiertas y cerradas, más ventas históricas del usuario conectado. El resumen lo calcula la API filtrando por operador.
- Identidad visual Chellnova: azul `#2563EB`, cian `#06B6D4`, azul oscuro `#0F172A` y naranja `#F97316`.
- Clientes: listado con búsqueda, creación y edición con los catálogos del tenant.
- Productos: búsqueda, unidad, clase y grupo por nombre; detalle, unidad de paquete, precios por lista y existencias por sede.
- Cotizaciones: listado, detalle, creación y edición solo mientras el ERP las permita.
- Facturas: consulta por tipo, creación directa y desde cotización; el servicio del ERP conserva la emisión electrónica.
- Facturación desde cotización: se seleccionan referencias y cantidades hasta su saldo pendiente; se permiten facturas parciales y varias facturas por cotización. El control transaccional se realiza en la API.
- En cotizaciones y facturas directas, cambiar la lista de precios, la sede o la unidad de paquete recalcula el precio de la línea con la misma regla del ERP.
- Notas crédito: creación desde factura activa, con cantidades limitadas a lo facturado.
- Costos: nunca se envían desde el móvil; la API los obtiene de los productos y documentos del tenant.
- Las acciones visibles dependen de los permisos que devuelve `/me`.

La URL se configura por entorno. Nunca agregues credenciales del ERP a esta app.

## Preparar distribución con EAS

El archivo `eas.json` incluye un perfil `preview` para generar un APK Android instalable por el equipo y un perfil `production` para generar el paquete de tienda (AAB en Android). Los identificadores se definieron como `co.compuchelle.chellnova` para Android e iOS, y el perfil de producción apunta a `https://app-chellnova.compuchelle.com.co/api/v1`.

1. Inicia sesión con la cuenta Expo de la empresa y vincula el proyecto con EAS.
2. Para pruebas internas, configura `EXPO_PUBLIC_API_BASE_URL` en el entorno EAS `preview` con la API de pruebas/sandbox. No reutilices la URL productiva para probar emisión electrónica.
3. Genera el APK interno con `npx eas-cli@latest build --platform android --profile preview`.
4. Después de validar el APK, genera el build de tienda con `npx eas-cli@latest build --platform android --profile production` y envíalo a Google Play.

Para iPhone se necesita una cuenta Apple Developer; genera el build con `npx eas-cli@latest build --platform ios --profile production` y distribúyelo primero por TestFlight antes de solicitar publicación en App Store. El identificador elegido puede cambiarse antes de publicar; después del primer lanzamiento debe conservarse. La URL de producción se ha verificado: el servidor redirige HTTP a HTTPS y `/api/v1/me` devuelve JSON `401 Unauthenticated` sin token, lo que confirma que la ruta API está respondiendo.
