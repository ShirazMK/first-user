// Everything here runs inside the tested page, so each function must be self-contained.

export function installOverlay() {
  if (window !== window.top || window.__firstUser) return;
  const host = document.createElement('first-user-overlay');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647';
  const root = host.attachShadow({ mode: 'closed' });
  const add = (css) => { const el = document.createElement('div'); el.style.cssText = css; root.append(el); return el; };
  const bar = add('position:fixed;right:8px;top:8px;max-width:calc(100vw - 40px);padding:7px 11px;border-radius:6px;background:#17202bee;color:#fff;font:600 14px/1.35 system-ui,sans-serif;display:none');
  const box = add('position:fixed;border:3px solid #e5322d;border-radius:4px;box-shadow:0 0 0 3px #fff;display:none');
  const dot = add('position:fixed;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;background:#2b7cff99;border:2px solid #fff;box-shadow:0 0 0 1px #2b7cff;transition:left .2s,top .2s;display:none');
  const mount = () => { if (document.documentElement && !host.isConnected) document.documentElement.append(host); };
  let activity = 0;
  const watch = () => {
    mount();
    const ob = new MutationObserver((list) => {
      for (const m of list) if (!(m.type === 'attributes' && m.attributeName === 'data-fu-ref')) activity++;
    });
    if (document.body) ob.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    ob.observe(document.documentElement, { attributes: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
  window.__firstUser = {
    say(text, bad) { mount(); bar.textContent = text; bar.style.background = bad ? '#b3201cf5' : '#17202bee'; bar.style.display = text ? 'block' : 'none'; },
    point(x, y) { mount(); dot.style.display = 'block'; dot.style.left = x + 'px'; dot.style.top = y + 'px'; },
    mark(r) {
      mount();
      if (!r) { box.style.display = 'none'; return; }
      Object.assign(box.style, { display: 'block', left: r.x - 5 + 'px', top: r.y - 5 + 'px', width: r.width + 4 + 'px', height: r.height + 4 + 'px' });
    },
    state: () => ({ activity, scroll: Math.round(scrollY), url: location.href }),
  };
}

export function listControls() {
  const nameOf = (el) => {
    const by = (el.getAttribute('aria-labelledby') || '').split(/\s+/).map((i) => i && document.getElementById(i)?.innerText).filter(Boolean).join(' ');
    // A label often wraps its own field; leave the field's own text (such as every dropdown option) out of the name.
    let label = el.labels?.[0];
    if (label) { label = label.cloneNode(true); label.querySelectorAll('select,textarea,button,option').forEach((x) => x.remove()); label = label.textContent; }
    const button = ['submit', 'button'].includes(el.type) && el.tagName === 'INPUT' ? el.value : '';
    return (el.getAttribute('aria-label') || by || label || button || (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) ? '' : el.innerText) ||
      el.querySelector?.('img[alt]')?.alt || el.getAttribute('title') || el.placeholder || el.name || '').trim().replace(/\s+/g, ' ').slice(0, 70);
  };
  const forms = [...document.forms];
  window.__fuNext ??= 1;
  const out = [];
  for (const el of document.querySelectorAll('a[href],button,input,select,textarea,summary,[role=button],[role=tab],[role=menuitem],[role=switch],[role=checkbox],[role=radio],[role=option],[role=menuitemradio],[role=menuitemcheckbox],[onclick],[contenteditable=true]')) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || el.type === 'hidden' || !el.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true })) continue;
    if (!el.dataset.fuRef) el.dataset.fuRef = String(window.__fuNext++);
    const tag = el.tagName.toLowerCase();
    const field = tag === 'select' || tag === 'textarea' || el.isContentEditable || (tag === 'input' && !['submit', 'button', 'reset', 'image'].includes(el.type));
    out.push({
      ref: el.dataset.fuRef, kind: tag === 'a' ? 'link' : field ? 'field' : 'button', type: el.type || tag, name: nameOf(el),
      href: tag === 'a' ? el.href : undefined, disabled: !!el.disabled || el.getAttribute('aria-disabled') === 'true',
      form: el.form ? forms.indexOf(el.form) : -1, required: !!el.required,
      submit: !!el.form && ((tag === 'button' && el.type === 'submit') || (tag === 'input' && ['submit', 'image'].includes(el.type))),
      options: tag === 'select' ? [...el.options].map((o) => o.label).slice(0, 15) : undefined,
      value: field && el.type !== 'password' ? String(el.value ?? '').slice(0, 60) : undefined,
      newTab: el.target === '_blank',
      hint: el.placeholder || undefined, numeric: /^(numeric|decimal)$/.test(el.inputMode) || undefined,
      rejected: field && (el.getAttribute('aria-invalid') === 'true' || el.matches(':user-invalid')) || undefined,
    });
  }
  return out;
}

export function inspectPage() {
  const found = [];
  const vis = (el) => el.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true });
  const sel = (el) => {
    window.__fuNext ??= 1;
    el.dataset.fuRef ||= String(window.__fuNext++);
    return `[data-fu-ref="${el.dataset.fuRef}"]`;
  };
  const short = (s) => (s || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  const all = [...document.body.querySelectorAll('*')];

  for (const img of document.images) {
    if (img.complete && img.naturalWidth === 0 && img.currentSrc && vis(img))
      found.push({ kind: 'broken-image', severity: 'medium', sure: true, title: `Picture doesn't load${img.alt ? `: ${short(img.alt)}` : ''}`, detail: img.currentSrc.slice(0, 200), selector: sel(img), key: img.currentSrc });
  }

  const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  const locked = [document.documentElement, document.body].some((e) => /hidden|clip/.test(getComputedStyle(e).overflowX));
  if (wide > 4 && !locked) {
    const vw = document.documentElement.clientWidth;
    const culprit = all.filter((e) => vis(e) && e.getBoundingClientRect().right > vw + 4).sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right)[0];
    found.push({ kind: 'sideways-scroll', severity: 'medium', sure: true, title: 'Page is wider than the screen, so people have to scroll sideways', detail: `${wide}px too wide on a ${vw}px screen${culprit ? `. Widest part: <${culprit.tagName.toLowerCase()}> "${short(culprit.innerText)}"` : ''}`, selector: culprit && sel(culprit), key: location.pathname });
  }

  for (const el of all) {
    if (el.children.length || !el.textContent.trim() || !vis(el)) continue;
    const text = short(el.textContent);
    if (/^(script|style|code|pre|noscript|textarea|option)$/i.test(el.tagName) || el.closest('code,pre')) continue;
    if (/\[object Object\]|\bNaN\b|\bundefined\b|\{\{.*\}\}|Invalid Date/.test(text) || /^null$/.test(text))
      found.push({ kind: 'raw-value', severity: 'high', sure: true, title: `Broken text shown to people: "${text}"`, detail: 'This looks like a programming value that leaked onto the page.', selector: sel(el), key: text });
    const cs = getComputedStyle(el);
    if (el.clientWidth > 10 && /hidden|clip/.test(cs.overflowX) && cs.textOverflow !== 'ellipsis' && cs.whiteSpace.startsWith('nowrap') && el.scrollWidth > el.clientWidth + 4)
      found.push({ kind: 'cut-text', severity: 'low', sure: true, title: `Text is cut off: "${text}"`, detail: `${el.scrollWidth - el.clientWidth}px of the text is hidden.`, selector: sel(el), key: text });
  }

  for (const el of document.querySelectorAll('[role=menu],[role=listbox],[role=dialog],[role=tooltip],dialog[open],[popover]')) {
    const r = el.getBoundingClientRect(); const vw = document.documentElement.clientWidth;
    const shown = Math.min(r.right, vw) - Math.max(r.left, 0);
    // Mostly on screen but clipped at an edge; a panel parked fully outside is deliberate.
    if (vis(el) && r.height > 5 && shown > r.width / 2 && (r.left < -2 || r.right > vw + 2))
      found.push({ kind: 'cut-popup', severity: 'medium', sure: true, title: `A menu or pop-up is cut off by the ${r.left < -2 ? 'left' : 'right'} edge of the screen`, detail: `"${short(el.innerText)}" sticks out by ${Math.round(Math.max(-r.left, r.right - vw))}px on a ${vw}px wide screen.`, selector: sel(el), key: (el.id || short(el.innerText)) + vw });
  }

  const words = short(document.body.innerText);
  if (!words && ![...document.querySelectorAll('img,svg,canvas,video,iframe')].some(vis))
    found.push({ kind: 'blank-page', severity: 'high', sure: true, title: 'The page is blank', detail: 'No visible text or pictures.', key: location.pathname });
  return found;
}

export function loadingSigns() {
  const vis = (el) => el.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true });
  for (const el of document.querySelectorAll('[aria-busy=true],[role=progressbar],progress,[class*=spinner i],[class*=skeleton i],[class*=loading i],[class*=loader i]')) if (vis(el)) return true;
  return [...document.body.querySelectorAll('*')].some((el) => !el.children.length && vis(el) && /^(loading|please wait|fetching)\b/i.test(el.textContent.trim()));
}
