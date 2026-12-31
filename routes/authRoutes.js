const express = require('express');
const crypto = require('crypto');
const {
  signToken,
  requireAuth,
  checkRateLimit,
  recordFailedAttempt,
  clearAttempts,
} = require('../middleware/auth');

const router = express.Router();

function safeCompare(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// POST /api/auth/login
router.post('/login', (req, res) => {
  const ip = req.ip || req.connection.remoteAddress || 'unknown';
  const rate = checkRateLimit(ip);

  if (!rate.allowed) {
    return res.status(429).json({
      error: `Demasiados intentos fallidos. Espera ${rate.waitMin} minutos e intenta de nuevo.`,
    });
  }

  const { pin, remember } = req.body || {};
  const expectedPin = (process.env.TALLER_PIN || '1234').trim();

  if (!pin || !safeCompare(String(pin).trim(), expectedPin)) {
    recordFailedAttempt(ip);
    return res.status(401).json({ error: 'PIN o contraseña incorrecta.' });
  }

  clearAttempts(ip);

  // 30 días si marca "Recordar dispositivo", 12 horas si no
  const expiresIn = remember ? 30 * 24 * 60 * 60 : 12 * 60 * 60;
  const token = signToken({ role: 'taller_admin' }, expiresIn);

  res.json({
    token,
    tallerNombre: process.env.TALLER_NOMBRE || 'Taller de Electrónica',
  });
});

// GET /api/auth/verify
router.get('/verify', requireAuth, (req, res) => {
  res.json({
    valid: true,
    tallerNombre: process.env.TALLER_NOMBRE || 'Taller de Electrónica',
  });
});

module.exports = router;
