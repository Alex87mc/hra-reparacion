const mongoose = require('mongoose');

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

const Counter = mongoose.model('Counter', counterSchema);

/**
 * Genera el siguiente código consecutivo de forma atómica (ej. ORD-001, ORD-002...)
 * Evita duplicados incluso si dos personas registran un equipo al mismo tiempo.
 */
async function getNextOrderCode() {
  const counter = await Counter.findByIdAndUpdate(
    'order_code',
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  const padded = String(counter.seq).padStart(3, '0');
  return `ORD-${padded}`;
}

module.exports = { Counter, getNextOrderCode };
