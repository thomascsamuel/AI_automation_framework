(async () => {

  // ═══════════════════════════════════════════════════════════════
  // 1. SERVER CONNECTION CHECK
  // ═══════════════════════════════════════════════════════════════
  let targetFile = '';
  try {
    const response = await new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: 'GET_INFO' }, (result) => resolve(result));
    });
    if (!response || !response.success) return;
    targetFile = response.data.targetFile;
  } catch (e) {
    return;
  }

  if (document.getElementById('midscene-recorder-root')) return;
  console.log('🤖 Midscene Recorder: Connected → ' + targetFile);

  // ═══════════════════════════════════════════════════════════════
  // 2. WIDGET DOM
  // ═══════════════════════════════════════════════════════════════
  const root = document.createElement('div');
  root.id = 'midscene-recorder-root';
  root.setAttribute('data-midscene-recorder', 'true');

  const widget = document.createElement('div');
  widget.className = 'midscene-floating-recorder';
  widget.innerHTML = `
    <div class="midscene-drag-handle">
      <div class="midscene-drag-title">
        <span class="midscene-drag-icon">⚡</span>
        <span>Midscene Recorder</span>
      </div>
      <div style="font-size:10px;opacity:0.5;">☰ Drag</div>
    </div>

    <div class="midscene-status-row">
      <span>Status:</span>
      <span id="midsceneStatusBadge" class="midscene-status-badge midscene-status-recording">
        <span class="midscene-pulse-dot"></span>
        <span id="midsceneStatusText">Recording</span>
      </span>
    </div>

    <div class="midscene-file-badge" title="${targetFile}">
      File: ${targetFile.split('/').pop()}
    </div>

    <div class="midscene-actions-list" id="midsceneActionsList">
      <div class="midscene-action-item">Recorder initialized...</div>
    </div>

    <div class="midscene-controls-row">
      <button class="midscene-btn midscene-btn-pause" id="midscenePauseBtn">Pause</button>
      <button class="midscene-btn midscene-btn-assert" id="midsceneAssertBtn" title="Inspect & Assert elements (Ctrl+Shift+A)">🔍 Assert</button>
      <button class="midscene-btn midscene-btn-stop"  id="midsceneStopBtn">Stop</button>
    </div>

    <div class="midscene-controls-row">
      <button class="midscene-btn" id="midsceneHoverBtn" title="Record a hover action (Ctrl+Shift+H)" style="background:#f59e0b;color:#000;font-size:11px;">🖱️ Hover</button>
    </div>

    <div class="midscene-inspect-hint" id="midsceneInspectHint">
      <span>🎯 Click any element to assert · Esc to cancel</span>
    </div>

    <div class="midscene-inspect-hint" id="midsceneHoverHint" style="display:none;">
      <span>🖱️ Move mouse to element, then click to record hover · Esc to cancel</span>
    </div>
  `;

  root.appendChild(widget);
  document.body.appendChild(root);

  // ═══════════════════════════════════════════════════════════════
  // 3. STATE & ELEMENT REFS
  // ═══════════════════════════════════════════════════════════════
  let recorderState  = 'recording';  // 'recording' | 'paused'
  let inspectorActive = false;

  const statusBadge  = widget.querySelector('#midsceneStatusBadge');
  const statusText   = widget.querySelector('#midsceneStatusText');
  const pauseBtn     = widget.querySelector('#midscenePauseBtn');
  const assertBtn    = widget.querySelector('#midsceneAssertBtn');
  const stopBtn      = widget.querySelector('#midsceneStopBtn');
  const actionsList  = widget.querySelector('#midsceneActionsList');
  const inspectHint  = widget.querySelector('#midsceneInspectHint');

  // Inspector DOM nodes (created dynamically)
  let inspectorOverlay   = null;
  let inspectorHighlight = null;
  let inspectorTooltip   = null;
  let inspectorPopup     = null;

  function updateRecordingUI() {
    if (recorderState === 'recording') {
      statusBadge.className = 'midscene-status-badge midscene-status-recording';
      statusText.textContent = 'Recording';
      pauseBtn.textContent = 'Pause';
      pauseBtn.className = 'midscene-btn midscene-btn-pause';
    } else {
      statusBadge.className = 'midscene-status-badge midscene-status-paused';
      statusText.textContent = 'Paused';
      pauseBtn.textContent = 'Resume';
      pauseBtn.className = 'midscene-btn midscene-btn-resume';
    }
  }

  function setInspectorUI(active) {
    inspectorActive = active;
    if (active) {
      statusBadge.className = 'midscene-status-badge midscene-status-inspecting';
      statusText.textContent = 'Inspecting';
      assertBtn.classList.add('midscene-btn-assert--active');
      inspectHint.classList.add('midscene-inspect-hint--visible');
    } else {
      updateRecordingUI();
      assertBtn.classList.remove('midscene-btn-assert--active');
      inspectHint.classList.remove('midscene-inspect-hint--visible');
    }
  }

  pauseBtn.addEventListener('click', () => {
    recorderState = recorderState === 'recording' ? 'paused' : 'recording';
    if (recorderState === 'recording') lastScrollY = window.scrollY; // BUG-07: reset scroll baseline on resume
    updateRecordingUI();
  });
  assertBtn.addEventListener('click', () => inspectorActive ? deactivateInspector() : activateInspector());

  const hoverBtn    = widget.querySelector('#midsceneHoverBtn');
  const hoverHint   = widget.querySelector('#midsceneHoverHint');
  let hoverMode = false;
  let lastMouseX = 0, lastMouseY = 0;

  // Track mouse position globally for hover capture
  document.addEventListener('mousemove', (e) => {
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
  }, true);

  function activateHoverMode() {
    hoverMode = true;
    hoverBtn.style.background = '#ef4444';
    hoverBtn.textContent = '🖱️ Click target...';
    hoverHint.style.display = 'block';
  }

  function deactivateHoverMode() {
    hoverMode = false;
    hoverBtn.style.background = '#f59e0b';
    hoverBtn.textContent = '🖱️ Hover';
    hoverHint.style.display = 'none';
  }

  hoverBtn.addEventListener('click', () => {
    if (hoverMode) {
      deactivateHoverMode();
    } else {
      activateHoverMode();
    }
  });

  stopBtn.addEventListener('click', () => {
    if (inspectorActive) deactivateInspector();
    if (hoverMode) deactivateHoverMode();
    recorderState = 'stopped';
    document.removeEventListener('change', onChangeHandler, true);
    document.removeEventListener('blur', onBlurHandler, true);
    document.removeEventListener('click', onClickHandler, true);
    document.removeEventListener('contextmenu', onRightClickHandler, true);
    document.removeEventListener('dblclick', onDblClickHandler, true);
    document.removeEventListener('keydown', onKeyDownHandler, true);
    window.removeEventListener('scroll', onScrollHandler);
    root.remove();
  });

  // Global keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key === 'A') {
      e.preventDefault();
      inspectorActive ? deactivateInspector() : activateInspector();
    }
    if (e.ctrlKey && e.shiftKey && e.key === 'H') {
      e.preventDefault();
      hoverMode ? deactivateHoverMode() : activateHoverMode();
    }
  }, true);

  // ═══════════════════════════════════════════════════════════════
  // 4. DRAG
  // ═══════════════════════════════════════════════════════════════
  let isDragging = false, startX, startY, initLeft, initTop;
  const dragHandle = widget.querySelector('.midscene-drag-handle');

  dragHandle.addEventListener('mousedown', (e) => {
    isDragging = true;
    startX = e.clientX; startY = e.clientY;
    const r = widget.getBoundingClientRect();
    initLeft = r.left; initTop = r.top;
    widget.style.right = 'auto';
    widget.style.left = initLeft + 'px';
    widget.style.top  = initTop  + 'px';
    document.addEventListener('mousemove', onDrag);
    document.addEventListener('mouseup', onDragEnd);
  });
  function onDrag(e) {
    if (!isDragging) return;
    widget.style.left = (initLeft + e.clientX - startX) + 'px';
    widget.style.top  = (initTop  + e.clientY - startY) + 'px';
  }
  function onDragEnd() {
    isDragging = false;
    document.removeEventListener('mousemove', onDrag);
    document.removeEventListener('mouseup', onDragEnd);
  }

  // ═══════════════════════════════════════════════════════════════
  // 5. ACTION DISPLAY + SERVER SYNC
  // ═══════════════════════════════════════════════════════════════
  function addActionToList(text, type) {
    const item = document.createElement('div');
    item.className = 'midscene-action-item' + (type === 'assert' ? ' midscene-action-assert' : '');
    // BUG-10: show distinct icons for different action types
    const icon = type === 'assert' ? '✓ ' : type === 'waitFor' ? '⏳ ' : type === 'vision' ? '👁️ ' : type === 'error' ? '⚠️ ' : '▶ ';
    item.textContent = icon + text;
    actionsList.appendChild(item);
    actionsList.scrollTop = actionsList.scrollHeight;
  }

  async function sendActionToServer(actionText, actionType = 'act', extraData = undefined) {
    try {
      const res = await new Promise((resolve) => {
        chrome.runtime.sendMessage({ type: 'RECORD_ACTION', action: actionText, actionType, extraData }, resolve);
      });
      addActionToList(actionText, res && res.success ? actionType : 'error');
    } catch {
      addActionToList('⚠️ ' + actionText, 'error');
    }
  }

  // ═══════════════════════════════════════════════════════════════
  // 6. LABEL RESOLUTION HELPERS (for recording)
  // ═══════════════════════════════════════════════════════════════
  function getLabel(el) {
    if (el.id) {
      const lbl = document.querySelector('label[for="' + el.id + '"]');
      if (lbl) {
        const c = lbl.cloneNode(true);
        c.querySelectorAll('input,textarea,select,button').forEach(n => n.remove());
        const t = c.innerText.trim();
        if (t) return t;
      }
    }
    const wrap = el.closest('label');
    if (wrap) {
      const c = wrap.cloneNode(true);
      c.querySelectorAll('input,textarea,select,button').forEach(n => n.remove());
      const t = c.innerText.trim();
      if (t) return t;
    }
    return el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('name') || el.id || '';
  }

  function getRadioGroupLabel(el) {
    const fs = el.closest('fieldset');
    if (fs) { const lg = fs.querySelector('legend'); if (lg) return lg.innerText.trim(); }
    const grp = el.closest('[role="group"],[role="radiogroup"]');
    if (grp) {
      const lblId = grp.getAttribute('aria-labelledby');
      if (lblId && document.getElementById(lblId)) return document.getElementById(lblId).innerText.trim();
      const al = grp.getAttribute('aria-label');
      if (al) return al;
    }
    return el.getAttribute('name') || 'option';
  }

  function getCustomDropdownValue(el) {
    const opt = el.closest('[role="option"]');
    if (opt) return opt.innerText.trim() || null;
    const inMenu = el.closest('[class*="-menu"],[class*="__menu"],[class*="dropdown-menu"]');
    if (inMenu) {
      const o = el.closest('[class*="-option"],[class*="__option"],[class*="dropdown-item"]');
      if (o) return o.innerText.trim() || null;
    }
    return null;
  }

  function getClickDescription(el) {
    const cl = el.closest('button,a,[role="button"],[role="menuitem"],[role="tab"]');
    const t = cl || el;
    let text = (t.innerText || t.getAttribute('aria-label') || t.getAttribute('title') || t.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ');
    
    // Fallback: If clicked element has no text (e.g. svg, structural div), look up to 2 levels for short descriptive text.
    if (!text) {
      let curr = t.parentElement;
      for (let i = 0; i < 2 && curr; i++) {
        const pText = (curr.innerText || '').trim().replace(/\s+/g, ' ');
        if (pText && pText.length > 0 && pText.length <= 60) {
          text = pText;
          break;
        }
        curr = curr.parentElement;
      }
    }

    if (text.length > 50) text = text.substring(0, 50) + '...';
    
    if (t.tagName === 'BUTTON' || t.getAttribute('role') === 'button')
      return text ? "Click the '" + text + "' button" : 'Click the button';
    if (t.tagName === 'A')
      return text ? "Click the '" + text + "' link" : 'Click the link';
      
    return text ? "Click on '" + text + "'" : 'Click on ' + t.tagName.toLowerCase();
  }

  // ═══════════════════════════════════════════════════════════════
  // 7. INSPECTOR MODE
  // ═══════════════════════════════════════════════════════════════

  function activateInspector() {
    setInspectorUI(true);

    // Full-page overlay to capture all mouse events
    inspectorOverlay = document.createElement('div');
    inspectorOverlay.className = 'midscene-inspector-overlay';
    document.body.appendChild(inspectorOverlay);

    // Highlight box (tracks hovered element)
    inspectorHighlight = document.createElement('div');
    inspectorHighlight.className = 'midscene-inspector-highlight';
    document.body.appendChild(inspectorHighlight);

    // Tooltip label
    inspectorTooltip = document.createElement('div');
    inspectorTooltip.className = 'midscene-inspector-tooltip';
    document.body.appendChild(inspectorTooltip);

    inspectorOverlay.addEventListener('mousemove', onInspectHover);
    inspectorOverlay.addEventListener('click', onInspectClick, true);
    document.addEventListener('keydown', onInspectEsc, true);
  }

  function deactivateInspector() {
    setInspectorUI(false);
    closePopup();
    if (inspectorOverlay)   { inspectorOverlay.remove();   inspectorOverlay = null; }
    if (inspectorHighlight) { inspectorHighlight.remove(); inspectorHighlight = null; }
    if (inspectorTooltip)   { inspectorTooltip.remove();   inspectorTooltip = null; }
    document.removeEventListener('keydown', onInspectEsc, true);
  }

  function onInspectEsc(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); deactivateInspector(); }
  }

  function onInspectHover(e) {
    if (inspectorPopup) return; // freeze while popup is open

    // Peek through overlay to get the real element underneath
    inspectorOverlay.style.pointerEvents = 'none';
    const el = document.elementFromPoint(e.clientX, e.clientY);
    inspectorOverlay.style.pointerEvents = 'auto';

    if (!el || root.contains(el)) return;

    const rect = el.getBoundingClientRect();

    // Position highlight box
    Object.assign(inspectorHighlight.style, {
      display: 'block',
      left:   rect.left   + 'px',
      top:    rect.top    + 'px',
      width:  rect.width  + 'px',
      height: rect.height + 'px',
    });
    inspectorHighlight.classList.remove('midscene-inspector-highlight--selected');

    // Update tooltip
    const tag   = el.tagName.toLowerCase();
    const label = getLabel(el) || el.innerText?.trim()?.substring(0, 30) || '';
    inspectorTooltip.textContent = tag + (label ? ': "' + label + '"' : '');
    const tipTop = rect.top - 26;
    Object.assign(inspectorTooltip.style, {
      display: 'block',
      left: Math.max(6, rect.left) + 'px',
      top:  (tipTop < 6 ? rect.bottom + 4 : tipTop) + 'px',
    });
  }

  function onInspectClick(e) {
    e.preventDefault();
    e.stopPropagation();

    if (inspectorPopup) { closePopup(); return; }

    inspectorOverlay.style.pointerEvents = 'none';
    const el = document.elementFromPoint(e.clientX, e.clientY);
    inspectorOverlay.style.pointerEvents = 'auto';

    if (!el || root.contains(el)) return;

    // Freeze highlight to selected state
    const rect = el.getBoundingClientRect();
    Object.assign(inspectorHighlight.style, {
      display: 'block',
      left:   rect.left   + 'px',
      top:    rect.top    + 'px',
      width:  rect.width  + 'px',
      height: rect.height + 'px',
    });
    inspectorHighlight.classList.add('midscene-inspector-highlight--selected');
    inspectorTooltip.style.display = 'none';

    showAssertionPopup(el, e.clientX, e.clientY);
  }

  function closePopup() {
    if (inspectorPopup) { inspectorPopup.remove(); inspectorPopup = null; }
    if (inspectorHighlight) inspectorHighlight.classList.remove('midscene-inspector-highlight--selected');
    if (inspectorTooltip) inspectorTooltip.style.display = 'none';
  }

  // ─── Color Utilities ────────────────────────────────────────────
  function parseRgb(str) {
    const m = str.match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)/);
    if (!m) return null;
    return { r: +m[1], g: +m[2], b: +m[3], a: m[4] !== undefined ? +m[4] : 1 };
  }

  function rgbToHex(str) {
    const c = parseRgb(str);
    if (!c || c.a === 0) return null;
    return '#' + [c.r, c.g, c.b].map(n => n.toString(16).padStart(2, '0')).join('');
  }

  function describeColor(str) {
    const c = parseRgb(str);
    if (!c || c.a === 0) return null;

    const r = c.r / 255, g = c.g / 255, b = c.b / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const diff = max - min;

    // Achromatic (greyscale)
    if (diff < 0.06) {
      if (l < 0.08) return 'black';
      if (l < 0.25) return 'dark grey';
      if (l < 0.55) return 'grey';
      if (l < 0.85) return 'light grey';
      return 'white';
    }

    const s = l < 0.5 ? diff / (max + min) : diff / (2 - max - min);
    let h = 0;
    if (max === r)      h = (g - b) / diff + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / diff + 2;
    else                h = (r - g) / diff + 4;
    h = Math.round(h * 60);

    const dark  = l < 0.30 ? 'dark '  : '';
    const light = l > 0.65 ? 'light ' : '';
    const tone  = dark || light;

    if (h < 15 || h >= 345) return tone + 'red';
    if (h < 45)  return tone + 'orange';
    if (h < 75)  return tone + 'yellow';
    if (h < 150) return tone + 'green';
    if (h < 195) return tone + 'teal';
    if (h < 255) return tone + 'blue';
    if (h < 285) return tone + 'purple';
    if (h < 345) return tone + 'pink';
    return tone + 'red';
  }

  // ─── Element Inspection ─────────────────────────────────────────
  function inspectElement(el) {
    const cs  = window.getComputedStyle(el);
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute('type') || '').toLowerCase();
    const rawLabel = getLabel(el) || el.innerText?.trim()?.substring(0, 40) || '';

    // Human-friendly type name
    let elTypeName = tag;
    if (tag === 'input') {
      if (type === 'radio')    elTypeName = 'radio button';
      else if (type === 'checkbox') elTypeName = 'checkbox';
      else if (type === 'submit' || type === 'button') elTypeName = 'button';
      else if (type === 'date') elTypeName = 'date field';
      else elTypeName = 'input field';
    }
    else if (tag === 'button')   elTypeName = 'button';
    else if (tag === 'select')   elTypeName = 'dropdown';
    else if (tag === 'textarea') elTypeName = 'text area';
    else if (tag === 'a')        elTypeName = 'link';
    else if (tag === 'label')    elTypeName = 'label';
    else if (tag === 'img')      elTypeName = 'image';

    const textColorHex   = rgbToHex(cs.color);
    const bgColorHex     = rgbToHex(cs.backgroundColor);
    const borderColorHex = rgbToHex(cs.borderColor);
    const shadowColorHex = cs.boxShadow && cs.boxShadow !== 'none' ? rgbToHex(cs.boxShadow.split('rgb')[1] ? 'rgb' + cs.boxShadow.split('rgb')[1].split(')')[0] + ')' : '') : null;

    // ── Form validation: detect :invalid pseudo + common error classes ──
    const isInvalid = el.matches ? el.matches(':invalid') : false;
    const errorClassPatterns = /is-invalid|has-error|error|invalid|field-error/i;
    const classList = Array.from(el.classList || []);
    const hasErrorClass = classList.some(c => errorClassPatterns.test(c));
    const validationError = isInvalid || hasErrorClass;
    // Sibling/child error message
    let errorMessage = '';
    const parent = el.parentElement;
    if (parent) {
      const errEl = parent.querySelector('[class*="error"],[class*="invalid"],[class*="feedback"],[role="alert"]');
      if (errEl && errEl !== el) errorMessage = errEl.innerText?.trim() || '';
    }

    // ── Typography ──
    const fontSizePx   = parseFloat(cs.fontSize) || 0;
    const fontWeightN  = parseInt(cs.fontWeight) || 400;
    const isBold       = fontWeightN >= 600;
    const fontSizeDesc = fontSizePx >= 24 ? 'large' : fontSizePx >= 16 ? 'medium' : 'small';
    const textDec      = cs.textDecoration || '';
    const hasUnderline = textDec.includes('underline');
    const hasStrike    = textDec.includes('line-through');
    const textAlign    = cs.textAlign || '';
    const textTransform = cs.textTransform || '';
    const isItalic     = cs.fontStyle === 'italic';
    const isUppercase  = textTransform === 'uppercase';

    // ── ARIA attributes ──
    const ariaExpanded  = el.getAttribute('aria-expanded');   // 'true'|'false'|null
    const ariaSelected  = el.getAttribute('aria-selected');   // 'true'|'false'|null
    const ariaInvalid   = el.getAttribute('aria-invalid');    // 'true'|'false'|null
    const ariaChecked   = el.getAttribute('aria-checked');    // 'true'|'false'|'mixed'|null
    const ariaDisabled  = el.getAttribute('aria-disabled');   // 'true'|'false'|null
    const ariaHidden    = el.getAttribute('aria-hidden');     // 'true'|'false'|null
    const role          = el.getAttribute('role') || '';

    // ── Interaction / cursor ──
    const cursor        = cs.cursor || '';
    const isReadOnly    = !!el.readOnly;
    const opacity       = parseFloat(cs.opacity);
    const boxShadow     = cs.boxShadow !== 'none' ? cs.boxShadow : '';
    const hasFocusRing  = boxShadow.includes('0 0');

    // ── Input constraints ──
    const maxLength     = el.maxLength > 0 ? el.maxLength : null;
    const minVal        = el.getAttribute('min') || '';
    const maxVal        = el.getAttribute('max') || '';
    const patternAttr   = el.getAttribute('pattern') || '';
    const inputTypeAttr = type || '';

    // ── CSS classes (filtered to meaningful ones) ──
    const meaningfulClasses = classList.filter(c => c.length > 1 && !['ng-','v-'].some(p => c.startsWith(p)));

    // ── Element count (for selects/lists) ──
    let childCount = null;
    if (tag === 'select') childCount = el.options.length;
    else if (tag === 'ul' || tag === 'ol') childCount = el.querySelectorAll(':scope > li').length;
    else if (tag === 'tbody') childCount = el.querySelectorAll(':scope > tr').length;
    else {
      const liChildren = el.querySelectorAll('li');
      if (liChildren.length > 1) childCount = liChildren.length;
    }

    return {
      el,
      label:          rawLabel,
      tag, type, elTypeName,
      text:           (el.innerText || '').trim().replace(/\s+/g, ' ').substring(0, 100),
      value:          el.value || '',
      placeholder:    el.getAttribute('placeholder') || '',
      ariaLabel:      el.getAttribute('aria-label')  || '',
      name:           el.getAttribute('name')         || '',
      href:           el.getAttribute('href')         || '',
      alt:            el.getAttribute('alt')          || '',
      disabled:       !!el.disabled,
      checked:        !!el.checked,
      required:       !!el.required,
      isReadOnly,
      // Colors
      textColor:      { hex: textColorHex,   desc: describeColor(cs.color) },
      bgColor:        { hex: bgColorHex,     desc: describeColor(cs.backgroundColor) },
      borderColor:    { hex: borderColorHex, desc: describeColor(cs.borderColor) },
      // Typography
      fontSize:       cs.fontSize,
      fontSizePx, fontSizeDesc, isBold, fontWeightN,
      hasUnderline, hasStrike, textAlign, isItalic, isUppercase,
      // Validation
      validationError, hasErrorClass, errorMessage, isInvalid,
      // ARIA
      ariaExpanded, ariaSelected, ariaInvalid, ariaChecked, ariaDisabled, ariaHidden, role,
      // Interaction
      cursor, opacity, boxShadow, hasFocusRing,
      // Constraints
      maxLength, minVal, maxVal, patternAttr, inputTypeAttr,
      // Classes & count
      meaningfulClasses, childCount,
    };
  }

  // ─── Build Assertion Options ─────────────────────────────────────
  function buildAssertionOptions(info) {
    const {
      label, elTypeName, text, placeholder, value, disabled, checked,
      required, textColor, bgColor, borderColor, ariaLabel, href, alt,
      tag, type, isReadOnly,
      // Validation
      validationError, errorMessage, isInvalid, hasErrorClass,
      // Typography
      fontSizePx, fontSizeDesc, isBold, fontWeightN, hasUnderline, hasStrike,
      textAlign, isItalic, isUppercase,
      // ARIA
      ariaExpanded, ariaSelected, ariaInvalid, ariaChecked, ariaDisabled, role,
      // Interaction
      cursor, opacity, boxShadow, hasFocusRing,
      // Constraints
      maxLength, minVal, maxVal, patternAttr, inputTypeAttr,
      // Classes & count
      meaningfulClasses, childCount,
    } = info;

    const safe = label || text.substring(0, 30) || elTypeName;
    const opts = [];

    // ══ STATE ══════════════════════════════════════════════════════
    opts.push({
      category: 'State',
      display:   `"${safe}" is visible on the page`,
      assertion: `The '${safe}' ${elTypeName} is visible on the page`,
      checked: false,
    });

    if (tag === 'input' || tag === 'button' || tag === 'select' || tag === 'textarea') {
      opts.push({
        category: 'State',
        display:   disabled ? `"${safe}" is disabled` : `"${safe}" is enabled / interactive`,
        assertion: disabled
          ? `The '${safe}' ${elTypeName} is disabled`
          : `The '${safe}' ${elTypeName} is enabled and interactive`,
        checked: false,
      });
    }

    if (type === 'radio' || type === 'checkbox') {
      opts.push({
        category: 'State',
        display:   checked ? `"${safe}" is checked/selected` : `"${safe}" is NOT checked`,
        assertion: checked
          ? `The '${safe}' ${elTypeName} is checked/selected`
          : `The '${safe}' ${elTypeName} is not checked`,
        checked: false,
      });
    }

    if (required) {
      opts.push({
        category: 'State',
        display:   `"${safe}" is a required field`,
        assertion: `The '${safe}' field is marked as required`,
        checked: false,
      });
    }

    if (isReadOnly) {
      opts.push({
        category: 'State',
        display:   `"${safe}" is read-only (not editable)`,
        assertion: `The '${safe}' field is read-only and cannot be edited`,
        checked: false,
      });
    }

    if (opacity < 1) {
      opts.push({
        category: 'State',
        display:   `Opacity is ${Math.round(opacity * 100)}% (partially transparent)`,
        assertion: `The '${safe}' appears at ${Math.round(opacity * 100)}% opacity (semi-transparent/dimmed)`,
        checked: false,
      });
    }

    // ══ VALIDATION ═════════════════════════════════════════════════
    if (validationError) {
      opts.push({
        category: 'Validation',
        display:   `⚠ "${safe}" is in an ERROR / invalid state`,
        assertion: `The '${safe}' field is in a validation error state (shows error styling)`,
        checked: false,
      });
    }
    if (errorMessage) {
      opts.push({
        category: 'Validation',
        display:   `Error message: "${errorMessage.substring(0, 50)}"`,
        assertion: `An error message '${errorMessage.substring(0, 80)}' is visible near the '${safe}' field`,
        checked: false,
      });
    }
    if (!validationError && (tag === 'input' || tag === 'select' || tag === 'textarea')) {
      opts.push({
        category: 'Validation',
        display:   `"${safe}" passes validation (no error state)`,
        assertion: `The '${safe}' field shows no validation error`,
        checked: false,
      });
    }

    // ══ CONTENT ════════════════════════════════════════════════════
    if (text && tag !== 'input' && tag !== 'textarea') {
      const truncated = text.length > 60 ? text.substring(0, 60) + '...' : text;
      opts.push({
        category: 'Content',
        display:   `Text says "${truncated}"`,
        assertion: `The '${safe}' text says '${truncated}'`,
        checked: false,
      });
    }

    if (placeholder) {
      opts.push({
        category: 'Content',
        display:   `Placeholder is "${placeholder}"`,
        assertion: `The '${safe}' field placeholder is '${placeholder}'`,
        checked: false,
      });
    }

    if (value) {
      opts.push({
        category: 'Content',
        display:   `Current value is "${value}"`,
        assertion: `The '${safe}' field shows the value '${value}'`,
        checked: false,
      });
    }

    if (childCount !== null) {
      opts.push({
        category: 'Content',
        display:   `Contains ${childCount} item${childCount !== 1 ? 's' : ''}`,
        assertion: `The '${safe}' ${elTypeName} contains ${childCount} item${childCount !== 1 ? 's' : ''}`,
        checked: false,
      });
    }

    if (alt) {
      opts.push({
        category: 'Content',
        display:   `Alt text is "${alt}"`,
        assertion: `The '${safe}' image has alt text '${alt}'`,
        checked: false,
      });
    }

    // ══ TYPOGRAPHY ═════════════════════════════════════════════════
    if (fontSizePx > 0) {
      opts.push({
        category: 'Typography',
        display:   `Font size is ${fontSizeDesc} (${Math.round(fontSizePx)}px)`,
        assertion: `The '${safe}' text is ${fontSizeDesc} in size (approximately ${Math.round(fontSizePx)}px)`,
        checked: false,
      });
    }
    opts.push({
      category: 'Typography',
      display:   isBold ? `Text is bold (weight ${fontWeightN})` : `Text is normal weight (${fontWeightN})`,
      assertion: isBold
        ? `The '${safe}' text is bold (font-weight ${fontWeightN})`
        : `The '${safe}' text is displayed in normal (non-bold) weight`,
      checked: false,
    });
    if (hasUnderline) {
      opts.push({
        category: 'Typography',
        display:   'Text has underline decoration',
        assertion: `The '${safe}' text has an underline decoration`,
        checked: false,
      });
    }
    if (hasStrike) {
      opts.push({
        category: 'Typography',
        display:   'Text has strikethrough',
        assertion: `The '${safe}' text has a strikethrough/line-through decoration`,
        checked: false,
      });
    }
    if (isItalic) {
      opts.push({
        category: 'Typography',
        display:   'Text is italic',
        assertion: `The '${safe}' text is displayed in italic style`,
        checked: false,
      });
    }
    if (isUppercase) {
      opts.push({
        category: 'Typography',
        display:   'Text is uppercase (CSS transform)',
        assertion: `The '${safe}' text is displayed in uppercase via CSS text-transform`,
        checked: false,
      });
    }
    if (textAlign && textAlign !== 'start' && textAlign !== 'left') {
      opts.push({
        category: 'Typography',
        display:   `Text is ${textAlign}-aligned`,
        assertion: `The '${safe}' text is ${textAlign}-aligned`,
        checked: false,
      });
    }

    // ══ APPEARANCE ═════════════════════════════════════════════════
    if (textColor.desc && textColor.hex) {
      opts.push({
        category: 'Appearance',
        display:   `Text colour is ${textColor.desc}`,
        swatch:    textColor.hex,
        assertion: `The '${safe}' text colour appears ${textColor.desc} (${textColor.hex})`,
        checked: false,
      });
    }
    if (bgColor.desc && bgColor.hex) {
      opts.push({
        category: 'Appearance',
        display:   `Background is ${bgColor.desc}`,
        swatch:    bgColor.hex,
        assertion: `The '${safe}' has a ${bgColor.desc} background (${bgColor.hex})`,
        checked: false,
      });
    }
    if (borderColor.desc && borderColor.hex) {
      opts.push({
        category: 'Appearance',
        display:   `Border is ${borderColor.desc}`,
        swatch:    borderColor.hex,
        assertion: `The '${safe}' has a ${borderColor.desc} border (${borderColor.hex})`,
        checked: false,
      });
    }
    if (boxShadow) {
      opts.push({
        category: 'Appearance',
        display:   hasFocusRing ? 'Has focus ring / glow shadow' : 'Has box shadow (elevated)',
        assertion: hasFocusRing
          ? `The '${safe}' has a visible focus ring or glow shadow`
          : `The '${safe}' has an elevated box shadow`,
        checked: false,
      });
    }

    // ══ ARIA / ACCESSIBILITY ════════════════════════════════════════
    if (ariaExpanded !== null) {
      opts.push({
        category: 'ARIA',
        display:   `aria-expanded is ${ariaExpanded} (${ariaExpanded === 'true' ? 'open' : 'closed'})`,
        assertion: ariaExpanded === 'true'
          ? `The '${safe}' is expanded (aria-expanded=true)`
          : `The '${safe}' is collapsed/closed (aria-expanded=false)`,
        checked: false,
      });
    }
    if (ariaSelected !== null) {
      opts.push({
        category: 'ARIA',
        display:   `aria-selected is ${ariaSelected}`,
        assertion: ariaSelected === 'true'
          ? `The '${safe}' is currently selected (aria-selected=true)`
          : `The '${safe}' is not selected (aria-selected=false)`,
        checked: false,
      });
    }
    if (ariaInvalid !== null || (validationError && !ariaInvalid)) {
      opts.push({
        category: 'ARIA',
        display:   `aria-invalid is ${ariaInvalid || (validationError ? 'true (inferred)' : 'not set')}`,
        assertion: (ariaInvalid === 'true' || validationError)
          ? `The '${safe}' is marked as aria-invalid (validation failed)`
          : `The '${safe}' aria-invalid is false (no validation error)`,
        checked: false,
      });
    }
    if (ariaChecked !== null) {
      opts.push({
        category: 'ARIA',
        display:   `aria-checked is ${ariaChecked}`,
        assertion: `The '${safe}' has aria-checked='${ariaChecked}'`,
        checked: false,
      });
    }
    if (ariaDisabled !== null) {
      opts.push({
        category: 'ARIA',
        display:   `aria-disabled is ${ariaDisabled}`,
        assertion: ariaDisabled === 'true'
          ? `The '${safe}' is aria-disabled (custom disabled state)`
          : `The '${safe}' is not aria-disabled`,
        checked: false,
      });
    }
    if (role) {
      opts.push({
        category: 'ARIA',
        display:   `role="${role}"`,
        assertion: `The '${safe}' element has role='${role}'`,
        checked: false,
      });
    }
    if (ariaLabel) {
      opts.push({
        category: 'ARIA',
        display:   `aria-label="${ariaLabel}"`,
        assertion: `The element has aria-label '${ariaLabel}'`,
        checked: false,
      });
    }

    // ══ INTERACTION ════════════════════════════════════════════════
    if (cursor && cursor !== 'auto') {
      let cursorDesc = cursor;
      if (cursor === 'pointer')     cursorDesc = 'pointer (clickable)';
      if (cursor === 'not-allowed') cursorDesc = 'not-allowed (blocked/disabled)';
      if (cursor === 'grab')        cursorDesc = 'grab (draggable)';
      if (cursor === 'text')        cursorDesc = 'text (editable)';
      if (cursor === 'default')     cursorDesc = 'default (non-interactive)';
      opts.push({
        category: 'Interaction',
        display:   `Cursor is ${cursorDesc}`,
        assertion: cursor === 'pointer'
          ? `The '${safe}' shows a pointer cursor indicating it is clickable`
          : cursor === 'not-allowed'
          ? `The '${safe}' cursor is not-allowed, indicating it is blocked or disabled`
          : `The '${safe}' cursor style is '${cursor}'`,
        checked: false,
      });
    }

    // ══ INPUT CONSTRAINTS ══════════════════════════════════════════
    if (maxLength !== null) {
      opts.push({
        category: 'Constraints',
        display:   `Max length is ${maxLength} characters`,
        assertion: `The '${safe}' field accepts a maximum of ${maxLength} characters`,
        checked: false,
      });
    }
    if (minVal || maxVal) {
      opts.push({
        category: 'Constraints',
        display:   `Value range: min=${minVal || '—'} max=${maxVal || '—'}`,
        assertion: `The '${safe}' field value range is min=${minVal || 'none'} to max=${maxVal || 'none'}`,
        checked: false,
      });
    }
    if (inputTypeAttr === 'password') {
      opts.push({
        category: 'Constraints',
        display:   'Input type is password (masked)',
        assertion: `The '${safe}' field is of type password — input is masked/hidden`,
        checked: false,
      });
    }
    if (patternAttr) {
      opts.push({
        category: 'Constraints',
        display:   `Has pattern validation: ${patternAttr.substring(0, 30)}`,
        assertion: `The '${safe}' field has a pattern validation constraint applied`,
        checked: false,
      });
    }

    // ══ CSS CLASSES ════════════════════════════════════════════════
    if (meaningfulClasses.length > 0) {
      // Show top 3 most meaningful classes
      const topClasses = meaningfulClasses.slice(0, 3);
      topClasses.forEach(cls => {
        opts.push({
          category: 'CSS Classes',
          display:   `Has class "${cls}"`,
          assertion: `The '${safe}' element has the CSS class '${cls}' applied`,
          checked: false,
        });
      });
    }

    // ══ ATTRIBUTES (remaining) ═════════════════════════════════════
    if (href) {
      opts.push({
        category: 'Attributes',
        display:   `href="${href.substring(0, 40)}"`,
        assertion: `The '${safe}' link points to '${href}'`,
        checked: false,
      });
    }

    return opts;
  }

  // ─── Assertion Popup ─────────────────────────────────────────────
  function showAssertionPopup(el, clientX, clientY) {
    const info = inspectElement(el);
    const options = buildAssertionOptions(info);

    // Group by category
    const grouped = {};
    options.forEach(opt => {
      if (!grouped[opt.category]) grouped[opt.category] = [];
      grouped[opt.category].push(opt);
    });

    // Build options HTML
    let optHTML = '';
    const catClassMap = {
      'Validation':  'midscene-popup-category--validation',
      'Typography':  'midscene-popup-category--typography',
      'ARIA':        'midscene-popup-category--aria',
      'Interaction': 'midscene-popup-category--interaction',
      'Constraints': 'midscene-popup-category--constraints',
      'CSS Classes': 'midscene-popup-category--css-classes',
    };
    Object.entries(grouped).forEach(([cat, catOpts]) => {
      const modClass = catClassMap[cat] ? ' ' + catClassMap[cat] : '';
      optHTML += `<div class="midscene-popup-category${modClass}">${cat}</div>`;
      catOpts.forEach((opt, i) => {
        const swatchHTML = opt.swatch
          ? `<span class="midscene-popup-swatch" style="background:${opt.swatch}" title="${opt.swatch}"></span>`
          : '';
        const id = `msp-opt-${cat}-${i}`;
        optHTML += `
          <label class="midscene-popup-option${opt.checked ? ' midscene-popup-option--on' : ''}" for="${id}">
            <input type="checkbox" class="midscene-popup-cb" id="${id}"
              data-assertion="${opt.assertion.replace(/"/g, '&quot;')}"
              ${opt.checked ? 'checked' : ''}>
            ${swatchHTML}
            <span class="midscene-popup-option-text">${opt.display}</span>
          </label>`;
      });
    });

    // Header info
    const headerLabel = info.label || info.text.substring(0, 30) || '?';

    inspectorPopup = document.createElement('div');
    inspectorPopup.className = 'midscene-assert-popup';
    inspectorPopup.innerHTML = `
      <div class="midscene-popup-header">
        <div class="midscene-popup-element-info">
          <span class="midscene-popup-tag">${info.elTypeName}</span>
          <span class="midscene-popup-element-label">"${headerLabel}"</span>
        </div>
        <button class="midscene-popup-close" id="msPopupClose" title="Close (Esc)">×</button>
      </div>
      <div class="midscene-popup-options" id="msPopupOptions">${optHTML}</div>
      <div class="midscene-popup-footer">
        <button class="midscene-popup-btn midscene-popup-btn-add" id="msPopupAdd">Add Assertions</button>
        <button class="midscene-popup-btn midscene-popup-btn-add" id="msPopupWaitFor" style="background-color:#9333ea;">Wait For</button>
        <button class="midscene-popup-btn midscene-popup-btn-cancel" id="msPopupCancel">Cancel</button>
      </div>
    `;

    document.body.appendChild(inspectorPopup);

    // Position: prefer right of cursor, clamp to viewport
    const PW = 290, PH = Math.min(options.length * 34 + 110, 420);
    let left = clientX + 14;
    let top  = clientY - 20;
    if (left + PW > window.innerWidth  - 8) left = clientX - PW - 14;
    if (top  + PH > window.innerHeight - 8) top  = window.innerHeight - PH - 8;
    if (top < 8)  top  = 8;
    if (left < 8) left = 8;

    Object.assign(inspectorPopup.style, { left: left + 'px', top: top + 'px' });

    // Checkbox toggle styling
    inspectorPopup.querySelectorAll('.midscene-popup-cb').forEach(cb => {
      cb.addEventListener('change', () => {
        cb.closest('.midscene-popup-option').classList.toggle('midscene-popup-option--on', cb.checked);
      });
    });

    // Add Assertions
    document.getElementById('msPopupAdd').addEventListener('click', () => {
      inspectorPopup.querySelectorAll('.midscene-popup-cb:checked').forEach(cb => {
        sendActionToServer(cb.dataset.assertion, 'assert');
      });
      closePopup();
      // Stay in inspector mode — user can click more elements
    });

    // Wait For
    document.getElementById('msPopupWaitFor').addEventListener('click', () => {
      inspectorPopup.querySelectorAll('.midscene-popup-cb:checked').forEach(cb => {
        sendActionToServer(cb.dataset.assertion, 'waitFor');
      });
      closePopup();
    });

    // Cancel / Close
    const cancelFn = () => closePopup();
    document.getElementById('msPopupClose').addEventListener('click', cancelFn);
    document.getElementById('msPopupCancel').addEventListener('click', cancelFn);
  }

  // ═══════════════════════════════════════════════════════════════
  // 8. PURE VISUAL DIFFING RECORDING LOGIC
  //    DOM values are NEVER read. We capture Before and After
  //    screenshots and let the VLM deduce both the element identity
  //    and the exact action performed.
  // ═══════════════════════════════════════════════════════════════

  let pendingAction = null; // { beforeScreenshot, clientX, clientY, target }
  let isCapturing = false;

  // Flush the pending action by taking an AFTER screenshot and sending to server
  function flushPendingAction(onComplete) {
    if (!pendingAction) {
      if (onComplete) onComplete();
      return;
    }

    const actionToFlush = pendingAction;
    pendingAction = null; // Clear immediately to prevent re-entrancy

    addActionToList('👁️ Analyzing Visual Diff...', 'vision');

    // 1. Capture pure After screenshot
    chrome.runtime.sendMessage({ type: 'CAPTURE_SCREENSHOT' }, (res) => {
      if (!res || !res.success) {
        addActionToList('⚠️ Failed to capture After screenshot', 'error');
        if (onComplete) onComplete();
        return;
      }
      
      const afterScreenshot = res.dataUrl;
      
      // 2. Send Diff to server
      chrome.runtime.sendMessage({
        type: 'RECORD_AI_DIFF',
        beforeScreenshot: actionToFlush.beforeScreenshot,
        afterScreenshot: afterScreenshot,
        x: actionToFlush.clientX,
        y: actionToFlush.clientY,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        devicePixelRatio: window.devicePixelRatio || 1
      }, (diffRes) => {
        if (diffRes && diffRes.success && diffRes.code) {
          addActionToList(diffRes.description || diffRes.code, 'vision');
        } else {
          const errMsg = (diffRes && diffRes.error) ? diffRes.error : 'Unknown error';
          addActionToList('⚠️ AI Diff failed: ' + errMsg, 'error');
        }
      });
      
      if (onComplete) onComplete();
    });
  }

  // Draw pure coordinate markers
  function drawMarkers(clientX, clientY) {
    const pageX = clientX + window.scrollX;
    const pageY = clientY + window.scrollY;

    const overlay = document.createElement('div');
    overlay.id = 'midscene-vision-overlay';
    overlay.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: ${Math.max(document.body.scrollHeight, document.documentElement.scrollHeight)}px;
      pointer-events: none;
      z-index: 2147483647;
    `;

    const band = document.createElement('div');
    band.style.cssText = `
      position: absolute;
      top: ${pageY - 15}px;
      left: 0;
      width: 100%;
      height: 30px;
      background-color: rgba(255, 255, 0, 0.25);
    `;

    const crosshair = document.createElement('div');
    crosshair.style.cssText = `
      position: absolute;
      top: ${pageY - 20}px;
      left: ${pageX - 20}px;
      width: 40px;
      height: 40px;
      border: 3px solid rgba(255, 0, 0, 0.9);
      border-radius: 50%;
      background: 
        linear-gradient(to right, transparent 48%, rgba(255, 0, 0, 0.9) 48%, rgba(255, 0, 0, 0.9) 52%, transparent 52%),
        linear-gradient(to bottom, transparent 48%, rgba(255, 0, 0, 0.9) 48%, rgba(255, 0, 0, 0.9) 52%, transparent 52%);
      box-shadow: 0 0 10px rgba(255, 0, 0, 0.5);
    `;

    overlay.appendChild(band);
    overlay.appendChild(crosshair);
    document.body.appendChild(overlay);
    return overlay;
  }

  // Handle new interaction
  function handleInteraction(e) {
    if (recorderState !== 'recording' || inspectorActive || isCapturing) return;
    
    // Check if clicking inside recorder UI
    if (e.target && e.target.closest && (document.getElementById('midscene-recorder-root').contains(e.target) || e.target.closest('[data-midscene-recorder]'))) return;

    // Check if we are interacting with the EXACT SAME element. If so, just ignore the new interaction 
    // to prevent mousedown and focus from fighting each other.
    if (pendingAction && pendingAction.target === (e.target || e.srcElement)) {
      return;
    }

    isCapturing = true;

    // First flush the PREVIOUS action
    flushPendingAction(() => {
      // Now capture BEFORE screenshot for the NEW action
      const overlay = drawMarkers(e.clientX, e.clientY);

      // Add a tiny delay to ensure DOM paints the markers
      setTimeout(() => {
        chrome.runtime.sendMessage({ type: 'CAPTURE_SCREENSHOT' }, (res) => {
          overlay.remove();
          
          if (res && res.success) {
            pendingAction = {
              beforeScreenshot: res.dataUrl,
              clientX: e.clientX,
              clientY: e.clientY,
              target: e.target || e.srcElement
            };
            addActionToList('📸 Captured Before state. Ready for input...', 'vision');
          }
          isCapturing = false;
        });
      }, 50);
    });
  }

  // We trigger interaction logic on mousedown to catch state before click toggles it
  document.addEventListener('mousedown', handleInteraction, true);
  // Also on focus for keyboard-only navigation
  document.addEventListener('focus', (e) => {
    if (e.target && e.target.getBoundingClientRect) {
      const rect = e.target.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        handleInteraction({ clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2, target: e.target });
      }
    }
  }, true);

  // We still capture keyboard submits
  document.addEventListener('keydown', (e) => {
    if (recorderState !== 'recording' || inspectorActive) return;
    if (e.key === 'Enter') {
      // Flush immediately on Enter
      flushPendingAction(() => {
         sendActionToServer('Enter', 'keyboardPress');
      });
    } else if (e.key === 'Tab') {
      // Flush on Tab and record tab
      flushPendingAction(() => {
         sendActionToServer('Tab', 'keyboardPress');
      });
    }
  }, true);

  // Stop recording button override to flush pending action
  const originalClosePopup = closePopup;
  closePopup = function() {
    if (pendingAction) {
       flushPendingAction(() => {
          originalClosePopup();
       });
    } else {
       originalClosePopup();
    }
  };

  // SCROLL — basic page scrolling (no Vision AI needed, scroll is coordinate-based)
  let scrollTimeout = null;
  let lastScrollY = window.scrollY;
  function onScrollHandler() {
    if (recorderState !== 'recording' || inspectorActive) return;
    if (scrollTimeout) clearTimeout(scrollTimeout);
    scrollTimeout = setTimeout(() => {
      const currentScrollY = window.scrollY;
      const diff = currentScrollY - lastScrollY;
      if (Math.abs(diff) > 100) {
        const direction = diff > 0 ? 'down' : 'up';
        sendActionToServer('Page scroll', 'scroll', { direction, distance: Math.abs(diff) });
      }
      lastScrollY = currentScrollY;
    }, 500);
  }
  window.addEventListener('scroll', onScrollHandler, { passive: true });


  // ── Global Visual Page Context ──────────────────────────────────
  // Capture a map of the entire page on load to provide global context to the AI
  let pageContextCaptured = false;
  
  function capturePageContext() {
    if (pageContextCaptured || recorderState !== 'recording') return;
    pageContextCaptured = true;
    
    addActionToList('🗺️ Mapping page context...', 'vision');
    chrome.runtime.sendMessage({ type: 'RECORD_PAGE_CONTEXT' }, (res) => {
      if (res && res.success) {
        addActionToList('✅ Page mapped successfully.', 'vision');
      } else {
        addActionToList('⚠️ Page map failed: ' + (res ? res.error : 'Unknown error'), 'error');
      }
    });
  }

  // Wait for the page to visually settle, then map it
  window.addEventListener('load', () => {
    setTimeout(capturePageContext, 3000);
  });
  
  // If we start recording on an already loaded page
  setTimeout(() => {
    if (document.readyState === 'complete') capturePageContext();
  }, 1000);

  // EC-07 FIX: Re-capture page context on SPA navigation (URL changes without page reload)
  let lastKnownUrl = location.href;
  setInterval(() => {
    if (location.href !== lastKnownUrl) {
      lastKnownUrl = location.href;
      pageContextCaptured = false;
      setTimeout(capturePageContext, 2000);
    }
  }, 1000);

})();
