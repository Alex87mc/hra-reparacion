const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema(
  {
    codigo: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
      uppercase: true,
    },
    clienteNombre: {
      type: String,
      required: [true, 'El nombre del cliente es obligatorio'],
      trim: true,
    },
    clienteWhatsApp: {
      type: String,
      required: [true, 'El número de WhatsApp es obligatorio'],
      trim: true,
    },
    tipoDispositivo: {
      type: String,
      enum: ['Teléfono', 'Laptop', 'Televisión', 'Bocina', 'Tableta', 'Consola', 'Otro'],
      default: 'Teléfono',
    },
    modelo: {
      type: String,
      required: [true, 'El modelo del dispositivo es obligatorio'],
      trim: true,
    },
    falla: {
      type: String,
      required: [true, 'La descripción de la falla es obligatoria'],
      trim: true,
    },
    pinContrasena: {
      type: String,
      default: '',
      trim: true,
    },
    observaciones: {
      type: String,
      default: '',
      trim: true,
    },
    notaTecnica: {
      type: String,
      default: '',
      trim: true,
    },
    imagenUrl: {
      type: String,
      default: '',
    },
    imagenTipo: {
      type: String,
      enum: ['auto', 'camara', 'ninguna'],
      default: 'ninguna',
    },
    costoTotal: {
      type: Number,
      default: 0,
      min: 0,
    },
    anticipo: {
      type: Number,
      default: 0,
      min: 0,
    },
    estado: {
      type: String,
      enum: ['en_reparacion', 'listo', 'sin_reparacion', 'entregado'],
      default: 'en_reparacion',
      index: true,
    },
    fechaIngreso: {
      type: Date,
      default: Date.now,
    },
    fechaFinalizacion: {
      type: Date,
      default: null,
    },
    fechaEntrega: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

orderSchema.index({ clienteNombre: 'text', modelo: 'text', codigo: 'text', clienteWhatsApp: 'text' });

module.exports = mongoose.model('Order', orderSchema);
