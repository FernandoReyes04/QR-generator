(() => {
  'use strict';

  qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];

  const MAX_BYTES = { L: 2953, M: 2331, Q: 1663, H: 1273 };
  const HISTORY_KEY = 'qr_local_history_v1';
  const THEME_KEY = 'qr_local_theme_v1';
  const DEFAULT_PAGO_URL = 'https://fernandoreyes04.github.io/QR-generator/pago.html';

  const MX_BANKS = {
    '002': 'Banamex', '012': 'BBVA México', '014': 'Santander', '019': 'Banjercito',
    '021': 'HSBC', '030': 'BanBajío', '032': 'IXE', '036': 'Inbursa',
    '042': 'Mifel', '044': 'Scotiabank', '058': 'Banregio', '059': 'Invex',
    '060': 'Bansi', '062': 'Afirme', '072': 'Banorte', '106': 'Bank of America',
    '112': 'BMonex', '113': 'Ve por Más', '127': 'Banco Azteca', '128': 'Autofin',
    '130': 'Compartamos', '132': 'Multiva', '133': 'Actinver', '137': 'BanCoppel',
    '138': 'ABC Capital', '140': 'Consubanco', '141': 'Volkswagen Bank', '143': 'CIBanco',
    '145': 'Bbase', '156': 'Sabadell', '166': 'Banco del Bienestar', '638': 'Nu México',
    '646': 'STP', '659': 'Opciones Empresariales', '661': 'Alternativos',
    '689': 'Fondeadora', '706': 'Arcus', '710': 'NVIO', '722': 'Mercado Pago',
    '723': 'Cuenca', '728': 'Spin by OXXO', '734': 'Fincomún'
  };

  let activeType = 'maps';
  let bankMode = 'card';
  let bankManuallyEdited = false;
  let uploadedFileText = '';
  let uploadedFileName = '';
  let currentQr = null;
  let currentPayload = '';

  const $ = (id) => document.getElementById(id);

  // Theme
  const root = document.documentElement;
  const btnTheme = $('btn-theme');
  const iconMoon = $('icon-moon');
  const iconSun = $('icon-sun');

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    iconMoon.classList.toggle('hidden', theme === 'dark');
    iconSun.classList.toggle('hidden', theme !== 'dark');
    try { localStorage.setItem(THEME_KEY, theme); } catch {}
  }

  try {
    const savedTheme = localStorage.getItem(THEME_KEY);
    if (savedTheme === 'dark' || savedTheme === 'light') applyTheme(savedTheme);
  } catch {}

  btnTheme.addEventListener('click', () => {
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
  });

  // Tabs
  const pills = document.querySelectorAll('.pill');
  const panes = document.querySelectorAll('.pane');

  function switchType(type) {
    activeType = type;
    pills.forEach((p) => {
      const active = p.dataset.type === type;
      p.classList.toggle('active', active);
      p.setAttribute('aria-selected', String(active));
    });
    panes.forEach((pane) => {
      pane.classList.toggle('active', pane.id === `pane-${type}`);
    });
    updateQr();
  }

  pills.forEach((p) => p.addEventListener('click', () => switchType(p.dataset.type)));

  // Toast
  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
  }

  // Helpers
  function utf8ByteLength(str) {
    return new TextEncoder().encode(str).length;
  }

  function isWebUrl(str) {
    return /^https?:\/\/\S+$/i.test(str);
  }

  function escapeWifi(str) {
    return str.replace(/([\\;,:"])/g, '\\$1');
  }

  function formatIcalDate(dtValue) {
    if (!dtValue) return '';
    return dtValue.replace(/[-:]/g, '') + '00';
  }

  function validateClabe(digits) {
    if (!/^\d{18}$/.test(digits)) return false;
    const weights = [3, 7, 1];
    let sum = 0;
    for (let i = 0; i < 17; i++) {
      sum += (Number(digits[i]) * weights[i % 3]) % 10;
    }
    const check = (10 - (sum % 10)) % 10;
    return check === Number(digits[17]);
  }

  function getPagoBaseUrl() {
    if (window.location.protocol === 'https:' && window.location.hostname !== 'localhost') {
      return new URL('pago.html', window.location.href).href;
    }
    return DEFAULT_PAGO_URL;
  }

  function buildBankQueryParams() {
    const name = $('bank-name').value.trim();
    const clabe = $('bank-clabe').value.replace(/[^\d]/g, '');
    const bank = $('bank-inst').value.trim();
    const ref = $('bank-ref').value.trim();
    const amount = $('bank-amount').value.trim();

    const params = new URLSearchParams();
    if (name) params.set('n', name);
    if (clabe) params.set('c', clabe);
    if (bank) params.set('b', bank);
    if (ref) params.set('r', ref);
    if (amount) params.set('m', amount);
    return params;
  }

  function updateClabeUi() {
    const raw = $('bank-clabe').value.replace(/[^\d]/g, '');
    const statusEl = $('clabe-status');
    const detected = raw.length >= 3 ? (MX_BANKS[raw.slice(0, 3)] || '') : '';

    if (detected && !bankManuallyEdited) {
      $('bank-inst').value = detected;
    } else if (!raw && !bankManuallyEdited) {
      $('bank-inst').value = '';
    }

    if (!raw) {
      statusEl.className = 'clabe-status hidden';
      statusEl.textContent = '';
    } else if (raw.length === 18) {
      if (validateClabe(raw)) {
        statusEl.className = 'clabe-status valid';
        statusEl.textContent = detected ? `✓ CLABE válida · ${detected}` : '✓ CLABE válida (18 dígitos)';
      } else {
        statusEl.className = 'clabe-status invalid';
        statusEl.textContent = '⚠ Dígito verificador inválido — revisa los 18 dígitos de la CLABE';
      }
    } else if (raw.length === 16) {
      statusEl.className = 'clabe-status neutral';
      statusEl.textContent = 'Tarjeta de 16 dígitos';
    } else {
      statusEl.className = 'clabe-status neutral';
      statusEl.textContent = `${raw.length} dígitos (CLABE = 18 · Tarjeta = 16)`;
    }

    const previewBtn = $('btn-preview-card');
    const noteEl = $('bank-mode-note').querySelector('span');
    if (bankMode === 'card') {
      noteEl.innerHTML = 'Al escanear abre una tarjeta minimalista con botón de <strong>1 clic para copiar CLABE</strong> (requiere activar GitHub Pages).';
      previewBtn.classList.toggle('hidden', !raw);
    } else if (bankMode === 'text') {
      noteEl.innerHTML = 'Guarda Beneficiario, Banco y CLABE directo en el QR. <strong>100% offline</strong>, sin abrir navegador.';
      previewBtn.classList.add('hidden');
    } else {
      noteEl.innerHTML = 'Guarda <strong>únicamente los dígitos de la CLABE</strong> para lectura directa. 100% offline.';
      previewBtn.classList.add('hidden');
    }
  }

  // Builders for all 12 QR sources
  function buildPayload() {
    switch (activeType) {
      case 'maps': {
        const raw = $('maps-input').value.trim();
        if (!raw) return '';
        if (/^https?:\/\//i.test(raw)) return raw;
        const coords = raw.match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
        if (coords) return `https://www.google.com/maps?q=${coords[1]},${coords[2]}`;
        return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(raw)}`;
      }
      case 'bank': {
        const name = $('bank-name').value.trim();
        const clabe = $('bank-clabe').value.replace(/[^\d]/g, '');
        const bank = $('bank-inst').value.trim();
        const ref = $('bank-ref').value.trim();
        const amount = $('bank-amount').value.trim();

        if (!clabe && !name) return '';
        if (bankMode === 'clabe') return clabe;
        if (bankMode === 'card') {
          if (!clabe) return '';
          const params = buildBankQueryParams();
          return `${getPagoBaseUrl()}?${params.toString()}`;
        }
        const lines = [];
        if (name) lines.push(`Beneficiario: ${name}`);
        if (bank) lines.push(`Banco: ${bank}`);
        if (clabe) lines.push(`${clabe.length === 16 ? 'Tarjeta' : 'CLABE'}: ${clabe}`);
        if (ref) lines.push(`Concepto: ${ref}`);
        if (amount) lines.push(`Monto: $${amount} MXN`);
        return lines.join('\n');
      }
      case 'url': {
        const raw = $('url-input').value.trim();
        if (!raw) return '';
        if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(raw)) return raw;
        return `https://${raw}`;
      }
      case 'text':
        return $('text-input').value;
      case 'file':
        return uploadedFileText;
      case 'wifi': {
        const ssid = $('wifi-ssid').value.trim();
        if (!ssid) return '';
        const sec = $('wifi-sec').value;
        const pass = sec === 'nopass' ? '' : $('wifi-pass').value;
        const hidden = $('wifi-hidden').checked ? 'true' : 'false';
        return `WIFI:T:${sec};S:${escapeWifi(ssid)};P:${escapeWifi(pass)};H:${hidden};;`;
      }
      case 'vcard': {
        const first = $('vc-first').value.trim();
        const last = $('vc-last').value.trim();
        const phone = $('vc-phone').value.trim();
        const email = $('vc-email').value.trim();
        const org = $('vc-org').value.trim();
        const url = $('vc-url').value.trim();
        if (!first && !last && !phone && !email && !org) return '';
        const fn = [first, last].filter(Boolean).join(' ') || org || phone || email;
        const lines = ['BEGIN:VCARD', 'VERSION:3.0', `N:${last};${first};;;`, `FN:${fn}`];
        if (org) lines.push(`ORG:${org}`);
        if (phone) lines.push(`TEL;TYPE=CELL:${phone}`);
        if (email) lines.push(`EMAIL:${email}`);
        if (url) lines.push(`URL:${url}`);
        lines.push('END:VCARD');
        return lines.join('\n');
      }
      case 'whatsapp': {
        const digits = $('wa-phone').value.replace(/[^\d]/g, '');
        if (!digits) return '';
        const msg = $('wa-msg').value.trim();
        return msg ? `https://wa.me/${digits}?text=${encodeURIComponent(msg)}` : `https://wa.me/${digits}`;
      }
      case 'phone': {
        const clean = $('phone-input').value.replace(/[^\d+]/g, '');
        return clean ? `tel:${clean}` : '';
      }
      case 'sms': {
        const clean = $('sms-phone').value.replace(/[^\d+]/g, '');
        if (!clean) return '';
        const msg = $('sms-msg').value.trim();
        return `SMSTO:${clean}:${msg}`;
      }
      case 'email': {
        const to = $('mail-to').value.trim();
        if (!to) return '';
        const params = [];
        const subj = $('mail-subject').value.trim();
        const body = $('mail-body').value.trim();
        if (subj) params.push(`subject=${encodeURIComponent(subj)}`);
        if (body) params.push(`body=${encodeURIComponent(body)}`);
        return params.length ? `mailto:${to}?${params.join('&')}` : `mailto:${to}`;
      }
      case 'event': {
        const title = $('ev-title').value.trim();
        if (!title) return '';
        const start = formatIcalDate($('ev-start').value);
        const end = formatIcalDate($('ev-end').value);
        const loc = $('ev-location').value.trim();
        const lines = ['BEGIN:VEVENT', `SUMMARY:${title}`];
        if (start) lines.push(`DTSTART:${start}`);
        if (end) lines.push(`DTEND:${end}`);
        if (loc) lines.push(`LOCATION:${loc}`);
        lines.push('END:VEVENT');
        return lines.join('\n');
      }
      default:
        return '';
    }
  }

  // Contrast checker
  function hexToRgb(hex) {
    const c = hex.replace('#', '');
    return {
      r: parseInt(c.slice(0, 2), 16),
      g: parseInt(c.slice(2, 4), 16),
      b: parseInt(c.slice(4, 6), 16),
    };
  }

  function luminance({ r, g, b }) {
    const lin = (v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  }

  function checkContrast() {
    const fgL = luminance(hexToRgb($('opt-fg').value));
    const bgL = luminance(hexToRgb($('opt-bg').value));
    const ratio = (Math.max(fgL, bgL) + 0.05) / (Math.min(fgL, bgL) + 0.05);
    $('contrast-warning').classList.toggle('hidden', ratio >= 3.5 && fgL < bgL);
  }

  function updateCustomSummary() {
    const styleNames = { square: 'Clásico', rounded: 'Suave', dots: 'Puntos' };
    $('custom-summary').textContent = `${$('opt-size').value}px · ${$('opt-ecc').value} · ${styleNames[$('opt-style').value]}`;
  }

  // Detect finder patterns (7x7 corners) so they stay crisp for instant scanning
  function isFinderModule(r, c, count) {
    return (
      (r < 7 && c < 7) ||
      (r < 7 && c >= count - 7) ||
      (r >= count - 7 && c < 7)
    );
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();
  }

  function drawQrToCanvas(canvas, qr, sizePx, fgColor, bgColor, labelText, style) {
    const count = qr.getModuleCount();
    const quiet = 4;
    const total = count + quiet * 2;
    const mod = Math.floor(sizePx / total);
    const qrPx = mod * total;
    const pad = Math.floor((sizePx - qrPx) / 2);

    const hasLabel = Boolean(labelText && labelText.trim());
    const fontSize = Math.max(15, Math.round(sizePx * 0.038));
    const labelH = hasLabel ? Math.round(fontSize * 2.15) : 0;

    canvas.width = sizePx;
    canvas.height = sizePx + labelH;

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = fgColor;
    const offset = pad + quiet * mod;

    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (!qr.isDark(r, c)) continue;
        const x = offset + c * mod;
        const y = offset + r * mod;

        if (style === 'square' || isFinderModule(r, c, count)) {
          ctx.fillRect(x, y, mod, mod);
        } else if (style === 'rounded') {
          drawRoundedRect(ctx, x, y, mod, mod, mod * 0.34);
        } else if (style === 'dots') {
          ctx.beginPath();
          ctx.arc(x + mod / 2, y + mod / 2, mod * 0.43, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    if (hasLabel) {
      ctx.fillStyle = fgColor;
      ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText.trim(), sizePx / 2, sizePx + labelH * 0.36, sizePx * 0.9);
    }
  }

  function buildSvgString(qr, fgColor, bgColor, labelText, style) {
    const count = qr.getModuleCount();
    const quiet = 4;
    const total = count + quiet * 2;
    const scale = 10;
    const qrSize = total * scale;
    const hasLabel = Boolean(labelText && labelText.trim());
    const labelH = hasLabel ? Math.round(qrSize * 0.1) : 0;
    const totalH = qrSize + labelH;

    let shapes = '';
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (!qr.isDark(r, c)) continue;
        const x = (c + quiet) * scale;
        const y = (r + quiet) * scale;
        if (style === 'square' || isFinderModule(r, c, count)) {
          shapes += `<rect x="${x}" y="${y}" width="${scale}" height="${scale}"/>`;
        } else if (style === 'rounded') {
          shapes += `<rect x="${x}" y="${y}" width="${scale}" height="${scale}" rx="3.2" ry="3.2"/>`;
        } else if (style === 'dots') {
          shapes += `<circle cx="${x + scale / 2}" cy="${y + scale / 2}" r="4.3"/>`;
        }
      }
    }

    const esc = (labelText || '').trim().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const textEl = hasLabel
      ? `<text x="${qrSize / 2}" y="${qrSize + labelH * 0.42}" text-anchor="middle" dominant-baseline="middle" fill="${fgColor}" font-family="-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" font-weight="600" font-size="${Math.round(qrSize * 0.04)}">${esc}</text>`
      : '';

    return [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${qrSize} ${totalH}" width="${qrSize}" height="${totalH}">`,
      `<rect width="100%" height="100%" fill="${bgColor}"/>`,
      `<g fill="${fgColor}">${shapes}</g>`,
      textEl,
      `</svg>`,
    ].join('');
  }

  function setActionsEnabled(enabled) {
    $('btn-download-png').disabled = !enabled;
    $('btn-download-svg').disabled = !enabled;
    $('btn-copy-img').disabled = !enabled;
  }

  function updateQr() {
    const payload = buildPayload();
    const ecc = $('opt-ecc').value;
    const maxBytes = MAX_BYTES[ecc];
    const bytes = utf8ByteLength(payload);

    $('capacity-pill').textContent = `${bytes.toLocaleString('es-MX')} / ${maxBytes.toLocaleString('es-MX')} B`;
    $('encoded-preview').textContent = payload || '(Vacío)';
    $('btn-test-link').classList.toggle('hidden', !isWebUrl(payload));

    const errEl = $('qr-error');
    errEl.classList.add('hidden');
    errEl.textContent = '';

    if (!payload) {
      currentQr = null;
      currentPayload = '';
      $('qr-canvas').classList.add('hidden');
      $('qr-placeholder').classList.remove('hidden');
      setActionsEnabled(false);
      return;
    }

    if (bytes > maxBytes) {
      currentQr = null;
      currentPayload = '';
      $('qr-canvas').classList.add('hidden');
      $('qr-placeholder').classList.remove('hidden');
      errEl.textContent = `Excede el límite (${bytes} / ${maxBytes} bytes). Cambia la corrección de error a "L (7%)" o acorta el contenido.`;
      errEl.classList.remove('hidden');
      setActionsEnabled(false);
      return;
    }

    try {
      const qr = qrcode(0, ecc);
      qr.addData(payload, 'Byte');
      qr.make();
      currentQr = qr;
      currentPayload = payload;

      drawQrToCanvas(
        $('qr-canvas'),
        qr,
        640,
        $('opt-fg').value,
        $('opt-bg').value,
        $('opt-label').value,
        $('opt-style').value
      );

      $('qr-placeholder').classList.add('hidden');
      $('qr-canvas').classList.remove('hidden');
      setActionsEnabled(true);
    } catch {
      currentQr = null;
      currentPayload = '';
      $('qr-canvas').classList.add('hidden');
      $('qr-placeholder').classList.remove('hidden');
      errEl.textContent = 'No se pudo codificar este contenido.';
      errEl.classList.remove('hidden');
      setActionsEnabled(false);
    }
  }

  // Paste buttons
  async function pasteInto(inputEl) {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        inputEl.value = text.trim();
        updateQr();
        showToast('Pegado');
      }
    } catch {
      inputEl.focus();
      showToast('Usa Ctrl+V para pegar');
    }
  }

  $('btn-paste-maps').addEventListener('click', () => pasteInto($('maps-input')));
  $('btn-paste-url').addEventListener('click', () => pasteInto($('url-input')));
  $('btn-test-link').addEventListener('click', () => {
    if (isWebUrl(currentPayload)) window.open(currentPayload, '_blank', 'noopener,noreferrer');
  });

  // Bank mode segmented toggle & preview
  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      bankMode = btn.dataset.bankMode;
      document.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      updateClabeUi();
      updateQr();
    });
  });

  $('bank-inst').addEventListener('input', () => {
    bankManuallyEdited = Boolean($('bank-inst').value.trim());
  });

  $('bank-clabe').addEventListener('input', () => {
    updateClabeUi();
  });

  $('btn-preview-card').addEventListener('click', () => {
    const params = buildBankQueryParams();
    window.open(`pago.html?${params.toString()}`, '_blank', 'noopener,noreferrer');
  });

  // File dropzone
  const dropzone = $('dropzone');
  const fileInput = $('file-input');
  const fileStatus = $('file-status');

  function handleFile(file) {
    if (!file) return;
    const isBinary =
      file.type.startsWith('image/') ||
      file.type.startsWith('video/') ||
      file.type.startsWith('audio/') ||
      file.type === 'application/pdf' ||
      /\.(png|jpe?g|gif|webp|pdf|zip|rar|mp4|mp3|docx?|xlsx?|pptx?|exe)$/i.test(file.name);

    if (isBinary) {
      uploadedFileText = '';
      uploadedFileName = '';
      fileStatus.className = 'note note-error';
      fileStatus.textContent = `"${file.name}" es un archivo binario. Súbelo a Google Drive y pega su enlace en la opción "Enlace".`;
      updateQr();
      return;
    }

    if (file.size > 6000) {
      uploadedFileText = '';
      uploadedFileName = '';
      fileStatus.className = 'note note-error';
      fileStatus.textContent = `"${file.name}" excede el límite físico de un QR (~2.9 KB).`;
      updateQr();
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      let content = String(reader.result || '').trim();
      if (/\.url$/i.test(file.name)) {
        const m = content.match(/^URL=(.+)$/im);
        if (m) content = m[1].trim();
      }
      uploadedFileText = content;
      uploadedFileName = file.name;
      fileStatus.className = 'note';
      fileStatus.textContent = `Cargado: ${file.name} (${utf8ByteLength(content)} bytes)`;
      updateQr();
    };
    reader.readAsText(file, 'UTF-8');
  }

  dropzone.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    if (fileInput.files && fileInput.files[0]) {
      handleFile(fileInput.files[0]);
      fileInput.value = '';
    }
  });
  dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('dragover'); });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  });

  // Wire all form inputs
  document.querySelectorAll('input, textarea, select').forEach((el) => {
    if (el.type === 'file') return;
    el.addEventListener('input', () => {
      if (el.id === 'opt-fg') $('opt-fg-hex').textContent = el.value.toUpperCase();
      if (el.id === 'opt-bg') $('opt-bg-hex').textContent = el.value.toUpperCase();
      if (el.id === 'opt-fg' || el.id === 'opt-bg') checkContrast();
      updateCustomSummary();
      updateQr();
    });
    el.addEventListener('change', () => {
      updateCustomSummary();
      updateQr();
    });
  });

  // Export
  function makeFilename(ext) {
    const base = ($('opt-label').value.trim() || uploadedFileName.replace(/\.[^.]+$/, '') || `qr-${activeType}`)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    return `${base || 'codigo-qr'}.${ext}`;
  }

  $('btn-download-png').addEventListener('click', () => {
    if (!currentQr) return;
    const size = parseInt($('opt-size').value, 10) || 1024;
    const canvas = document.createElement('canvas');
    drawQrToCanvas(canvas, currentQr, size, $('opt-fg').value, $('opt-bg').value, $('opt-label').value, $('opt-style').value);

    const a = document.createElement('a');
    a.download = makeFilename('png');
    a.href = canvas.toDataURL('image/png');
    a.click();

    saveToHistory(currentPayload, $('opt-label').value.trim(), activeType);
    showToast('PNG descargado');
  });

  $('btn-download-svg').addEventListener('click', () => {
    if (!currentQr) return;
    const svg = buildSvgString(currentQr, $('opt-fg').value, $('opt-bg').value, $('opt-label').value, $('opt-style').value);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.download = makeFilename('svg');
    a.href = url;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    saveToHistory(currentPayload, $('opt-label').value.trim(), activeType);
    showToast('SVG descargado');
  });

  $('btn-copy-img').addEventListener('click', async () => {
    if (!currentQr) return;
    try {
      const size = parseInt($('opt-size').value, 10) || 1024;
      const canvas = document.createElement('canvas');
      drawQrToCanvas(canvas, currentQr, size, $('opt-fg').value, $('opt-bg').value, $('opt-label').value, $('opt-style').value);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      saveToHistory(currentPayload, $('opt-label').value.trim(), activeType);
      showToast('QR copiado');
    } catch {
      showToast('No se pudo copiar; usa Descargar PNG');
    }
  });

  // History
  function loadHistory() {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch { return []; }
  }

  function saveToHistory(payload, label, type) {
    if (!payload) return;
    try {
      const list = loadHistory().filter((item) => item.payload !== payload);
      list.unshift({
        payload,
        label,
        type: type || 'qr',
        date: new Date().toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }),
      });
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 20)));
      renderHistory();
    } catch {}
  }

  function renderHistory() {
    const list = loadHistory();
    const container = $('history-list');
    const clearBtn = $('btn-clear-history');
    $('history-count').textContent = `${list.length} ${list.length === 1 ? 'guardado' : 'guardados'}`;
    container.innerHTML = '';

    if (!list.length) {
      container.innerHTML = '<p class="hint" style="margin-top:0">Aún no has descargado ningún QR.</p>';
      clearBtn.classList.add('hidden');
      return;
    }

    clearBtn.classList.remove('hidden');
    list.forEach((item) => {
      const el = document.createElement('div');
      el.className = 'history-item';
      el.innerHTML = `
        <div class="history-top">
          <span>${(item.type || item.tab || 'QR').toUpperCase()}</span>
          <span>${item.date}</span>
        </div>
        <div class="history-val"></div>
      `;
      el.querySelector('.history-val').textContent = item.label ? `${item.label} — ${item.payload}` : item.payload;
      el.addEventListener('click', () => {
        $('opt-label').value = item.label || '';
        if (isWebUrl(item.payload)) {
          $('url-input').value = item.payload;
          switchType('url');
        } else {
          $('text-input').value = item.payload;
          switchType('text');
        }
        $('acc-preview').open = true;
        showToast('Cargado del historial');
      });
      container.appendChild(el);
    });
  }

  $('btn-clear-history').addEventListener('click', () => {
    try { localStorage.removeItem(HISTORY_KEY); } catch {}
    renderHistory();
    showToast('Historial limpio');
  });

  // Init
  updateClabeUi();
  checkContrast();
  updateCustomSummary();
  renderHistory();
  updateQr();
})();
