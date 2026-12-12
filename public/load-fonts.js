(function () {
  var doc = document;
  var root = doc.documentElement;
  var FAMILY = 'Material Symbols Outlined';
  var SPEC = '24px "' + FAMILY + '"';

  function show() {
    root.classList.remove('icons-unavailable');
    root.classList.add('fonts-loaded');
  }

  function fallback() {
    if (!root.classList.contains('fonts-loaded')) root.classList.add('icons-unavailable');
  }

  // The icon font is a few MB and is often still downloading on mobile. Never
  // reveal glyphs on a wall-clock timer alone - that is what flashes raw words
  // like "automation"/"error_outline" over the UI. Wait until the actual
  // FontFace reports `loaded`, then reveal once.
  function iconFontReady() {
    if (!doc.fonts || !doc.fonts.forEach) return false;
    var found = false;
    var ready = true;
    doc.fonts.forEach(function (face) {
      var family = String(face.family || '').replace(/["']/g, '').trim();
      if (family === FAMILY) {
        found = true;
        if (face.status !== 'loaded') ready = false;
      }
    });
    return found && ready;
  }

  if (!doc.fonts || !doc.fonts.load) {
    fallback();
    return;
  }

  function attempt(remaining) {
    doc.fonts.load(SPEC, 'home automation tune error_outline schedule')
      .then(function () {
        if (iconFontReady()) {
          show();
        } else if (remaining > 0) {
          setTimeout(function () { attempt(remaining - 1); }, 250);
        } else {
          fallback();
        }
      })
      .catch(function () {
        if (remaining > 0) {
          setTimeout(function () { attempt(remaining - 1); }, 250);
        } else {
          fallback();
        }
      });
  }

  attempt(80); // up to ~20s of polling for slow mobile connections
  setTimeout(fallback, 30000); // Never reveal a failed font as raw words.
})();
