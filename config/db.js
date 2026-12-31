const mongoose = require('mongoose');

/**
 * Conecta a MongoDB Atlas si existe MONGO_URI en .env.
 * Si aún no se ha pegado la URI, permite arrancar en Modo Vista Previa local
 * para que puedas probar la interfaz en el navegador antes de configurar Atlas.
 */
async function connectDB() {
  const uri = (process.env.MONGO_URI || '').trim();

  if (!uri || uri.includes('usuario:tu_clave') || uri.includes('<password>')) {
    console.log('');
    console.log('⚠️  AVISO: MONGO_URI no está configurada todavía en tu archivo .env');
    console.log('🧪 Iniciando en MODO VISTA PREVIA LOCAL (guardado temporal en data/preview-db.json).');
    console.log('👉 En cuanto pegues tu MONGO_URI en .env y reinicies, todo se guardará en MongoDB Atlas.');
    console.log('');
    return { connected: false, mode: 'preview' };
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000,
    });
    console.log('✅ Conectado exitosamente a MongoDB Atlas');
    return { connected: true, mode: 'mongodb' };
  } catch (error) {
    console.error('❌ Error al conectar con MongoDB Atlas:', error.message);
    console.error('👉 Revisa tu MONGO_URI en .env y verifica que tu IP esté permitida (Network Access -> 0.0.0.0/0 en Atlas).');
    process.exit(1);
  }
}

module.exports = { connectDB };
