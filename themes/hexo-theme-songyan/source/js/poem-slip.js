/**
 * 「松烟」题笺分享 (poem-slip.js)
 * 严格遵从：
 * 1. 原生 JavaScript，无任何框架与 CDN 依赖
 * 2. DOMContentLoaded 后初始化；页面无题笺入口时静默退出
 * 3. 只取词页既有内容（词牌、题注、词句、印面、水印），不复制硬编码文本
 * 4. 句读不落任何黑点：词句间以留白相隔（自然断句）；阕间空出一列留白；
 *    全笺无「过片」与现代标点，四周无框，仅以乌丝栏淡线分列
 * 5. 360×540 竖排走势（1:1.5）：词牌题注居右竖写，词句顶对齐，
 *    作者日期两列收尾，款印落左下角，笺底保留主题水印
 * 6. 导出为原生 Canvas 2× 高清 PNG，与 .poem-slip 同一套比例系数与颜色令牌
 */

document.addEventListener('DOMContentLoaded', () => {
  initPoemSlip();
});

/**
 * 浮层开关：打开即取词成笺；Esc / 遮罩 / [ 阖卷 ] 皆可关闭
 * 入口为落款旁的 .share-trigger（span），兼容 Enter / Space 键盘触发
 */
function initPoemSlip() {
  const openers = document.querySelectorAll('[data-poem-slip-open]');
  const overlay = document.querySelector('[data-poem-slip]');

  if (!openers.length || !overlay) return;
  // Partial 位于文章内部；浮层须置于 body，避免随 main 一起被 inert 禁用。
  document.body.appendChild(overlay);

  const cols = overlay.querySelector('[data-poem-slip-cols]');
  const status = overlay.querySelector('[data-poem-slip-status]');
  const saveBtn = overlay.querySelector('[data-poem-slip-save]');
  const closeBtn = overlay.querySelector('[data-poem-slip-close]');
  let lastFocused = null;
  const background = document.querySelectorAll('body > header, body > main, body > footer, body > .skip-link');
  const originalInert = new Map();

  function checkPreviewFit() {
    const overflow = cols.scrollWidth > cols.clientWidth + 1 || cols.scrollHeight > cols.clientHeight + 1;
    cols.dataset.overflow = String(overflow);
    if (overflow) status.textContent = overlay.dataset.overflowNotice;
  }

  function open() {
    lastFocused = document.activeElement;
    renderPoemSlip(cols);
    status.textContent = '';
    overlay.classList.add('is-open');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.classList.add('poem-slip-open');
    background.forEach(element => {
      originalInert.set(element, element.inert);
      element.inert = true;
    });
    closeBtn.focus();
    requestAnimationFrame(checkPreviewFit);
    document.fonts.ready.then(() => {
      if (overlay.classList.contains('is-open')) checkPreviewFit();
    });
  }

  function close() {
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('poem-slip-open');
    background.forEach(element => { element.inert = originalInert.get(element) || false; });
    originalInert.clear();
    if (lastFocused && lastFocused.focus) lastFocused.focus();
  }

  Array.prototype.forEach.call(openers, (opener) => {
    opener.hidden = false;
    opener.addEventListener('click', open);
    opener.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
        event.preventDefault();
        open();
      }
    });
  });
  closeBtn.addEventListener('click', close);

  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) close();
  });

  document.addEventListener('keydown', (event) => {
    if (!overlay.classList.contains('is-open')) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'Tab') {
      const buttons = Array.from(overlay.querySelectorAll('button:not(:disabled), a[href], [tabindex="0"]'));
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && (document.activeElement === first || !overlay.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !overlay.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  window.addEventListener('resize', () => {
    if (!overlay.classList.contains('is-open')) return;
    status.textContent = '';
    renderPoemSlip(cols);
    checkPreviewFit();
  });
  saveBtn.addEventListener('click', async () => {
    saveBtn.disabled = true;
    await exportPoemSlip(status);
    saveBtn.disabled = false;
  });
}

/**
 * 取词：词牌 / 题注 / 词句 / 署名日期 / 水印，皆来自词页既有内容
 */
function collectPoemSlipData() {
  const badge = document.querySelector('.post-ci__cipai-badge');
  const title = document.querySelector('.post-title');
  const watermark = document.querySelector('.poem-slip__watermark');
  const authorEl = document.querySelector('.post-signature__author');
  const dateEl = document.querySelector('.post-signature__mark time, .post-signature__meta time, .reading-mast__meta time');
  const body = document.querySelector('[data-ci-body]');
  const vertical = body.classList.contains('post-ci__body--vertical') && matchMedia('(min-width: 1024px)').matches;
  const horizontal = !vertical;
  const lineEls = body.querySelectorAll(horizontal
    ? '.post-ci__verses:not(.post-ci__verses--vertical) > p'
    : '.post-ci__verses:not(.post-ci__verses--horizontal) > p');

  const titleText = title ? title.textContent.trim() : '';
  const sepIndex = titleText.indexOf('·');
  const cipaiText = badge ? badge.textContent.replace(/^词牌\s*·\s*/, '').trim() : '';

  // 上阕 / 下阕之界：沿用词页已标注的 --lower-stanza 起句
  let lowerIndex = -1;
  Array.prototype.forEach.call(lineEls, (el, i) => {
    if (lowerIndex < 0 && (el.classList.contains('post-ci__line--lower-stanza') || el.hasAttribute('data-stanza-start'))) lowerIndex = i;
  });

  return {
    cipai: cipaiText,
    tizhu: sepIndex > -1 ? titleText.slice(sepIndex + 1).trim() : (titleText !== cipaiText ? titleText : ''),
    horizontal,
    lines: Array.from(lineEls, el => cleanCiLine(el, horizontal)),
    lowerIndex: lowerIndex,
    author: authorEl ? authorEl.textContent.trim() : '',
    date: dateEl ? dateEl.textContent.trim() : '',
    watermark: watermark ? watermark.textContent.trim() : ''
  };
}

/**
 * 词句清洗：只取汉字文本，现代标点化为分句边界，返回词句数组（如「露下碧梧冷」「风引画檐铃」）
 */
function cleanCiLine(lineEl, horizontal) {
  const copy = lineEl.cloneNode(true);
  copy.querySelectorAll('rt, rp').forEach(node => node.remove());
  if (horizontal) return [copy.textContent.trim()];
  const text = copy.textContent.replace(/\s+/g, '');
  return text.split(/[，。、；：？！,.;:?!]+/).filter(Boolean);
}

/**
 * 竖排成笺：右起 词牌 → 题注（低一格）→ 词句顶对齐（阕间空一列）
 * → 署名与日期两列；款印另落左下角
 */
function renderPoemSlip(cols) {
  const data = collectPoemSlipData();
  const slip = cols.closest('.poem-slip');
  slip.classList.toggle('poem-slip--horizontal', data.horizontal);
  const sign = slip ? slip.querySelector('[data-poem-slip-sign]') : null;
  const signAuthor = slip ? slip.querySelector('[data-poem-slip-author]') : null;
  const signDate = slip ? slip.querySelector('[data-poem-slip-date]') : null;

  if (sign) sign.remove();
  if (slip) slip.querySelectorAll('.poem-slip__sealcol').forEach(node => node.remove());
  while (cols.firstChild) cols.removeChild(cols.firstChild);

  if (data.cipai) cols.appendChild(slipClauseColumn('poem-slip__cipai', [data.cipai]));
  if (data.tizhu) cols.appendChild(slipClauseColumn('poem-slip__tizhu', [data.tizhu]));

  Array.prototype.forEach.call(data.lines, (clauses, i) => {
    if (!clauses.length) return;
    if (i === data.lowerIndex && i > 0) cols.appendChild(slipBlank());
    cols.appendChild(slipClauseColumn('poem-slip__line', clauses));
  });

  const seal = buildSlipSeal();
  if (seal) {
    const sigCol = document.createElement('p');
    sigCol.className = 'poem-slip__sealcol';
    sigCol.appendChild(seal);
    slip.appendChild(sigCol);
  }

  if (sign && signAuthor && signDate) {
    signAuthor.textContent = data.author || '';
    signDate.textContent = data.date || '';
    sign.hidden = !(data.author || data.date);
    cols.appendChild(sign);
  }
}

/**
 * 单列：分句各成一节，节间只留呼吸，不落标点
 */
function slipClauseColumn(className, clauses) {
  const column = document.createElement('p');
  column.className = className;

  clauses.forEach((segment) => {
    if (!segment) return;
    const clause = document.createElement('span');
    clause.className = 'poem-slip__clause';
    clause.textContent = segment;
    column.appendChild(clause);
  });

  return column;
}

/**
 * 阕间空列：与词句列等宽的一片自然留白
 */
function slipBlank() {
  const blank = document.createElement('div');
  blank.className = 'poem-slip__blank';
  blank.setAttribute('aria-hidden', 'true');
  return blank;
}

/**
 * 印：克隆词页既有篆印（朱文双框与印文一并入笺）
 * 克隆体与原件同页共存，mask id 须另起一名，免与原件抢引用
 */
function buildSlipSeal() {
  const source = document.querySelector('.post-signature .seal--signature svg');
  if (!source) return null;

  const svg = source.cloneNode(true);
  const mask = svg.querySelector('mask[id]');
  if (mask) {
    const newId = mask.id + '-slip';
    mask.id = newId;
    Array.prototype.forEach.call(svg.querySelectorAll('[mask]'), (el) => {
      el.setAttribute('mask', 'url(#' + newId + ')');
    });
  }

  const wrap = document.createElement('span');
  wrap.className = 'poem-slip__seal';
  wrap.setAttribute('aria-hidden', 'true');
  wrap.appendChild(svg);
  return wrap;
}

/**
 * 印：把词页既有印章 SVG 序列化为位图，供 Canvas 落盘
 * 脱离文档后 var(--seal-color) 不再解析，须先内联为实际颜色
 */
function loadSlipSealImage() {
  const source = document.querySelector('.post-signature .seal--signature svg');
  if (!source) return Promise.resolve(null);

  const color = getComputedStyle(document.documentElement).getPropertyValue('--seal-color').trim();
  const svg = source.cloneNode(true);
  svg.setAttribute('width', '100');
  svg.setAttribute('height', '100');

  const markup = new XMLSerializer().serializeToString(svg).replace(/var\(--seal-color\)/g, color);
  const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup);

  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

/**
 * 导出：原生 Canvas 2× PNG 落盘；未能导出时留字提示
 */
async function exportPoemSlip(status) {
  try {
    await document.fonts.ready;
    const data = collectPoemSlipData();
    const canvas = await (data.horizontal ? drawHorizontalPoemSlip(data) : drawPoemSlip(data));

    if (typeof canvas.toBlob !== 'function') throw new Error('canvas.toBlob unavailable');

    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) {
      status.textContent = '此笺未能落盘，可长按或右键诗笺留存';
      return;
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = (data.cipai || '松烟') + '-诗笺.png';

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 2000);

    status.textContent = '诗笺已落 · ' + link.download;
  } catch (err) {
    status.textContent = err instanceof RangeError
      ? document.querySelector('[data-poem-slip]').dataset.overflowNotice
      : '此笺未能落盘，可长按或右键诗笺留存';
  }
}

// 横笺依原文行序横写，作者、日期右对齐，印章在旁。
async function drawHorizontalPoemSlip(data) {
  const width = 540;
  const inset = 42;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const style = getComputedStyle(document.documentElement);
  const token = name => style.getPropertyValue(name).trim();
  const titleFont = getComputedStyle(document.querySelector('.post-title')).fontFamily;
  const verseFont = getComputedStyle(document.querySelector('[data-ci-body]')).fontFamily;
  const text = [];
  let y = inset;

  function addRow(value, size, family, color, align = 'left', x = inset) {
    if (!value) return;
    text.push({value, font: `${size}px ${family}`, color, align, x, y});
    y += Math.round(size * 1.6);
  }

  addRow(data.cipai, 26, titleFont, '--ink');
  addRow(data.tizhu, data.cipai ? 18 : 26, titleFont, '--ink');
  y += 15;
  data.lines.forEach((line, index) => {
    if (index === data.lowerIndex) y += 15;
    addRow(line.join(''), 20, verseFont, '--ink');
  });
  y += 20;
  const signatureY = y;
  const seal = await loadSlipSealImage();
  const signX = width - inset - (seal ? 48 : 0);
  addRow(data.author, 17, titleFont, '--ink-light', 'right', signX);
  addRow(data.date, 13, titleFont, '--ink-faint', 'right', signX);
  const height = Math.max(320, y + inset);
  canvas.width = width * 2;
  canvas.height = height * 2;
  ctx.scale(2, 2);
  ctx.fillStyle = token('--slip-paper');
  ctx.fillRect(0, 0, width, height);
  ctx.textBaseline = 'top';
  text.forEach(row => {
    ctx.font = row.font;
    ctx.fillStyle = token(row.color);
    ctx.textAlign = row.align;
    ctx.fillText(row.value, row.x, row.y, width - 2 * inset);
  });
  if (seal) drawSlipSeal(ctx, seal, width - inset - 17, signatureY + 4, 34);
  ctx.font = `11px ${titleFont}`;
  ctx.fillStyle = token('--slip-watermark');
  ctx.textAlign = 'left';
  ctx.fillText(data.watermark, inset, height - 23, width - 2 * inset);
  return canvas;
}

/**
 * 画笺：360×540 竖排走势（1:1.5）设计基准 × 2 输出；各列系数与 .poem-slip 的 calc() 一一对应
 * 无框：仅纸色、乌丝栏淡线、天地留白；题居右首，词句列居中均分天地，
 * 阕间空一列，款印沉底压角，句读不落点
 */
async function drawPoemSlip(data) {
  const W = 360;
  const H = 540;
  const SCALE = 2;

  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas 2d unavailable');
  ctx.scale(SCALE, SCALE);

  const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const titleEl = document.querySelector('.post-title');
  const verseEl = document.querySelector('.post-ci__body-horizontal');
  const fontTitle = titleEl ? getComputedStyle(titleEl).fontFamily : token('--font-title');
  const fontSerif = verseEl ? getComputedStyle(verseEl).fontFamily : token('--font-serif');

  // 1. 笺纸（素笺无框）
  ctx.fillStyle = token('--slip-paper');
  ctx.fillRect(0, 0, W, H);

  // 2. 列位：天地同 inset，词句顶对齐；款识与左下款印交换
  const inset = W * 0.0778;
  const areaH = H - inset * 2;
  const metric = {
    cipai:   { size: W * 0.062, ls: 0.2,  lh: 1.25, weight: '400', font: fontTitle, color: token('--ink') },
    tizhu:   { size: W * 0.036, ls: 0.12, lh: 1.4,  weight: '400', font: fontTitle, color: token('--ink-light'), top: 0.05 },
    line:    { size: W * 0.041, ls: 0.15, lh: 1.25, weight: '400', font: fontSerif, color: token('--ink') },
    sealcol: { size: W * 0.0944 },
    sign:    { size: W * 0.032, ls: 0.14, lh: 1.35, weight: '400', font: fontTitle, color: token('--ink-light') },
    date:    { size: W * 0.028, ls: 0.12, lh: 1.35, weight: '400', font: fontTitle, color: token('--ink-faint') },
    mark:    { size: W * 0.028, ls: 0.14, lh: 1.4,  weight: '400', font: fontTitle, color: token('--slip-watermark') }
  };

  // 先为正文、题名及落款预留列宽，剩余纸面分给列间距。
  const lineCount = data.lines.filter(clauses => clauses.length).length;
  const hasStanzaGap = data.lowerIndex > 0 && data.lines[data.lowerIndex]?.length > 0;
  const hasSignature = Boolean(data.author || data.date);
  const columnMetrics = [data.cipai && metric.cipai, data.tizhu && metric.tizhu].filter(Boolean);
  const stanzaWidth = W * 0.05125;
  const columnWidth = columnMetrics.reduce((sum, m) => sum + m.size * m.lh, 0)
    + lineCount * metric.line.size * metric.line.lh
    + (hasStanzaGap ? stanzaWidth : 0)
    + (hasSignature ? metric.sealcol.size : 0);
  const columnCount = columnMetrics.length + lineCount + Number(hasStanzaGap) + Number(hasSignature);
  const gap = Math.max(0, Math.min(W * 0.01458, (W - 2 * inset - columnWidth) / Math.max(1, columnCount - 1)));
  let cursor = W - inset;
  const ruleXs = [];

  const placeBox = (width, top, draw) => {
    if (cursor - width < inset - 1) throw new RangeError('poem slip columns exceed paper width');
    const half = width / 2;
    cursor -= half;
    const cx = cursor;
    ruleXs.push(cx + half + gap / 2);   // 乌丝栏：本列右缘与前一列之间的栏隙正中
    const bottom = draw(cx, top);
    cursor -= half + gap;
    return { cx: cx, bottom: bottom };
  };

  // 竖排文字列：列宽 = 字号×行距；默认顶对齐
  const place = (clauses, m) => {
    if (ciTextHeight(clauses, m) > areaH) throw new RangeError('poem slip text exceeds paper height');
    const top = inset + (m.top || 0) * W;
    return placeBox(m.size * m.lh, top, (cx, y) => drawVerticalClauses(ctx, clauses, cx, y, m));
  };

  // 空列（阕间整列）：只推进列位并留栏线，不落一字
  const placeGap = (width) => {
    ruleXs.push(cursor + gap / 2);
    cursor -= width + gap;
  };

  if (data.cipai) place([data.cipai], metric.cipai);
  if (data.tizhu) place([data.tizhu], metric.tizhu);

  Array.prototype.forEach.call(data.lines, (clauses, i) => {
    if (!clauses.length) return;
    if (i === data.lowerIndex && hasStanzaGap) placeGap(stanzaWidth);
    place(clauses, metric.line);
  });

  // 作者、日期占用原款印列；两列竖写，底部对齐
  if (hasSignature) {
    const signWidth = metric.sign.size * metric.sign.lh;
    const dateWidth = metric.date.size * metric.date.lh;
    const signGap = W * 0.012;
    const bottom = H - inset - W * 0.15;
    placeBox(metric.sealcol.size, inset, (cx) => {
      const right = cx + (signWidth + dateWidth + signGap) / 2;
      const drawSign = (text, m, x) => {
        if (!text) return;
        const height = ciTextHeight([text], m);
        if (height > bottom - inset) throw new RangeError('poem slip signature exceeds paper height');
        drawVerticalClauses(ctx, [text], x, bottom - height, m);
      };
      drawSign(data.author, metric.sign, right - signWidth / 2);
      drawSign(data.date, metric.date, right - signWidth - signGap - dateWidth / 2);
      return bottom;
    });
  }

  // 款印落在原款识左下位置，不再占用正文列
  const sealImage = await loadSlipSealImage();
  if (sealImage) {
    const m = metric.sealcol;
    drawSlipSeal(ctx, sealImage, inset + m.size / 2, H - W * 0.12 - m.size, m.size);
  }

  // 4. 乌丝栏：自天头至地脚的极淡竖栏线；首列右缘外无栏隙，与 DOM 一致自第二列起落线
  ctx.strokeStyle = token('--slip-rule');
  ctx.lineWidth = 1;
  ctx.beginPath();
  ruleXs.slice(1).forEach((x) => {
    ctx.moveTo(x, inset);
    ctx.lineTo(x, H - inset);
  });
  ctx.stroke();

  // 5. 笺底水印：左下角极小浅灰小字；基线按 DOM 行盒下沉量回算，与 .poem-slip__watermark 同位
  if (data.watermark) {
    const m = metric.mark;
    ctx.font = m.weight + ' ' + m.size + 'px ' + m.font;
    ctx.fillStyle = m.color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    if ('letterSpacing' in ctx) ctx.letterSpacing = (m.ls * m.size).toFixed(2) + 'px';
    ctx.globalAlpha = 0.3;
    ctx.fillText(data.watermark, inset, H - W * 0.05 - m.size * 0.12);
    ctx.globalAlpha = 1;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  }

  return canvas;
}

/**
 * 预算一列文字高度（与 drawVerticalClauses 同式）：字距推进 × 字数 + 分句留白
 * 供画笺时把词句列于天地之间居中
 */
function ciTextHeight(clauses, metric) {
  const advance = metric.size * (1 + metric.ls);
  let height = 0;
  Array.prototype.forEach.call(clauses, (clause, ci) => {
    height += Array.from(clause).length * advance;
    if (ci < clauses.length - 1) height += metric.size * 0.35;
  });
  return height;
}

/**
 * 画竖排单列（含分句）：字距沿 y 轴推进；句间只加留白，不落任何符号
 */
function drawVerticalClauses(ctx, clauses, cx, top, metric) {
  ctx.font = metric.weight + ' ' + metric.size + 'px ' + metric.font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = metric.color;

  const advance = metric.size * (1 + metric.ls);
  const clauseGap = metric.size * 0.35;   // 与 .poem-slip__clause 的 margin-inline-end 对应
  let y = top + metric.size / 2;

  clauses.forEach((clause, ci) => {
    if (ci > 0) y += clauseGap;
    Array.from(clause).forEach((ch) => {
      ctx.fillText(ch, cx, y);
      y += advance;
    });
  });

  return y - advance + metric.size / 2;   // 末字下缘
}

/**
 * 画印：直取词页印章 SVG 的位图，边框、篆字与斑驳断口一并入笺
 */
function drawSlipSeal(ctx, image, cx, top, size) {
  ctx.drawImage(image, cx - size / 2, top, size, size);
}
