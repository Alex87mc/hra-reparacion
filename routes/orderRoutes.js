const express = require('express');
const Order = require('../models/Order');
const { getNextOrderCode } = require('../models/Counter');
const { requireAuth } = require('../middleware/auth');
const localStore = require('../data/localPreviewStore');

const router = express.Router();

// Todas las rutas de órdenes están protegidas por el PIN del taller
router.use(requireAuth);

function isPreviewMode(req) {
  return req.app.locals.dbMode !== 'mongodb';
}

function enrichOrder(orderObj) {
  const obj = typeof orderObj.toObject === 'function' ? orderObj.toObject() : { ...orderObj };
  const costoTotal = Number(obj.costoTotal) || 0;
  const anticipo = Number(obj.anticipo) || 0;
  obj.resta = Math.max(0, costoTotal - anticipo);

  const diasLimite = Number(process.env.DIAS_LIMITE_RETIRO) || 30;
  obj.diasLimite = diasLimite;

  if ((obj.estado === 'listo' || obj.estado === 'sin_reparacion') && obj.fechaFinalizacion) {
    const diffMs = Date.now() - new Date(obj.fechaFinalizacion).getTime();
    const diasEsperando = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
    obj.diasEsperando = diasEsperando;
    obj.diasRestantes = diasLimite - diasEsperando;
    obj.plazoVencido = diasEsperando >= diasLimite;
  } else {
    obj.diasEsperando = null;
    obj.diasRestantes = null;
    obj.plazoVencido = false;
  }
  return obj;
}

function cleanPhone(raw) {
  return String(raw || '').replace(/[^\d+]/g, '').trim();
}

// GET /api/orders?search=...&estado=...
router.get('/', async (req, res) => {
  try {
    const search = String(req.query.search || '').trim().toLowerCase();
    const estado = String(req.query.estado || '').trim();

    let allOrders;
    if (isPreviewMode(req)) {
      allOrders = localStore.getAllOrders();
    } else {
      allOrders = await Order.find().sort({ createdAt: -1 }).lean();
    }

    const enrichedAll = allOrders.map(enrichOrder);

    // Calcular resumen rápido sobre todas las órdenes
    const stats = {
      en_reparacion: 0,
      listos_esperando: 0,
      entregados: 0,
      vencidos: 0,
      totalPorCobrar: 0,
      totalOrdenes: enrichedAll.length,
    };

    for (const o of enrichedAll) {
      if (o.estado === 'en_reparacion') {
        stats.en_reparacion += 1;
        stats.totalPorCobrar += o.resta;
      } else if (o.estado === 'listo' || o.estado === 'sin_reparacion') {
        stats.listos_esperando += 1;
        if (o.estado === 'listo') stats.totalPorCobrar += o.resta;
        if (o.plazoVencido) stats.vencidos += 1;
      } else if (o.estado === 'entregado') {
        stats.entregados += 1;
      }
    }

    // Filtrar por búsqueda (si el usuario escribe algo, busca en TODOS los estados para no perder ningún código)
    let filtered = enrichedAll;
    if (search) {
      filtered = filtered.filter((o) => {
        const numOnly = o.codigo.replace(/^ORD-0*/i, '');
        return (
          o.codigo.toLowerCase().includes(search) ||
          numOnly === search.replace(/^0+/, '') ||
          o.clienteNombre.toLowerCase().includes(search) ||
          o.modelo.toLowerCase().includes(search) ||
          o.clienteWhatsApp.toLowerCase().includes(search) ||
          o.tipoDispositivo.toLowerCase().includes(search) ||
          o.falla.toLowerCase().includes(search)
        );
      });
    } else if (estado && estado !== 'todos') {
      if (estado === 'por_recoger') {
        filtered = filtered.filter((o) => o.estado === 'listo' || o.estado === 'sin_reparacion');
      } else if (estado === 'vencidos') {
        filtered = filtered.filter((o) => o.plazoVencido);
      } else {
        filtered = filtered.filter((o) => o.estado === estado);
      }
    }

    res.json({ orders: filtered, stats });
  } catch (error) {
    console.error('Error listando órdenes:', error);
    res.status(500).json({ error: 'No se pudieron cargar las órdenes.' });
  }
});

// POST /api/orders
router.post('/', async (req, res) => {
  try {
    const {
      clienteNombre,
      clienteWhatsApp,
      tipoDispositivo,
      modelo,
      falla,
      pinContrasena,
      observaciones,
      imagenUrl,
      imagenTipo,
      costoTotal,
      anticipo,
    } = req.body || {};

    if (!clienteNombre || !clienteWhatsApp || !modelo || !falla) {
      return res.status(400).json({
        error: 'Faltan campos obligatorios: nombre del cliente, WhatsApp, modelo y falla.',
      });
    }

    const costoNum = Math.max(0, Number(costoTotal) || 0);
    const anticipoNum = Math.max(0, Number(anticipo) || 0);

    // Si no subieron foto, generar URL automática de respaldo por modelo
    let finalImg = String(imagenUrl || '').trim();
    let finalImgType = imagenTipo || (finalImg ? 'auto' : 'ninguna');
    if (!finalImg) {
      const hintMap = {
        Teléfono: 'smartphone',
        Laptop: 'laptop',
        Televisión: 'smart tv',
        Bocina: 'bluetooth speaker',
        Tableta: 'tablet',
        Consola: 'gaming console',
        Otro: 'electronics',
      };
      const hint = hintMap[tipoDispositivo] || 'electronics';
      finalImg = `https://tse2.mm.bing.net/th?q=${encodeURIComponent(
        `${modelo.trim()} ${hint}`
      )}&w=400&h=400&c=7&rs=1&p=0`;
      finalImgType = 'auto';
    }

    const payload = {
      clienteNombre: String(clienteNombre).trim(),
      clienteWhatsApp: cleanPhone(clienteWhatsApp),
      tipoDispositivo: tipoDispositivo || 'Teléfono',
      modelo: String(modelo).trim(),
      falla: String(falla).trim(),
      pinContrasena: String(pinContrasena || '').trim(),
      observaciones: String(observaciones || '').trim(),
      notaTecnica: '',
      imagenUrl: finalImg,
      imagenTipo: finalImgType,
      costoTotal: costoNum,
      anticipo: anticipoNum,
    };

    let created;
    if (isPreviewMode(req)) {
      created = localStore.createOrder(payload);
    } else {
      const codigo = await getNextOrderCode();
      created = await Order.create({ ...payload, codigo });
    }

    res.status(201).json({ order: enrichOrder(created) });
  } catch (error) {
    console.error('Error creando orden:', error);
    res.status(500).json({ error: 'No se pudo guardar el registro.' });
  }
});

// PUT /api/orders/:id (Edición general)
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body || {};

    const allowedFields = [
      'clienteNombre',
      'clienteWhatsApp',
      'tipoDispositivo',
      'modelo',
      'falla',
      'pinContrasena',
      'observaciones',
      'notaTecnica',
      'imagenUrl',
      'imagenTipo',
      'costoTotal',
      'anticipo',
    ];

    const updates = {};
    for (const key of allowedFields) {
      if (body[key] !== undefined) {
        if (key === 'costoTotal' || key === 'anticipo') {
          updates[key] = Math.max(0, Number(body[key]) || 0);
        } else if (key === 'clienteWhatsApp') {
          updates[key] = cleanPhone(body[key]);
        } else {
          updates[key] = typeof body[key] === 'string' ? body[key].trim() : body[key];
        }
      }
    }

    let updated;
    if (isPreviewMode(req)) {
      updated = localStore.updateOrder(id, updates);
    } else {
      updated = await Order.findByIdAndUpdate(id, updates, { new: true, runValidators: true });
    }

    if (!updated) {
      return res.status(404).json({ error: 'Orden no encontrada.' });
    }

    res.json({ order: enrichOrder(updated) });
  } catch (error) {
    console.error('Error actualizando orden:', error);
    res.status(500).json({ error: 'No se pudo actualizar la orden.' });
  }
});

// PATCH /api/orders/:id/status (Cambios de estado: listo, sin_reparacion, entregado, en_reparacion)
router.patch('/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { estado, notaTecnica, costoTotal, anticipo, liquidarPago } = req.body || {};

    const validStates = ['en_reparacion', 'listo', 'sin_reparacion', 'entregado'];
    if (!validStates.includes(estado)) {
      return res.status(400).json({ error: 'Estado no válido.' });
    }

    const updates = { estado };

    if (notaTecnica !== undefined) updates.notaTecnica = String(notaTecnica).trim();
    if (costoTotal !== undefined) updates.costoTotal = Math.max(0, Number(costoTotal) || 0);
    if (anticipo !== undefined) updates.anticipo = Math.max(0, Number(anticipo) || 0);

    if (estado === 'listo' || estado === 'sin_reparacion') {
      updates.fechaFinalizacion = new Date();
      updates.fechaEntrega = null;
    } else if (estado === 'entregado') {
      updates.fechaEntrega = new Date();
      if (liquidarPago && costoTotal !== undefined) {
        updates.anticipo = Math.max(0, Number(costoTotal) || 0);
      }
    } else if (estado === 'en_reparacion') {
      updates.fechaFinalizacion = null;
      updates.fechaEntrega = null;
    }

    let updated;
    if (isPreviewMode(req)) {
      // Si liquidarPago es true y no pasaron costoTotal, usar el costo existente
      if (estado === 'entregado' && liquidarPago && costoTotal === undefined) {
        const existing = localStore.getAllOrders().find((o) => o._id === id);
        if (existing) updates.anticipo = existing.costoTotal || 0;
      }
      updated = localStore.updateOrder(id, updates);
    } else {
      if (estado === 'entregado' && liquidarPago && costoTotal === undefined) {
        const existing = await Order.findById(id);
        if (existing) updates.anticipo = existing.costoTotal || 0;
      }
      updated = await Order.findByIdAndUpdate(id, updates, { new: true });
    }

    if (!updated) {
      return res.status(404).json({ error: 'Orden no encontrada.' });
    }

    res.json({ order: enrichOrder(updated) });
  } catch (error) {
    console.error('Error cambiando estado:', error);
    res.status(500).json({ error: 'No se pudo cambiar el estado del equipo.' });
  }
});

// DELETE /api/orders/:id
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    let ok;
    if (isPreviewMode(req)) {
      ok = localStore.deleteOrder(id);
    } else {
      const deleted = await Order.findByIdAndDelete(id);
      ok = Boolean(deleted);
    }

    if (!ok) {
      return res.status(404).json({ error: 'Orden no encontrada.' });
    }

    res.json({ deleted: true });
  } catch (error) {
    console.error('Error eliminando orden:', error);
    res.status(500).json({ error: 'No se pudo eliminar la orden.' });
  }
});

module.exports = router;
