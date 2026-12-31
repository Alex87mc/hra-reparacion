require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const { connectDB } = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const orderRoutes = require('./routes/orderRoutes');
const imageRoutes = require('./routes/imageRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares globales
app.use(cors());
// Permitir hasta 5MB en JSON para fotos tomadas con cámara del celular (comprimidas en base64)
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Archivos estáticos del frontend
app.use(express.static(path.join(__dirname, 'public')));

// Configuración pública (no expone ningún secreto ni contraseña)
app.get('/api/config', (req, res) => {
  res.json({
    tallerNombre: process.env.TALLER_NOMBRE || 'Taller de Electrónica',
    countryCode: process.env.DEFAULT_COUNTRY_CODE || '52',
    diasLimite: Number(process.env.DIAS_LIMITE_RETIRO) || 30,
    dbMode: req.app.locals.dbMode || 'preview',
  });
});

// Rutas de la API
app.use('/api/auth', authRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/device-image', imageRoutes);

// Cualquier otra ruta devuelve index.html (SPA)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Arrancar conexión y servidor
async function start() {
  const dbStatus = await connectDB();
  app.locals.dbMode = dbStatus.mode;

  app.listen(PORT, () => {
    console.log('======================================================');
    console.log(`🚀 ${process.env.TALLER_NOMBRE || 'Taller de Electrónica'} activo`);
    console.log(`🌐 Abre en tu navegador: http://localhost:${PORT}`);
    console.log(`🔐 PIN actual configurado en .env -> TALLER_PIN`);
    console.log(`🗄️  Base de datos: ${dbStatus.mode === 'mongodb' ? 'MongoDB Atlas (Nube)' : 'Vista Previa Local'}`);
    console.log('======================================================');
  });
}

start();
