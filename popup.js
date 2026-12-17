document.addEventListener('DOMContentLoaded', async () => {
  const statusEl =
    document.getElementById('status') ||
    document.querySelector('.status, .badge');
  const resultsEl =
    document.getElementById('results') ||
    document.getElementById('result') ||
    document.querySelector('.results, .result-container, main');

  const deepScanContainer = document.createElement('div');
  deepScanContainer.className = 'deep-scan-panel';
  deepScanContainer.hidden = true;
  if (resultsEl) {
    resultsEl.insertAdjacentElement('afterend', deepScanContainer);
  }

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

  const renderDetectionCards = (detections, canvas, tabId, startIndex = 0) => {
    if (!resultsEl) return;
    if (startIndex === 0) {
      resultsEl.innerHTML = '';
    }
    for (let i = startIndex; i < detections.length; i++) {
      const item = detections[i];
      const thumbUrl = cropThumbnail(canvas, item.box);
      const card = buildResultCard(item.rawValue, thumbUrl, tabId);
      resultsEl.appendChild(card);
    }
  };

  const renderDeepScanPanel = ({ autoCompleted, canvas, collector, tabId }) => {
    deepScanContainer.innerHTML = '';
    deepScanContainer.hidden = false;

    const note = document.createElement('div');
    note.className = 'deep-scan-note';

    if (autoCompleted) {
      note.textContent = 'Auto deep scan (6×4) completed.';
      deepScanContainer.appendChild(note);
      return;
    }

    note.textContent = 'Missing a small QR code?';
    const deepScanBtn = document.createElement('button');
    deepScanBtn.type = 'button';
    deepScanBtn.className = 'deep-scan-btn';
    deepScanBtn.textContent = 'Deep scan (6×4)';

deepScanBtn.addEventListener('click', async () => {
      deepScanBtn.disabled = true;
      deepScanBtn.textContent = 'Scanning (6×4)...';
      setStatus('Deep scanning...', 'scanning');

      const prevCount = collector.results.length;
      try {
        await nextFrame();
        const added = runDeepScan(canvas, collector, true);

        if (added > 0) {
          renderDetectionCards(collector.results, canvas, tabId, prevCount);
          setStatus(`${collector.results.length} found (+${added})`, 'success');
          note.textContent = `Deep scan found ${added} more QR code(s).`;
        } else {
          setStatus(`${collector.results.length} found`, 'success');
          note.textContent = 'Deep scan complete. No additional QR codes found.';
        }
        deepScanBtn.textContent = 'Deep scan complete';
      } catch (err) {
        if (collector.results.length > prevCount) {
          renderDetectionCards(collector.results, canvas, tabId, prevCount);
        }
        setStatus(`${collector.results.length} found`, 'success');
        note.textContent =
          err && err.message ? err.message : 'Deep scan failed.';
        deepScanBtn.disabled = false;
        deepScanBtn.textContent = 'Retry deep scan (6×4)';
      }
    });

    deepScanContainer.appendChild(note);
    deepScanContainer.appendChild(deepScanBtn);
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

    const collector = createDetectionCollector();
    await detectStandardQRCodes(canvas, ctx, collector);

    let autoDeepScanned = false;

    // 1つも検出できなかった場合のみ、自動で6×4再スキャンを実施
    if (collector.results.length === 0) {
      autoDeepScanned = true;
      setStatus('Deep scanning (6×4)...', 'scanning');
      await nextFrame();
      runDeepScan(canvas, collector, false);
    }

    if (collector.results.length === 0) {
      setStatus('0 found', 'empty');
      renderMessage(
        'No QR codes found on the visible screen (including 6×4 deep scan).'
      );
      deepScanContainer.hidden = true;
      return;
    }

    setStatus(`${collector.results.length} found`, 'success');
    renderDetectionCards(collector.results, canvas, tab.id, 0);
    renderDeepScanPanel({
      autoCompleted: autoDeepScanned,
      canvas,
      collector,
      tabId: tab.id,
    });
  } catch (err) {
    deepScanContainer.hidden = true;
    setStatus('Error', 'error');
    renderMessage(
      err && err.message
        ? err.message
        : 'Unable to capture this page. Try a standard https:// page.',
      true
    );
  }
});

function nextFrame() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load captured tab image.'));
    img.src = src;
  });
}

function createDetectionCollector(initial = []) {
  const results = [];

  const addDetection = (rawValue, box) => {
    if (!rawValue) return false;
    const normalizedBox =
      box && box.width > 0 && box.height > 0 ? box : null;

    const isDuplicate = results.some((existing) => {
      if (existing.rawValue !== rawValue) return false;
      if (!existing.box || !normalizedBox) return true;

      const cx = normalizedBox.x + normalizedBox.width / 2;
      const cy = normalizedBox.y + normalizedBox.height / 2;
      const ecx = existing.box.x + existing.box.width / 2;
      const ecy = existing.box.y + existing.box.height / 2;
      const threshold =
        Math.max(
          normalizedBox.width,
          normalizedBox.height,
          existing.box.width,
          existing.box.height
        ) * 0.6;
      return Math.hypot(cx - ecx, cy - ecy) < threshold;
    });

    if (!isDuplicate) {
      results.push({ rawValue, box: normalizedBox });
      return true;
    }
    return false;
  };

  initial.forEach((item) => addDetection(item.rawValue, item.box));
  return { results, addDetection };
}

function createGridTileCoords(width, height, cols, rows, overlap) {
  const tileW = Math.ceil(width / (cols - (cols - 1) * overlap));
  const tileH = Math.ceil(height / (rows - (rows - 1) * overlap));
  const stepX = Math.floor(tileW * (1 - overlap));
  const stepY = Math.floor(tileH * (1 - overlap));
  const maxSx = Math.max(0, width - tileW);
  const maxSy = Math.max(0, height - tileH);

  const coords = [];
  const seen = new Set();
  const pushCoord = (sx, sy) => {
    const x = Math.min(Math.max(0, Math.round(sx)), maxSx);
    const y = Math.min(Math.max(0, Math.round(sy)), maxSy);
    const key = `${x},${y}`;
    if (!seen.has(key)) {
      seen.add(key);
      coords.push({ x, y });
    }
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      pushCoord(c * stepX, r * stepY);
    }
  }

  return { tileW, tileH, stepX, stepY, coords };
}

function createOffsetTileCoords(width, height, baseGrid) {
  const { tileW, tileH, stepX, stepY } = baseGrid;
  const maxSx = Math.max(0, width - tileW);
  const maxSy = Math.max(0, height - tileH);
  const seen = new Set(baseGrid.coords.map((p) => `${p.x},${p.y}`));

  const coords = [];
  const pushCoord = (sx, sy) => {
    const x = Math.min(Math.max(0, Math.round(sx)), maxSx);
    const y = Math.min(Math.max(0, Math.round(sy)), maxSy);
    const key = `${x},${y}`;
    if (!seen.has(key)) {
      seen.add(key);
      coords.push({ x, y });
    }
  };

  // Xだけ stepX / 2 ずらした 2×2（4枚）: 上端・下端を含む縦の継ぎ目をカバー
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 2; c++) {
      pushCoord((c + 0.5) * stepX, r * stepY);
    }
  }

  // Yだけ stepY / 2 ずらした 3×1（3枚）: 左端・右端を含む横の継ぎ目をカバー
  for (let c = 0; c < 3; c++) {
    pushCoord(c * stepX, 0.5 * stepY);
  }

  return { tileW, tileH, coords };
}

function scanTiles(
  sourceCanvas,
  tileW,
  tileH,
  coords,
  inversionAttempts,
  addDetection
) {
  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = tileW;
  tileCanvas.height = tileH;
  const tileCtx = tileCanvas.getContext('2d', { willReadFrequently: true });

  for (const { x: sx, y: sy } of coords) {
    const sw = Math.min(tileW, sourceCanvas.width - sx);
    const sh = Math.min(tileH, sourceCanvas.height - sy);
    if (sw <= 0 || sh <= 0) continue;

    tileCtx.clearRect(0, 0, tileW, tileH);
    tileCtx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

    const hit = scanCanvasWithJsQR(
      tileCanvas,
      tileCtx,
      inversionAttempts,
      sw,
      sh
    );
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

async function detectStandardQRCodes(canvas, ctx, collector) {
  // 1. Native BarcodeDetector (if supported)
  if ('BarcodeDetector' in window) {
    try {
      const detector = new BarcodeDetector({ formats: ['qr_code'] });
      const barcodes = await detector.detect(canvas);
      if (barcodes && barcodes.length > 0) {
        barcodes.forEach((b) => {
          collector.addDetection(
            b.rawValue,
            b.boundingBox
              ? {
                  x: b.boundingBox.x,
                  y: b.boundingBox.y,
                  width: b.boundingBox.width,
                  height: b.boundingBox.height,
                }
              : null
          );
        });
        if (collector.results.length > 0) {
          return;
        }
      }
    } catch (_) {
      // Fall through to jsQR
    }
  }

  // 2. Multi-scale + 3x2 + 7 offset tiles with jsQR
  if (typeof jsQR !== 'function') {
    return;
  }

  const baseGrid3x2 = createGridTileCoords(
    canvas.width,
    canvas.height,
    3,
    2,
    0.25
  );
  const offsetGrid7 = createOffsetTileCoords(
    canvas.width,
    canvas.height,
    baseGrid3x2
  );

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
        collector.addDetection(hit.rawValue, {
          x: hit.box.x / scale,
          y: hit.box.y / scale,
          width: hit.box.width / scale,
          height: hit.box.height / scale,
        });
      }
    }

    // Pass B: Overlapping 3x2 grid tiles (6 tiles)
    scanTiles(
      canvas,
      baseGrid3x2.tileW,
      baseGrid3x2.tileH,
      baseGrid3x2.coords,
      inversionAttempts,
      collector.addDetection
    );

    // Pass B-offset: Shifted 2x2 (X + stepX/2) + 3x1 (Y + stepY/2) (7 tiles)
    scanTiles(
      canvas,
      offsetGrid7.tileW,
      offsetGrid7.tileH,
      offsetGrid7.coords,
      inversionAttempts,
      collector.addDetection
    );

    // Pass C: Original full resolution fallback
    if (collector.results.length === 0) {
      const hit = scanCanvasWithJsQR(canvas, ctx, inversionAttempts);
      if (hit) {
        collector.addDetection(hit.rawValue, hit.box);
      }
    }
  };

  // Normal dark-on-light QR codes first (fast)
  runScanPass('dontInvert');

  // If nothing found, try inverted light-on-dark QR codes (dark mode)
  if (collector.results.length === 0) {
    runScanPass('onlyInvert');
  }
}

function runDeepScan(canvas, collector, scanBothInversions = false) {
  if (typeof jsQR !== 'function') {
    return 0;
  }

  const beforeCount = collector.results.length;
  const grid6x4 = createGridTileCoords(
    canvas.width,
    canvas.height,
    6,
    4,
    0.25
  );

  // Normal dark-on-light QR codes in 6x4 tiles
  scanTiles(
    canvas,
    grid6x4.tileW,
    grid6x4.tileH,
    grid6x4.coords,
    'dontInvert',
    collector.addDetection
  );

  // Inverted QR codes: run always on manual deep scan, or if still 0 found on auto fallback
  if (scanBothInversions || collector.results.length === 0) {
    scanTiles(
      canvas,
      grid6x4.tileW,
      grid6x4.tileH,
      grid6x4.coords,
      'onlyInvert',
      collector.addDetection
    );
  }

  return collector.results.length - beforeCount;
}

function scanCanvasWithJsQR(
  canvas,
  ctx,
  inversionAttempts,
  width = canvas.width,
  height = canvas.height
) {
  const imageData = ctx.getImageData(0, 0, width, height);
  const useManualInvert = inversionAttempts === 'onlyInvert';

  if (useManualInvert) {
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 255 - data[i];
      data[i + 1] = 255 - data[i + 1];
      data[i + 2] = 255 - data[i + 2];
    }
  }

  const code = jsQR(imageData.data, width, height, {
    inversionAttempts: useManualInvert ? 'dontInvert' : inversionAttempts,
  });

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