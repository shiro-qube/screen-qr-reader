document.addEventListener('DOMContentLoaded', async () => {
  const statusEl =
    document.getElementById('status') ||
    document.querySelector('.status, .badge');
  const resultsEl =
    document.getElementById('results') ||
    document.getElementById('result') ||
    document.querySelector('.results, .result-container, main');

  const setStatus = (text, state = '') => {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.dataset.state = state;
  };

  const renderMessage = (text, isError = false) => {
    if (!resultsEl) return;
    resultsEl.innerHTML = '';
    const msg = document.createElement('div');
    msg.className = isError ? 'message error' : 'message';
    msg.textContent = text;
    resultsEl.appendChild(msg);
  };

  try {
    setStatus('Scanning...', 'scanning');

    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });

    if (!tab || !tab.id) {
      setStatus('Error', 'error');
      renderMessage('No active tab found.', true);
      return;
    }

    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
      format: 'png',
    });

    const img = await loadImage(dataUrl);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);

    const detections = await detectQRCodes(canvas, ctx);

    if (detections.length === 0) {
      setStatus('0 found', 'empty');
      renderMessage('No QR codes found on the visible screen.');
      return;
    }

    setStatus(`${detections.length} found`, 'success');
    resultsEl.innerHTML = '';

    detections.forEach((item) => {
      const thumbUrl = cropThumbnail(canvas, item.box);
      const card = buildResultCard(item.rawValue, thumbUrl, tab.id);
      resultsEl.appendChild(card);
    });
  } catch (err) {
    setStatus('Error', 'error');
    renderMessage(
      err && err.message
        ? err.message
        : 'Unable to capture this page. Try a standard https:// page.',
      true
    );
  }
});

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load captured tab image.'));
    img.src = src;
  });
}

async function detectQRCodes(canvas, ctx) {
  // 1. Native BarcodeDetector (if supported)
  if ('BarcodeDetector' in window) {
    try {
      const detector = new BarcodeDetector({ formats: ['qr_code'] });
      const barcodes = await detector.detect(canvas);
      if (barcodes && barcodes.length > 0) {
        return barcodes.map((b) => ({
          rawValue: b.rawValue,
          box: b.boundingBox
            ? {
                x: b.boundingBox.x,
                y: b.boundingBox.y,
                width: b.boundingBox.width,
                height: b.boundingBox.height,
              }
            : null,
        }));
      }
    } catch (_) {
      // Fall through to jsQR
    }
  }

  // 2. Multi-scale + Tiled scan with jsQR
  if (typeof jsQR !== 'function') {
    return [];
  }

  const results = [];
  const addDetection = (rawValue, box) => {
    if (!rawValue) return;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const threshold = Math.max(box.width, box.height) * 0.6;

    const isDuplicate = results.some((existing) => {
      if (existing.rawValue !== rawValue) return false;
      const ecx = existing.box.x + existing.box.width / 2;
      const ecy = existing.box.y + existing.box.height / 2;
      return Math.hypot(cx - ecx, cy - ecy) < threshold;
    });

    if (!isDuplicate) {
      results.push({ rawValue, box });
    }
  };

  const runScanPass = (inversionAttempts) => {
    // Pass A: Downscaled full-screen scans (fixes HiDPI / large QR failure)
    const targetWidths = [1200, 800, 500];
    for (const targetW of targetWidths) {
      if (canvas.width <= targetW) continue;
      const scale = targetW / canvas.width;
      const w = Math.round(canvas.width * scale);
      const h = Math.round(canvas.height * scale);

      const tmp = document.createElement('canvas');
      tmp.width = w;
      tmp.height = h;
      const tctx = tmp.getContext('2d', { willReadFrequently: true });
      tctx.imageSmoothingEnabled = true;
      tctx.imageSmoothingQuality = 'high';
      tctx.drawImage(canvas, 0, 0, w, h);

      const hit = scanCanvasWithJsQR(tmp, tctx, inversionAttempts);
      if (hit) {
        addDetection(hit.rawValue, {
          x: hit.box.x / scale,
          y: hit.box.y / scale,
          width: hit.box.width / scale,
          height: hit.box.height / scale,
        });
      }
    }

    // Pass B: Overlapping 3x2 grid tiles (isolates QR from surrounding UI noise & finds multiple QRs)
    const cols = 3;
    const rows = 2;
    const overlap = 0.25;
    const tileW = Math.ceil(canvas.width / (cols - (cols - 1) * overlap));
    const tileH = Math.ceil(canvas.height / (rows - (rows - 1) * overlap));
    const stepX = Math.floor(tileW * (1 - overlap));
    const stepY = Math.floor(tileH * (1 - overlap));

    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = tileW;
    tileCanvas.height = tileH;
    const tileCtx = tileCanvas.getContext('2d', { willReadFrequently: true });

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const sx = Math.min(c * stepX, Math.max(0, canvas.width - tileW));
        const sy = Math.min(r * stepY, Math.max(0, canvas.height - tileH));
        const sw = Math.min(tileW, canvas.width - sx);
        const sh = Math.min(tileH, canvas.height - sy);

        tileCtx.clearRect(0, 0, tileW, tileH);
        tileCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);

        const hit = scanCanvasWithJsQR(tileCanvas, tileCtx, inversionAttempts, sw, sh);
        if (hit) {
          addDetection(hit.rawValue, {
            x: sx + hit.box.x,
            y: sy + hit.box.y,
            width: hit.box.width,
            height: hit.box.height,
          });
        }
      }
    }

    // Pass C: Original full resolution fallback
    if (results.length === 0) {
      const hit = scanCanvasWithJsQR(canvas, ctx, inversionAttempts);
      if (hit) {
        addDetection(hit.rawValue, hit.box);
      }
    }
  };

  // Normal dark-on-light QR codes first (fast)
  runScanPass('dontInvert');

  // If nothing found, try inverted light-on-dark QR codes (dark mode)
  if (results.length === 0) {
    runScanPass('onlyInvert');
  }

  return results;
}

function scanCanvasWithJsQR(canvas, ctx, inversionAttempts, width = canvas.width, height = canvas.height) {
  const imageData = ctx.getImageData(0, 0, width, height);
  const code = jsQR(imageData.data, width, height, { inversionAttempts });

  if (!code || !code.data) return null;

  const loc = code.location;
  const xs = [
    loc.topLeftCorner.x,
    loc.topRightCorner.x,
    loc.bottomRightCorner.x,
    loc.bottomLeftCorner.x,
  ];
  const ys = [
    loc.topLeftCorner.y,
    loc.topRightCorner.y,
    loc.bottomRightCorner.y,
    loc.bottomLeftCorner.y,
  ];
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);

  return {
    rawValue: code.data,
    box: {
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
    },
  };
}

function cropThumbnail(sourceCanvas, box) {
  if (!box || box.width <= 0 || box.height <= 0) return null;

  const pad = Math.max(box.width, box.height) * 0.12;
  const sx = Math.max(0, Math.floor(box.x - pad));
  const sy = Math.max(0, Math.floor(box.y - pad));
  const sw = Math.min(sourceCanvas.width - sx, Math.ceil(box.width + pad * 2));
  const sh = Math.min(sourceCanvas.height - sy, Math.ceil(box.height + pad * 2));

  if (sw <= 0 || sh <= 0) return null;

  const thumb = document.createElement('canvas');
  thumb.width = 72;
  thumb.height = 72;
  const tctx = thumb.getContext('2d');
  tctx.imageSmoothingEnabled = false;
  tctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, 72, 72);
  return thumb.toDataURL('image/png');
}

function parseSafeHttpUrl(text) {
  try {
    const url = new URL(text.trim());
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      return url;
    }
  } catch (_) {}
  return null;
}

function buildResultCard(rawValue, thumbUrl, currentTabId) {
  const card = document.createElement('div');
  card.className = 'qr-card';

  const top = document.createElement('div');
  top.className = 'qr-card-top';

  if (thumbUrl) {
    const img = document.createElement('img');
    img.className = 'qr-thumb';
    img.src = thumbUrl;
    img.alt = 'QR';
    top.appendChild(img);
  }

  const content = document.createElement('div');
  content.className = 'qr-content';

  const safeUrl = parseSafeHttpUrl(rawValue);
  if (safeUrl) {
    const domain = document.createElement('div');
    domain.className = 'qr-domain';
    domain.textContent = safeUrl.hostname;

    const full = document.createElement('div');
    full.className = 'qr-url';
    full.textContent = safeUrl.href;

    content.appendChild(domain);
    content.appendChild(full);
  } else {
    const plain = document.createElement('div');
    plain.className = 'qr-text';
    plain.textContent = rawValue;
    content.appendChild(plain);
  }

  top.appendChild(content);
  card.appendChild(top);

  const actions = document.createElement('div');
  actions.className = 'qr-actions';

  if (safeUrl) {
    const openNewBtn = document.createElement('button');
    openNewBtn.className = 'btn btn-primary';
    openNewBtn.textContent = 'Open in new tab';
    openNewBtn.addEventListener('click', () => {
      chrome.tabs.create({ url: safeUrl.href });
    });

    const openCurBtn = document.createElement('button');
    openCurBtn.className = 'btn';
    openCurBtn.textContent = 'Current tab';
    openCurBtn.addEventListener('click', () => {
      chrome.tabs.update(currentTabId, { url: safeUrl.href });
      window.close();
    });

    actions.appendChild(openNewBtn);
    actions.appendChild(openCurBtn);
  }

  const copyBtn = document.createElement('button');
  copyBtn.className = 'btn';
  copyBtn.textContent = 'Copy';
  copyBtn.addEventListener('click', async () => {
    await navigator.clipboard.writeText(rawValue);
    copyBtn.textContent = 'Copied!';
    setTimeout(() => {
      copyBtn.textContent = 'Copy';
    }, 1200);
  });

  actions.appendChild(copyBtn);
  card.appendChild(actions);

  return card;
}