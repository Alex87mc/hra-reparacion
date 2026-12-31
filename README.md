# 🛠️ Sistema de Control de Reparaciones — Taller de Electrónica

Aplicación web responsiva (funciona en **laptop** y **celular**, e instalable como app PWA) para organizar reparaciones de teléfonos, laptops, televisiones, bocinas y electrónica en general.

## ✨ Funciones incluidas
- **Códigos de orden automáticos** (`ORD-001`, `ORD-002`, etc.) para anotar en etiqueta o imprimir.
- **Buscador instantáneo** por código, cliente, modelo o WhatsApp.
- **Foto automática del modelo** (al escribir por ejemplo `Oppo A57`) + opción de tomar foto real con la cámara del celular.
- **Avisos automáticos por WhatsApp** (100% gratis, sin bloqueos) al:
  - Registrar el equipo (comprobante con código y política de 30 días).
  - Marcar **Listo** (con saldo pendiente y política de 30 días).
  - Marcar **Sin reparación** (con motivo y política de 30 días).
- **Contador automático de 30 días** con alertas visuales (amarillo a los 15 días, rojo al vencer el mes).
- **Control de cobros** (Costo total, Anticipo y Resta por pagar).
- **Seguridad con PIN de acceso** para proteger las contraseñas/PINs de los equipos de los clientes.
- **Base de datos en MongoDB Atlas** con archivo `.env` protegido por `.gitignore`.

---

## 🚀 Cómo abrirlo y probarlo en Visual Studio Code

1. **Descomprime** la carpeta `taller-electronica` dentro de tu carpeta `Documentos`.
2. Abre **Visual Studio Code** → `Archivo` → `Abrir carpeta...` → selecciona `taller-electronica`.
3. Abre el archivo **`.env`** y pega tu cadena de conexión de MongoDB Atlas en `MONGO_URI=`:
   ```env
   MONGO_URI=mongodb+srv://TU_USUARIO:TU_CONTRASEÑA@cluster0.xxxxx.mongodb.net/taller_electronica?retryWrites=true&w=majority
   TALLER_NOMBRE=Taller de Electrónica
   TALLER_PIN=1234
   ```
   *(Si aún no pegas tu `MONGO_URI`, igual puedes arrancarlo en **Modo Vista Previa local** para revisar la página antes de conectar Atlas).*
4. Abre la terminal integrada de VS Code (`Ctrl + Ñ` o menú `Terminal → Nueva terminal`) y ejecuta:
   ```bash
   npm install
   npm start
   ```
5. Abre tu navegador en: **http://localhost:3000**
6. Inicia sesión con el PIN configurado en `.env` (por defecto `1234`).

---

## 🌐 Cómo subirlo a internet (Render + GitHub) para usarlo en laptop y celular
1. Sube la carpeta a un repositorio en **GitHub** (el archivo `.gitignore` ya protege tu `.env` para que nunca se suban tus claves).
2. Crea un nuevo **Web Service** gratuito en **Render.com** conectado a tu repositorio:
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
3. En la sección **Environment Variables** de Render agrega las mismas variables de tu `.env` (`MONGO_URI`, `TALLER_NOMBRE`, `TALLER_PIN`, `SESSION_SECRET`, `DEFAULT_COUNTRY_CODE`, `DIAS_LIMITE_RETIRO`).
4. En **MongoDB Atlas → Network Access**, agrega la IP `0.0.0.0/0` para que Render pueda conectarse.
5. ¡Listo! Abre la liga que te da Render en el celular de tu madrina y en la laptop de tu padrino, y elige **"Agregar a pantalla de inicio / Instalar app"**.
