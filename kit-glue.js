/* Syntaxis on snicker-kit, the shared snicker02 desktop controls (loaded from the site root). Every panel section
   (Structure, Rules, Maps, Map, Space group, Script, Shape, Colour, Scene, Render, Solid, Export) becomes a kit section: a floating
   palette on desktop, a tab on phones. The sections rebuild their contents; the kit adopts the new controls.
   MIT License, Copyright (c) 2026 Brad Stefanov (snicker02) */
const $ = (id) => document.getElementById(id);
// shared by the kit glue files: fit a rendered canvas to the size picked in the kit's Export panel and save it
function skFit(src, w, h, smooth) {
  if (src.width === w && src.height === h) return src;
  let cur = src, cw = src.width, ch = src.height;
  if (smooth !== false) {
    while (cw / 2 >= w && ch / 2 >= h) {
      const t = document.createElement('canvas'); t.width = Math.round(cw / 2); t.height = Math.round(ch / 2);
      const g = t.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, t.width, t.height);
      cur = t; cw = t.width; ch = t.height;
    }
  }
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const g = out.getContext('2d'); g.imageSmoothingEnabled = smooth !== false; g.imageSmoothingQuality = 'high';
  g.drawImage(cur, 0, 0, w, h);
  return out;
}
function skSave(canvas, o, base) {
  return new Promise((res, rej) => canvas.toBlob((b) => {
    if (!b) { rej(new Error('encode failed')); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = base + '.' + o.ext;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); res();
  }, o.mime, o.quality));
}

function start() {
  if (!window.SnickerKit) return;   // no kit: the original layout stays
  const X = window.syntaxisKit;
  const park = document.createElement('div'); park.hidden = true; document.body.append(park);
  park.append($('toggleL'), $('toggleR'), $('undo'), $('redo'), $('resetall'), $('shelfbtn'), $('buildbtn'));
  $('apply2').style.display = 'none';
  // Confirm changes sits above the Structure body (that body is rebuilt, the section is not)
  const cl = $('confirm').closest('label'); cl.dataset.wide = '';
  const ss = $('sec-structure'); ss.insertBefore(cl, ss.querySelector('.body'));
  $('sec-export').append(document.querySelector('#panel .foot'));
  const ICONS = { structure: 'layers', rules: 'curve', maps: 'shape', map: 'detail', sg: 'sparkle', hopper: 'shape', iso: 'shape', script: 'detail', shape: 'shape', colour: 'color', scene: 'light', render: 'render', solid: 'detail', export: 'save' };
  const ids = ['structure', 'rules', 'maps', 'map', 'sg', 'hopper', 'iso', 'script', 'shape', 'colour', 'scene', 'render', 'solid', 'export'];
  const sections = ids.map((k) => ({ id: 'sx-' + k, title: $('sec-' + k).querySelector('h2').textContent, icon: ICONS[k], el: $('sec-' + k) }));
  const kit = window.SnickerKit.create({
    app: 'Syntaxis', version: document.querySelector('.ver') ? document.querySelector('.ver').textContent.replace(/^v/, '') : '',
    viewer: $('viewwrap'),
    sections,
    presets: false,
    history: { undo: () => X.undo(), redo: () => X.redo(), state: () => X.history(), keys: false },
    actions: {
      random: () => $('buildbtn').click(),
      reset: () => $('resetall').click(),
      shelf: window.SnickerShelf ? () => $('shelfbtn').click() : null
    },
    export: {
      formats: ['png', 'jpg', 'webp'], maxSize: X.maxDim(),
      source: () => X.size(),
      run: async (o) => {
        try { const c = await X.exportCanvas(o.w, o.h); await skSave(skFit(c, o.w, o.h), o, 'syntaxis'); kit.toast('Saved ' + o.w + ' × ' + o.h); }
        catch (e) { kit.toast('Export failed: ' + e.message); }
      }
    },
    keys: [['Drag', 'Orbit'], ['Shift-drag / two fingers', 'Pan'], ['Scroll / pinch', 'Zoom'], ['B', 'Build (new seed)'], ['1–9', 'Saved views'], ['Enter', 'Apply held changes'], ['?', 'Guide'], ['Ctrl+Z / Ctrl+Y', 'Undo / redo']],
    about: 'IFS structure synth: rules and maps grow a structure (Structure Synth / EisenScript style), rendered as solids, a path trace or a flame. Random is Build (a new seed); Variations breeds mutations. Export uses the current renderer: path-traced and flame renders take a while. Created with help from Claude AI.'
  });
  window.__kit = kit;
  $('helpbtn').textContent = 'Guide';
  ['apply', 'varbtn', 'helpbtn'].forEach((id) => kit.addTop($(id)));
  $('apply').classList.add('primary');
  // the status line (objects, render progress) moves from the old header into the kit's top bar
  // (on phones, where the top bar scrolls sideways, it sits over the top of the view instead)
  const stats = kit.addTop($('stats')); stats.classList.remove('sk-tb'); stats.classList.add('sx-status');
  const slot = stats.parentNode, phone = matchMedia('(max-width: 760px), (max-height: 500px) and (orientation: landscape)');
  const placeStats = () => { if (phone.matches) { $('viewwrap').append(stats); stats.classList.add('sx-onview'); } else { slot.append(stats); stats.classList.remove('sx-onview'); } };
  placeStats(); phone.addEventListener('change', placeStats);
  new MutationObserver(() => { stats.title = stats.textContent; }).observe(stats, { childList: true, subtree: true, characterData: true });
  $('top').style.display = 'none'; $('main').style.display = 'none';
  kit.syncHistory();
}
(function wait(n) { if (window.syntaxisKit) start(); else if (n < 400) setTimeout(() => wait(n + 1), 25); })(0); // no kit if the app couldn't start (e.g. no WebGL): its own error stays visible
