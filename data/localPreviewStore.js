const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DB_FILE = path.join(__dirname, 'preview-db.json');

function loadData() {
  try {
    if (fs.existsSync(DB_FILE)) {
      return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    }
  } catch {
    // Si está dañado, reiniciar
  }

  // Datos de ejemplo iniciales solo para la primera vez en modo vista previa
  const hace18Dias = new Date(Date.now() - 18 * 24 * 60 * 60 * 1000).toISOString();
  const hace33Dias = new Date(Date.now() - 33 * 24 * 60 * 60 * 1000).toISOString();
  const hoy = new Date().toISOString();

  const seed = {
    counter: 3,
    orders: [
      {
        _id: crypto.randomUUID(),
        codigo: 'ORD-001',
        clienteNombre: 'Carlos Mendoza (Ejemplo)',
        clienteWhatsApp: '9621234567',
        tipoDispositivo: 'Teléfono',
        modelo: 'Oppo A57',
        falla: 'No carga y la pantalla parpadea al encender',
        pinContrasena: '2580',
        observaciones: 'Llegó sin funda y sin chip, mica rota',
        notaTecnica: '',
        imagenUrl: 'https://tse2.mm.bing.net/th?q=Oppo+A57+smartphone&w=400&h=400&c=7&rs=1&p=0',
        imagenTipo: 'auto',
        costoTotal: 650,
        anticipo: 200,
        estado: 'en_reparacion',
        fechaIngreso: hoy,
        fechaFinalizacion: null,
        fechaEntrega: null,
        createdAt: hoy,
        updatedAt: hoy,
      },
      {
        _id: crypto.randomUUID(),
        codigo: 'ORD-002',
        clienteNombre: 'María López (Ejemplo)',
        clienteWhatsApp: '9635558899',
        tipoDispositivo: 'Televisión',
        modelo: 'Samsung Smart TV 43 pulgadas',
        falla: 'Se escucha pero no da imagen (LEDs quemados)',
        pinContrasena: '',
        observaciones: 'Dejó control remoto original',
        notaTecnica: 'Se reemplazaron tiras LED nuevas y se probó 4 horas.',
        imagenUrl: 'https://tse2.mm.bing.net/th?q=Samsung+Smart+TV+43&w=400&h=400&c=7&rs=1&p=0',
        imagenTipo: 'auto',
        costoTotal: 1200,
        anticipo: 400,
        estado: 'listo',
        fechaIngreso: hace18Dias,
        fechaFinalizacion: hace18Dias,
        fechaEntrega: null,
        createdAt: hace18Dias,
        updatedAt: hace18Dias,
      },
      {
        _id: crypto.randomUUID(),
        codigo: 'ORD-003',
        clienteNombre: 'Jorge Ramírez (Ejemplo)',
        clienteWhatsApp: '9627771122',
        tipoDispositivo: 'Bocina',
        modelo: 'JBL Charge 5',
        falla: 'Se mojó y ya no prende',
        pinContrasena: '',
        observaciones: 'Sin cable cargador',
        notaTecnica: 'Tarjeta madre en corto severo por sulfatación.',
        imagenUrl: 'https://tse2.mm.bing.net/th?q=JBL+Charge+5+speaker&w=400&h=400&c=7&rs=1&p=0',
        imagenTipo: 'auto',
        costoTotal: 0,
        anticipo: 0,
        estado: 'sin_reparacion',
        fechaIngreso: hace33Dias,
        fechaFinalizacion: hace33Dias,
        fechaEntrega: null,
        createdAt: hace33Dias,
        updatedAt: hace33Dias,
      },
    ],
  };
  saveData(seed);
  return seed;
}

function saveData(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function getAllOrders() {
  const data = loadData();
  return [...data.orders].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function createOrder(payload) {
  const data = loadData();
  data.counter += 1;
  const codigo = `ORD-${String(data.counter).padStart(3, '0')}`;
  const now = new Date().toISOString();
  const order = {
    _id: crypto.randomUUID(),
    codigo,
    clienteNombre: payload.clienteNombre,
    clienteWhatsApp: payload.clienteWhatsApp,
    tipoDispositivo: payload.tipoDispositivo || 'Teléfono',
    modelo: payload.modelo,
    falla: payload.falla,
    pinContrasena: payload.pinContrasena || '',
    observaciones: payload.observaciones || '',
    notaTecnica: payload.notaTecnica || '',
    imagenUrl: payload.imagenUrl || '',
    imagenTipo: payload.imagenTipo || 'ninguna',
    costoTotal: Number(payload.costoTotal) || 0,
    anticipo: Number(payload.anticipo) || 0,
    estado: 'en_reparacion',
    fechaIngreso: now,
    fechaFinalizacion: null,
    fechaEntrega: null,
    createdAt: now,
    updatedAt: now,
  };
  data.orders.unshift(order);
  saveData(data);
  return order;
}

function updateOrder(id, updates) {
  const data = loadData();
  const idx = data.orders.findIndex((o) => o._id === id);
  if (idx === -1) return null;
  data.orders[idx] = {
    ...data.orders[idx],
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  saveData(data);
  return data.orders[idx];
}

function deleteOrder(id) {
  const data = loadData();
  const idx = data.orders.findIndex((o) => o._id === id);
  if (idx === -1) return false;
  data.orders.splice(idx, 1);
  saveData(data);
  return true;
}

module.exports = {
  getAllOrders,
  createOrder,
  updateOrder,
  deleteOrder,
};
