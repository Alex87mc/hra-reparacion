(() => {
  'use strict';

  const TOKEN_KEY = 'taller_electronica_token';

  // Respaldo seguro cuando una imagen externa no carga
  window.__imgFallback = (imgEl) => {
    const icon = imgEl.dataset.fallbackIcon || '🔌';
    const isPreview = imgEl.dataset.preview === '1';
    const parent = imgEl.parentElement;
    if (!parent) return;
    if (isPreview) {
      parent.innerHTML = `<div class="photo-placeholder"><span>${icon}</span><small>Sin foto externa (se usará ícono)</small></div>`;
    } else {
      parent.innerHTML = `<span class="device-thumb-fallback">${icon}</span>`;
    }
  };


  const state = {
    token: localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || '',
    config: {
      tallerNombre: 'HRA Reparación',
      countryCode: '52',
      diasLimite: 30,
      dbMode: 'preview',
    },
    activeTab: 'en_reparacion',
    searchQuery: '',
    orders: [],
    stats: {},
    lastCreatedOrder: null,
    pendingDeleteId: null,
    revealedPins: new Set(),
  };

  const DEVICE_ICONS = {
    Teléfono: '📱',
    Laptop: '💻',
    Televisión: '📺',
    Bocina: '🔊',
    Tableta: '📲',
    Consola: '🎮',
    Otro: '🔌',
  };

  const STATUS_LABELS = {
    en_reparacion: 'En reparación',
    listo: 'Listo para recoger',
    sin_reparacion: 'Sin reparación',
    entregado: 'Entregado',
  };

  // ================= UTILIDADES =================
  const $ = (id) => document.getElementById(id);

  function showToast(message, type = 'info') {
    const container = $('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-6px)';
      el.style.transition = 'all 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3600);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatMoney(amount) {
    const num = Number(amount) || 0;
    return '$' + num.toLocaleString('es-MX', { maximumFractionDigits: 0 });
  }

  function formatDate(iso) {
    if (!iso) return '';
    return new Date(iso).toLocaleDateString('es-MX', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  function normalizeWhatsAppNumber(raw) {
    let digits = String(raw || '').replace(/\D/g, '');
    const cc = state.config.countryCode || '52';
    // Si tiene 10 dígitos (formato México local), anteponer lada internacional (52)
    if (digits.length === 10) {
      digits = cc + digits;
    }
    return digits;
  }

  function openWhatsAppMessage(phone, message) {
    const num = normalizeWhatsAppNumber(phone);
    if (!num) {
      showToast('El número de WhatsApp no es válido.', 'error');
      return;
    }
    const url = `https://api.whatsapp.com/send?phone=${num}&text=${encodeURIComponent(message)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function buildWhatsAppMessage(order, kind) {
    const taller = state.config.tallerNombre || 'HRA Reparación';
    const dias = state.config.diasLimite || 30;
    const costo = Number(order.costoTotal) || 0;
    const anticipo = Number(order.anticipo) || 0;
    const resta = Math.max(0, costo - anticipo);

    if (kind === 'comprobante') {
      let pagoTxt = '';
      if (costo > 0 || anticipo > 0) {
        pagoTxt = `\n• *Costo estimado:* ${formatMoney(costo)}\n• *Anticipo:* ${formatMoney(
          anticipo
        )}\n• *Resta por pagar:* ${formatMoney(resta)}`;
      }
      return (
        `Hola *${order.clienteNombre}*, gracias por confiar en *${taller}*.\n\n` +
        `Registramos tu equipo con los siguientes datos:\n` +
        `• *Código de orden:* ${order.codigo}\n` +
        `• *Equipo:* ${order.tipoDispositivo} — ${order.modelo}\n` +
        `• *Falla reportada:* ${order.falla}` +
        pagoTxt +
        `\n\n*Importante:* Conserva tu código *${order.codigo}* para recoger tu equipo.\n` +
        `*Política del taller:* Una vez que te avisemos que tu equipo está listo (o sin reparación), cuentas con *${dias} días* para pasar a recogerlo. Pasado ese plazo no nos hacemos responsables por lo que le ocurra al dispositivo.`
      );
    }

    if (kind === 'listo') {
      let pagoTxt = '';
      if (costo > 0) {
        pagoTxt =
          resta > 0
            ? `\n• *Total:* ${formatMoney(costo)} | *Anticipo:* ${formatMoney(
                anticipo
              )} | *Resta por pagar:* ${formatMoney(resta)}`
            : `\n• *Pago liquidado* (${formatMoney(costo)})`;
      }
      const notaTxt = order.notaTecnica ? `\n• *Nota técnica:* ${order.notaTecnica}` : '';
      return (
        `Hola *${order.clienteNombre}*, te saludamos de *${taller}*.\n\n` +
        `Tu orden *${order.codigo}* (*${order.modelo}*) ya está *REPARADA Y LISTA* para que pases a recogerla.` +
        notaTxt +
        pagoTxt +
        `\n\n*Aviso importante:* Tienes *${dias} días* a partir de hoy para recoger tu equipo. Después de los ${dias} días no nos hacemos responsables por extravío, daños o disposición del dispositivo. ¡Te esperamos!`
      );
    }

    if (kind === 'sin_reparacion') {
      const notaTxt = order.notaTecnica ? `\n• *Motivo:* ${order.notaTecnica}` : '';
      return (
        `Hola *${order.clienteNombre}*, te saludamos de *${taller}*.\n\n` +
        `Te informamos que tu orden *${order.codigo}* (*${order.modelo}*) lamentablemente *NO TIENE REPARACIÓN*.` +
        notaTxt +
        `\n\nPuedes pasar a recoger tu dispositivo en el taller.\n` +
        `*Aviso importante:* Cuentas con *${dias} días* a partir de hoy para pasar a recogerlo. Después de los ${dias} días no nos hacemos responsables de lo que le ocurra al dispositivo.`
      );
    }

    // Recordatorio
    const estadoTxt = order.estado === 'listo' ? 'LISTO para recoger' : 'SIN REPARACIÓN (disponible para retiro)';
    const diasPasados = order.diasEsperando || 0;
    return (
      `Hola *${order.clienteNombre}*, te recordamos de *${taller}* que tu equipo *${order.modelo}* ` +
      `(orden *${order.codigo}*) se encuentra *${estadoTxt}* desde hace *${diasPasados} día(s)*.\n\n` +
      `*Aviso:* Recuerda que nuestro plazo máximo de resguardo es de *${dias} días*. Pasado ese tiempo no nos hacemos responsables por el dispositivo.`
    );
  }

  // ================= API HELPER =================
  async function apiFetch(url, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };
    if (state.token) {
      headers.Authorization = `Bearer ${state.token}`;
    }

    const res = await fetch(url, { ...options, headers });
    const data = await res.json().catch(() => ({}));

    if (res.status === 401) {
      clearSession();
      showLogin();
      throw new Error(data.error || 'Sesión expirada.');
    }

    if (!res.ok) {
      throw new Error(data.error || 'Ocurrió un error en el servidor.');
    }
    return data;
  }

  function clearSession() {
    state.token = '';
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
  }

  // ================= INICIALIZACIÓN =================
  async function init() {
    registerServiceWorker();
    bindEvents();

    // Cargar configuración pública
    try {
      const cfg = await fetch('/api/config').then((r) => r.json());
      state.config = { ...state.config, ...cfg };
    } catch {
      // Usar valores por defecto
    }

    $('loginTallerName').textContent = state.config.tallerNombre;
    $('headerTallerName').textContent = state.config.tallerNombre;
    $('policyDaysLabel').textContent = `${state.config.diasLimite} días`;

    const badge = $('dbStatusBadge');
    if (state.config.dbMode === 'mongodb') {
      badge.textContent = '☁️ MongoDB Atlas conectado';
      badge.className = 'status-dot-pill cloud';
      $('previewBanner').classList.add('hidden');
    } else {
      badge.textContent = '🧪 Vista previa local';
      badge.className = 'status-dot-pill preview';
      $('previewBanner').classList.remove('hidden');
    }

    // Verificar si ya tiene sesión activa
    if (state.token) {
      try {
        await apiFetch('/api/auth/verify');
        showApp();
        await loadOrders();
        return;
      } catch {
        clearSession();
      }
    }

    showLogin();
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }

  function showLogin() {
    $('appShell').classList.add('hidden');
    $('loginScreen').classList.remove('hidden');
    $('loginPin').value = '';
    setTimeout(() => $('loginPin').focus(), 80);
  }

  function showApp() {
    $('loginScreen').classList.add('hidden');
    $('appShell').classList.remove('hidden');
  }

  // ================= CARGA Y RENDERIZADO =================
  async function loadOrders() {
    try {
      const params = new URLSearchParams();
      if (state.searchQuery.trim()) {
        params.set('search', state.searchQuery.trim());
      } else {
        params.set('estado', state.activeTab);
      }

      const data = await apiFetch(`/api/orders?${params.toString()}`);
      state.orders = data.orders || [];
      state.stats = data.stats || {};

      renderStats();
      renderOrders();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function renderStats() {
    const s = state.stats;
    $('statEnReparacion').textContent = s.en_reparacion || 0;
    $('statPorRecoger').textContent = s.listos_esperando || 0;
    $('statVencidos').textContent = s.vencidos || 0;
    $('statPorCobrar').textContent = formatMoney(s.totalPorCobrar || 0);

    $('tabCountRep').textContent = s.en_reparacion || 0;
    $('tabCountRec').textContent = s.listos_esperando || 0;
    $('tabCountEnt').textContent = s.entregados || 0;
    $('tabCountAll').textContent = s.totalOrdenes || 0;
    $('tabCountVen').textContent = s.vencidos || 0;

    if ((s.vencidos || 0) > 0) {
      $('tabVencidos').classList.remove('hidden');
    } else {
      $('tabVencidos').classList.add('hidden');
      if (state.activeTab === 'vencidos') {
        switchTab('en_reparacion');
      }
    }
  }

  function renderOrders() {
    const grid = $('ordersGrid');
    const empty = $('emptyState');
    const hint = $('searchActiveHint');

    if (state.searchQuery.trim()) {
      hint.classList.remove('hidden');
      hint.innerHTML = `🔎 Mostrando resultados para <strong>"${escapeHtml(
        state.searchQuery.trim()
      )}"</strong> en todos los estados (${state.orders.length} encontrado${
        state.orders.length === 1 ? '' : 's'
      }).`;
    } else {
      hint.classList.add('hidden');
    }

    if (!state.orders.length) {
      grid.innerHTML = '';
      empty.classList.remove('hidden');
      if (state.searchQuery.trim()) {
        $('emptyTitle').textContent = 'No se encontró ningún equipo';
        $('emptyDesc').textContent = `No hubo coincidencias con "${state.searchQuery.trim()}". Verifica el código de orden o el nombre.`;
      } else {
        $('emptyTitle').textContent = 'No hay equipos en esta sección';
        $('emptyDesc').textContent = 'Cuando registres un equipo aparecerá aquí con su código y foto.';
      }
      return;
    }

    empty.classList.add('hidden');
    grid.innerHTML = state.orders.map(buildOrderCardHTML).join('');
  }

  function buildOrderCardHTML(order) {
    const icon = DEVICE_ICONS[order.tipoDispositivo] || '🔌';
    const statusLabel = STATUS_LABELS[order.estado] || order.estado;

    // Etiqueta de contador de 30 días
    let daysBadge = '';
    if (order.estado === 'listo' || order.estado === 'sin_reparacion') {
      const d = order.diasEsperando || 0;
      const limit = order.diasLimite || 30;
      if (order.plazoVencido) {
        daysBadge = `<span class="days-pill days-expired">⚠️ Plazo vencido (+${d} días)</span>`;
      } else if (d >= Math.floor(limit / 2)) {
        daysBadge = `<span class="days-pill days-warn">⏳ ${d}d esperando (quedan ${limit - d}d)</span>`;
      } else {
        const txt = d === 0 ? 'Avisado hoy' : `⏳ ${d} día${d === 1 ? '' : 's'} esperando`;
        daysBadge = `<span class="days-pill days-ok">${txt}</span>`;
      }
    }

    // Foto con respaldo elegante de ícono SVG/emoji si la URL falla
    const thumbHtml = order.imagenUrl
      ? `<img src="${escapeHtml(order.imagenUrl)}" alt="${escapeHtml(
          order.modelo
        )}" loading="lazy" data-fallback-icon="${icon}" onerror="window.__imgFallback(this)" />`
      : `<span class="device-thumb-fallback">${icon}</span>`;

    // PIN enmascarado
    const isPinRevealed = state.revealedPins.has(order._id);
    const pinSection = order.pinContrasena
      ? `<div class="pin-box">
          <span>🔒 PIN:</span>
          <strong class="pin-value">${isPinRevealed ? escapeHtml(order.pinContrasena) : '••••••'}</strong>
          <button type="button" class="pin-btn" data-action="toggle-pin" data-id="${order._id}" title="${
            isPinRevealed ? 'Ocultar' : 'Ver PIN'
          }">${isPinRevealed ? '🙈' : '👁️'}</button>
        </div>`
      : `<div class="pin-box"><span>🔓 Sin PIN</span></div>`;

    // Finanzas
    const costo = Number(order.costoTotal) || 0;
    const anticipo = Number(order.anticipo) || 0;
    const resta = Math.max(0, costo - anticipo);
    const moneyHtml =
      costo > 0 || anticipo > 0
        ? `<div class="money-strip">
            <div class="money-item"><span>Total:</span> <strong>${formatMoney(costo)}</strong></div>
            <div class="money-item"><span>Anticipo:</span> <strong>${formatMoney(anticipo)}</strong></div>
            <div class="money-item ${resta > 0 ? 'money-resta' : 'money-paid'}">
              <span>${resta > 0 ? 'Resta:' : 'Pagado:'}</span>
              <strong>${resta > 0 ? formatMoney(resta) : 'Liquidado ✅'}</strong>
            </div>
          </div>`
        : '';

    // Botones principales según estado
    let primaryActions = '';
    if (order.estado === 'en_reparacion') {
      primaryActions = `
        <button type="button" class="btn btn-success btn-sm" data-action="mark-listo" data-id="${order._id}">
          ✅ Listo + WhatsApp
        </button>
        <button type="button" class="btn btn-danger-soft btn-sm" data-action="mark-sin-rep" data-id="${order._id}">
          ❌ Sin reparación + WA
        </button>
      `;
    } else if (order.estado === 'listo' || order.estado === 'sin_reparacion') {
      primaryActions = `
        <button type="button" class="btn btn-primary btn-sm" data-action="mark-entregado" data-id="${order._id}">
          📦 Marcar entregado
        </button>
        <button type="button" class="btn btn-whatsapp btn-sm" data-action="resend-wa" data-id="${order._id}">
          💬 Recordar por WA
        </button>
      `;
    } else {
      primaryActions = `
        <button type="button" class="btn btn-secondary btn-sm" data-action="reopen" data-id="${order._id}">
          ↩️ Reabrir orden
        </button>
      `;
    }

    const extraDate =
      order.estado === 'entregado' && order.fechaEntrega
        ? `<span>Entregado: ${formatDate(order.fechaEntrega)}</span>`
        : order.fechaFinalizacion
        ? `<span>Terminado: ${formatDate(order.fechaFinalizacion)}</span>`
        : '';

    return `
      <article class="order-card ${order.plazoVencido ? 'overdue' : ''}">
        <div class="card-top">
          <button type="button" class="code-chip" data-action="copy-code" data-code="${escapeHtml(
            order.codigo
          )}" title="Toca para copiar el código">
            <span>${escapeHtml(order.codigo)}</span>
            <span style="font-size:0.75rem;opacity:0.7;">📋</span>
          </button>
          <div class="badges-right">
            <span class="status-pill status-${order.estado}">${statusLabel}</span>
            ${daysBadge}
          </div>
        </div>

        <div class="card-body">
          <div class="device-thumb">${thumbHtml}</div>
          <div class="card-info">
            <h3 class="device-model">${escapeHtml(order.modelo)}</h3>
            <div class="device-type-tag">${icon} ${escapeHtml(order.tipoDispositivo)}</div>
            <div class="client-row">👤 ${escapeHtml(order.clienteNombre)}</div>
            <div class="client-phone">📱 ${escapeHtml(order.clienteWhatsApp)}</div>
          </div>
        </div>

        <div class="fault-box">
          <div><strong>Falla:</strong> ${escapeHtml(order.falla)}</div>
          ${
            order.observaciones
              ? `<div class="obs-line"><strong>Obs:</strong> ${escapeHtml(order.observaciones)}</div>`
              : ''
          }
          ${
            order.notaTecnica
              ? `<div class="tech-note-line"><strong>Nota taller:</strong> ${escapeHtml(order.notaTecnica)}</div>`
              : ''
          }
        </div>

        <div class="meta-strip">
          ${pinSection}
          <div class="date-footer">
            <span>Ingreso: ${formatDate(order.fechaIngreso)}</span>
            ${extraDate}
          </div>
        </div>

        ${moneyHtml}

        <div class="card-actions">
          ${primaryActions}
          <div class="card-secondary-actions">
            <button type="button" class="btn btn-ghost btn-sm" data-action="send-receipt" data-id="${order._id}" title="Enviar comprobante por WhatsApp">🧾 WA</button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="print-ticket" data-id="${order._id}" title="Imprimir etiqueta">🖨️</button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="edit" data-id="${order._id}" title="Editar equipo">✏️</button>
            <button type="button" class="btn btn-ghost btn-sm" data-action="delete" data-id="${order._id}" title="Eliminar">🗑️</button>
          </div>
        </div>
      </article>
    `;
  }

  // ================= MODALES Y FORMULARIO =================
  function openModal(id) {
    $(id).classList.remove('hidden');
  }

  function closeModal(id) {
    $(id).classList.add('hidden');
  }

  function updateFormResta() {
    const costo = Math.max(0, Number($('fieldCostoTotal').value) || 0);
    const anticipo = Math.max(0, Number($('fieldAnticipo').value) || 0);
    const resta = Math.max(0, costo - anticipo);
    $('fieldRestaPreview').textContent = formatMoney(resta);
  }

  function setFormPhotoPreview(url, tipo) {
    $('fieldImagenUrl').value = url || '';
    $('fieldImagenTipo').value = tipo || (url ? 'auto' : 'ninguna');

    const box = $('formPhotoPreview');
    const clearBtn = $('btnClearPhoto');
    if (url) {
      const icon = DEVICE_ICONS[$('fieldTipoDispositivo').value] || '📱';
      box.innerHTML = `<img src="${escapeHtml(
        url
      )}" alt="Vista previa" data-fallback-icon="${icon}" data-preview="1" onerror="window.__imgFallback(this)" />`;
      clearBtn.classList.remove('hidden');
    } else {
      box.innerHTML = `<div class="photo-placeholder"><span>${
        DEVICE_ICONS[$('fieldTipoDispositivo').value] || '📱'
      }</span><small>Escribe el modelo para buscar foto automática</small></div>`;
      clearBtn.classList.add('hidden');
    }
  }

  function openNewOrderModal() {
    $('orderForm').reset();
    $('editOrderId').value = '';
    $('orderModalTitle').textContent = 'Registrar nuevo equipo';
    $('btnSaveOrder').textContent = 'Guardar y generar código';
    $('fieldCostoTotal').value = '0';
    $('fieldAnticipo').value = '0';
    updateFormResta();
    setFormPhotoPreview('', 'ninguna');
    openModal('orderModal');
    setTimeout(() => $('fieldClienteNombre').focus(), 80);
  }

  function openEditOrderModal(order) {
    $('editOrderId').value = order._id;
    $('orderModalTitle').textContent = `Editar equipo ${order.codigo}`;
    $('btnSaveOrder').textContent = 'Guardar cambios';

    $('fieldClienteNombre').value = order.clienteNombre || '';
    $('fieldClienteWhatsApp').value = order.clienteWhatsApp || '';
    $('fieldTipoDispositivo').value = order.tipoDispositivo || 'Teléfono';
    $('fieldModelo').value = order.modelo || '';
    $('fieldFalla').value = order.falla || '';
    $('fieldPinContrasena').value = order.pinContrasena || '';
    $('fieldObservaciones').value = order.observaciones || '';
    $('fieldCostoTotal').value = order.costoTotal || 0;
    $('fieldAnticipo').value = order.anticipo || 0;
    updateFormResta();
    setFormPhotoPreview(order.imagenUrl || '', order.imagenTipo || 'ninguna');
    openModal('orderModal');
  }

  // Búsqueda automática de foto del modelo
  let autoPhotoTimer = null;
  async function fetchAutoPhoto(silent = false) {
    const modelo = $('fieldModelo').value.trim();
    const tipo = $('fieldTipoDispositivo').value;

    if (modelo.length < 3) {
      if (!silent) showToast('Escribe primero la marca y el modelo (ej. Oppo A57).', 'warning');
      return;
    }

    const btn = $('btnFetchAutoPhoto');
    btn.disabled = true;
    btn.textContent = '⏳ Buscando foto...';

    try {
      const data = await apiFetch(
        `/api/device-image?q=${encodeURIComponent(modelo)}&tipo=${encodeURIComponent(tipo)}`
      );
      if (data.url) {
        setFormPhotoPreview(data.url, 'auto');
        if (!silent) showToast('Foto encontrada para el modelo.', 'success');
      } else if (!silent) {
        showToast('No se encontró foto automática, puedes tomar una con la cámara.', 'warning');
      }
    } catch {
      if (!silent) showToast('No se pudo buscar la foto en este momento.', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = '🔍 Buscar foto del modelo';
    }
  }

  // Compresión de foto de cámara/galería para guardar ligera en MongoDB
  function handleCameraFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const MAX_SIZE = 540;
        let { width, height } = img;
        if (width > height && width > MAX_SIZE) {
          height = Math.round((height * MAX_SIZE) / width);
          width = MAX_SIZE;
        } else if (height > MAX_SIZE) {
          width = Math.round((width * MAX_SIZE) / height);
          height = MAX_SIZE;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const compressed = canvas.toDataURL('image/jpeg', 0.72);
        setFormPhotoPreview(compressed, 'camara');
        showToast('Foto cargada y optimizada.', 'success');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  // Modal de acciones de estado (Listo, Sin reparación, Entregado)
  function openActionModal(order, targetStatus) {
    $('actionOrderId').value = order._id;
    $('actionTargetStatus').value = targetStatus;
    $('actionCostoTotal').value = order.costoTotal || 0;
    $('actionAnticipo').value = order.anticipo || 0;
    $('actionNotaTecnica').value = order.notaTecnica || '';

    const costGroup = $('actionCostGroup');
    const noteGroup = $('actionNoteGroup');
    const policyBox = $('actionPolicyBox');
    const liquidarGroup = $('actionLiquidarGroup');
    const restaBanner = $('actionRestaBanner');
    const submitBtn = $('actionSubmitBtn');

    costGroup.classList.remove('hidden');
    noteGroup.classList.remove('hidden');
    policyBox.classList.add('hidden');
    liquidarGroup.classList.add('hidden');
    restaBanner.classList.add('hidden');

    if (targetStatus === 'listo') {
      $('actionModalTitle').textContent = `Marcar ${order.codigo} como LISTO`;
      $('actionModalSub').textContent = `${order.clienteNombre} — ${order.modelo}`;
      $('actionNoteLabel').textContent = 'Trabajo realizado (opcional, se incluye en WhatsApp)';
      $('actionNotaTecnica').placeholder = 'Ej. Se cambió la pantalla y se probó táctil y carga.';
      policyBox.classList.remove('hidden');
      submitBtn.className = 'btn btn-whatsapp';
      submitBtn.textContent = '✅ Guardar y abrir WhatsApp';
    } else if (targetStatus === 'sin_reparacion') {
      $('actionModalTitle').textContent = `Marcar ${order.codigo} SIN REPARACIÓN`;
      $('actionModalSub').textContent = `${order.clienteNombre} — ${order.modelo}`;
      $('actionNoteLabel').textContent = 'Motivo por el que no tiene reparación (opcional)';
      $('actionNotaTecnica').placeholder = 'Ej. Placa principal dañada por humedad sin refacción.';
      costGroup.classList.add('hidden');
      policyBox.classList.remove('hidden');
      submitBtn.className = 'btn btn-danger';
      submitBtn.textContent = '❌ Guardar y avisar por WhatsApp';
    } else if (targetStatus === 'entregado') {
      $('actionModalTitle').textContent = `Entregar equipo ${order.codigo}`;
      $('actionModalSub').textContent = `${order.clienteNombre} — ${order.modelo}`;
      costGroup.classList.add('hidden');
      noteGroup.classList.add('hidden');
      const resta = Math.max(0, (Number(order.costoTotal) || 0) - (Number(order.anticipo) || 0));
      if (resta > 0) {
        restaBanner.classList.remove('hidden');
        restaBanner.textContent = `💵 Resta por cobrar al cliente: ${formatMoney(resta)}`;
        liquidarGroup.classList.remove('hidden');
        $('actionLiquidarPago').checked = true;
      } else {
        restaBanner.classList.remove('hidden');
        restaBanner.textContent = `✅ Sin saldo pendiente por cobrar.`;
      }
      submitBtn.className = 'btn btn-primary';
      submitBtn.textContent = '📦 Confirmar entrega';
    }

    openModal('actionModal');
  }

  function printTicket(order) {
    const resta = Math.max(0, (Number(order.costoTotal) || 0) - (Number(order.anticipo) || 0));
    const dias = state.config.diasLimite || 30;
    $('printTicketArea').innerHTML = `
      <div class="ticket-card">
        <img src="/logo.png" alt="Logo" class="ticket-logo" />
        <div style="text-align:center;font-weight:bold;font-size:15px;">${escapeHtml(
          state.config.tallerNombre
        )}</div>
        <div class="ticket-code">${escapeHtml(order.codigo)}</div>
        <div class="ticket-row"><strong>Fecha:</strong> ${formatDate(order.fechaIngreso)}</div>
        <div class="ticket-row"><strong>Cliente:</strong> ${escapeHtml(order.clienteNombre)}</div>
        <div class="ticket-row"><strong>WhatsApp:</strong> ${escapeHtml(order.clienteWhatsApp)}</div>
        <div class="ticket-row"><strong>Equipo:</strong> ${escapeHtml(order.tipoDispositivo)} — ${escapeHtml(
          order.modelo
        )}</div>
        <div class="ticket-row"><strong>Falla:</strong> ${escapeHtml(order.falla)}</div>
        ${
          order.observaciones
            ? `<div class="ticket-row"><strong>Obs:</strong> ${escapeHtml(order.observaciones)}</div>`
            : ''
        }
        ${
          order.costoTotal > 0 || order.anticipo > 0
            ? `<div class="ticket-row"><strong>Total:</strong> ${formatMoney(
                order.costoTotal
              )} | <strong>Anticipo:</strong> ${formatMoney(order.anticipo)} | <strong>Resta:</strong> ${formatMoney(
                resta
              )}</div>`
            : ''
        }
        <div class="ticket-policy">
          <strong>Política del taller:</strong> A partir de que se le notifique que el equipo está listo o sin reparación, cuenta con ${dias} días para recogerlo. Pasado ese plazo no nos hacemos responsables del dispositivo.
        </div>
      </div>
    `;
    window.print();
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    state.searchQuery = '';
    $('searchInput').value = '';
    $('clearSearchBtn').classList.add('hidden');

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    loadOrders();
  }

  // ================= EVENTOS =================
  function bindEvents() {
    // Login
    $('toggleLoginPin').addEventListener('click', () => {
      const inp = $('loginPin');
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });

    $('loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const pin = $('loginPin').value.trim();
      const remember = $('rememberDevice').checked;
      const btn = $('loginBtn');

      btn.disabled = true;
      btn.textContent = 'Verificando...';

      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin, remember }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'PIN incorrecto.');

        state.token = data.token;
        if (remember) {
          localStorage.setItem(TOKEN_KEY, data.token);
        } else {
          sessionStorage.setItem(TOKEN_KEY, data.token);
        }

        showToast('¡Bienvenido al sistema!', 'success');
        showApp();
        await loadOrders();
      } catch (err) {
        showToast(err.message, 'error');
        $('loginPin').select();
      } finally {
        btn.disabled = false;
        btn.textContent = 'Entrar al sistema';
      }
    });

    $('btnLogout').addEventListener('click', () => {
      clearSession();
      showToast('Sesión cerrada correctamente.', 'info');
      showLogin();
    });

    // Botones de nuevo equipo
    $('btnNewOrder').addEventListener('click', openNewOrderModal);
    $('emptyNewBtn').addEventListener('click', openNewOrderModal);

    // Buscador con debounce
    let searchTimer = null;
    $('searchInput').addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      $('clearSearchBtn').classList.toggle('hidden', !state.searchQuery.trim());
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => loadOrders(), 240);
    });

    $('clearSearchBtn').addEventListener('click', () => {
      state.searchQuery = '';
      $('searchInput').value = '';
      $('clearSearchBtn').classList.add('hidden');
      loadOrders();
    });

    // Pestañas y KPIs clickeables
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
    document.querySelectorAll('[data-jump-tab]').forEach((card) => {
      card.addEventListener('click', () => switchTab(card.dataset.jumpTab));
    });

    // Cerrar modales
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-overlay').forEach((overlay) => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) overlay.classList.add('hidden');
      });
    });

    // Cálculo en vivo de "Resta por pagar"
    $('fieldCostoTotal').addEventListener('input', updateFormResta);
    $('fieldAnticipo').addEventListener('input', updateFormResta);

    // Búsqueda automática de foto al escribir el modelo (si no han subido foto de cámara)
    $('fieldModelo').addEventListener('input', () => {
      if ($('fieldImagenTipo').value === 'camara') return;
      clearTimeout(autoPhotoTimer);
      const val = $('fieldModelo').value.trim();
      if (val.length >= 4) {
        autoPhotoTimer = setTimeout(() => fetchAutoPhoto(true), 850);
      }
    });

    $('btnFetchAutoPhoto').addEventListener('click', () => fetchAutoPhoto(false));
    $('fieldPhotoFile').addEventListener('change', (e) => handleCameraFile(e.target.files[0]));
    $('btnClearPhoto').addEventListener('click', () => setFormPhotoPreview('', 'ninguna'));

    // Guardar orden nueva o editada
    $('orderForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = $('editOrderId').value;
      const btn = $('btnSaveOrder');
      btn.disabled = true;

      const payload = {
        clienteNombre: $('fieldClienteNombre').value.trim(),
        clienteWhatsApp: $('fieldClienteWhatsApp').value.trim(),
        tipoDispositivo: $('fieldTipoDispositivo').value,
        modelo: $('fieldModelo').value.trim(),
        falla: $('fieldFalla').value.trim(),
        pinContrasena: $('fieldPinContrasena').value.trim(),
        observaciones: $('fieldObservaciones').value.trim(),
        imagenUrl: $('fieldImagenUrl').value.trim(),
        imagenTipo: $('fieldImagenTipo').value,
        costoTotal: Number($('fieldCostoTotal').value) || 0,
        anticipo: Number($('fieldAnticipo').value) || 0,
      };

      try {
        if (editId) {
          await apiFetch(`/api/orders/${editId}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          });
          closeModal('orderModal');
          showToast('Equipo actualizado correctamente.', 'success');
        } else {
          const data = await apiFetch('/api/orders', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
          closeModal('orderModal');
          state.lastCreatedOrder = data.order;
          $('generatedCodeText').textContent = data.order.codigo;
          $('generatedCodeSummary').textContent = `${data.order.clienteNombre} • ${data.order.tipoDispositivo} ${data.order.modelo}`;
          openModal('codeModal');
          showToast(`Orden ${data.order.codigo} registrada.`, 'success');
        }
        await loadOrders();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });

    // Acciones del modal de código recién generado
    $('btnCopyGeneratedCode').addEventListener('click', () => {
      if (!state.lastCreatedOrder) return;
      navigator.clipboard?.writeText(state.lastCreatedOrder.codigo);
      showToast(`Código ${state.lastCreatedOrder.codigo} copiado.`, 'success');
    });

    $('btnSendReceiptWa').addEventListener('click', () => {
      if (!state.lastCreatedOrder) return;
      const msg = buildWhatsAppMessage(state.lastCreatedOrder, 'comprobante');
      openWhatsAppMessage(state.lastCreatedOrder.clienteWhatsApp, msg);
    });

    $('btnPrintGeneratedTicket').addEventListener('click', () => {
      if (!state.lastCreatedOrder) return;
      printTicket(state.lastCreatedOrder);
    });

    // Delegación de eventos en las tarjetas de órdenes
    $('ordersGrid').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;

      const action = btn.dataset.action;
      if (action === 'copy-code') {
        const code = btn.dataset.code;
        navigator.clipboard?.writeText(code);
        showToast(`Código ${code} copiado al portapapeles.`, 'info');
        return;
      }

      const id = btn.dataset.id;
      const order = state.orders.find((o) => o._id === id);
      if (!order) return;

      if (action === 'toggle-pin') {
        if (state.revealedPins.has(id)) {
          state.revealedPins.delete(id);
        } else {
          state.revealedPins.add(id);
        }
        renderOrders();
      } else if (action === 'mark-listo') {
        openActionModal(order, 'listo');
      } else if (action === 'mark-sin-rep') {
        openActionModal(order, 'sin_reparacion');
      } else if (action === 'mark-entregado') {
        openActionModal(order, 'entregado');
      } else if (action === 'resend-wa') {
        const msg = buildWhatsAppMessage(order, 'recordatorio');
        openWhatsAppMessage(order.clienteWhatsApp, msg);
      } else if (action === 'send-receipt') {
        const msg = buildWhatsAppMessage(order, 'comprobante');
        openWhatsAppMessage(order.clienteWhatsApp, msg);
      } else if (action === 'print-ticket') {
        printTicket(order);
      } else if (action === 'edit') {
        openEditOrderModal(order);
      } else if (action === 'reopen') {
        try {
          await apiFetch(`/api/orders/${id}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ estado: 'en_reparacion' }),
          });
          showToast(`Orden ${order.codigo} regresada a reparación.`, 'info');
          await loadOrders();
        } catch (err) {
          showToast(err.message, 'error');
        }
      } else if (action === 'delete') {
        state.pendingDeleteId = id;
        $('deleteModalText').innerHTML = `¿Seguro que deseas eliminar la orden <strong>${escapeHtml(
          order.codigo
        )}</strong> (${escapeHtml(order.modelo)} de ${escapeHtml(
          order.clienteNombre
        )})? Esta acción no se puede deshacer.`;
        openModal('deleteModal');
      }
    });

    // Confirmar acción de estado (Listo / Sin reparación / Entregado)
    $('actionForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = $('actionOrderId').value;
      const targetStatus = $('actionTargetStatus').value;
      const btn = $('actionSubmitBtn');
      btn.disabled = true;

      const body = { estado: targetStatus };
      if (targetStatus === 'listo') {
        body.costoTotal = Number($('actionCostoTotal').value) || 0;
        body.anticipo = Number($('actionAnticipo').value) || 0;
        body.notaTecnica = $('actionNotaTecnica').value.trim();
      } else if (targetStatus === 'sin_reparacion') {
        body.notaTecnica = $('actionNotaTecnica').value.trim();
      } else if (targetStatus === 'entregado') {
        body.liquidarPago = $('actionLiquidarPago').checked;
      }

      try {
        const data = await apiFetch(`/api/orders/${id}/status`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
        const updated = data.order;
        closeModal('actionModal');

        if (targetStatus === 'listo') {
          showToast(`Orden ${updated.codigo} marcada como LISTA.`, 'success');
          const msg = buildWhatsAppMessage(updated, 'listo');
          openWhatsAppMessage(updated.clienteWhatsApp, msg);
        } else if (targetStatus === 'sin_reparacion') {
          showToast(`Orden ${updated.codigo} marcada SIN REPARACIÓN.`, 'warning');
          const msg = buildWhatsAppMessage(updated, 'sin_reparacion');
          openWhatsAppMessage(updated.clienteWhatsApp, msg);
        } else {
          showToast(`Equipo ${updated.codigo} marcado como ENTREGADO.`, 'success');
        }

        await loadOrders();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });

    // Confirmar eliminación
    $('confirmDeleteBtn').addEventListener('click', async () => {
      if (!state.pendingDeleteId) return;
      const btn = $('confirmDeleteBtn');
      btn.disabled = true;
      try {
        await apiFetch(`/api/orders/${state.pendingDeleteId}`, { method: 'DELETE' });
        closeModal('deleteModal');
        showToast('Registro eliminado.', 'info');
        await loadOrders();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        btn.disabled = false;
        state.pendingDeleteId = null;
      }
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
