const express = require('express');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const TYPE_HINTS = {
  Teléfono: 'smartphone',
  Laptop: 'laptop',
  Televisión: 'smart tv',
  Bocina: 'bluetooth speaker',
  Tableta: 'tablet',
  Consola: 'gaming console',
  Otro: 'electronics device',
};

/**
 * Busca automáticamente una imagen del modelo del dispositivo.
 * 1) Intenta obtener una imagen limpia de Wikipedia / Wikimedia.
 * 2) Usa el buscador de miniaturas para modelos específicos (ej. Oppo A57, Redmi Note 13, etc.).
 * 3) Nunca requiere claves pagas ni APIs externas complejas.
 */
router.get('/', requireAuth, async (req, res) => {
  const q = String(req.query.q || '').trim();
  const tipo = String(req.query.tipo || 'Teléfono').trim();

  if (!q || q.length < 2) {
    return res.json({ url: '', source: 'none' });
  }

  const hint = TYPE_HINTS[tipo] || 'electronics';

  // Estrategia 1: Wikipedia PageImages (muy limpia para modelos conocidos)
  try {
    const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      q
    )}&gsrlimit=3&prop=pageimages&pithumbsize=400&format=json&origin=*`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const wikiResp = await fetch(wikiUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'TallerElectronicaApp/1.0' },
    });
    clearTimeout(timer);

    if (wikiResp.ok) {
      const data = await wikiResp.json();
      const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
      pages.sort((a, b) => (a.index || 99) - (b.index || 99));
      const match = pages.find(
        (p) =>
          p.thumbnail?.source &&
          !p.thumbnail.source.toLowerCase().includes('.svg') &&
          !p.thumbnail.source.toLowerCase().includes('flag_') &&
          !p.thumbnail.source.toLowerCase().includes('logo')
      );

      // Verificar que el título de Wikipedia realmente se parezca a la búsqueda
      if (match) {
        const titleLower = (match.title || '').toLowerCase();
        const words = q
          .toLowerCase()
          .split(/\s+/)
          .filter((w) => w.length >= 2);
        const matchesMost = words.every((w) => titleLower.includes(w));
        if (matchesMost) {
          return res.json({ url: match.thumbnail.source, source: 'wikipedia' });
        }
      }
    }
  } catch {
    // Continuar con el siguiente método
  }

  // Estrategia 2: Miniatura directa por modelo + tipo (excelente para Oppo A57, bocinas, TVs, etc.)
  const queryClean = `${q} ${hint}`.trim();
  const thumbUrl = `https://tse2.mm.bing.net/th?q=${encodeURIComponent(
    queryClean
  )}&w=400&h=400&c=7&rs=1&p=0`;

  return res.json({
    url: thumbUrl,
    source: 'search',
  });
});

module.exports = router;
