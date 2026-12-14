// Resources: filters, the free-download box (email optional) and the newsletter strip.
(function () {
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function saveEmail(email, resource) {
    var endpoint = document.body.getAttribute('data-newsletter') || '';
    if (!endpoint) { console.info('[resources] newsletter endpoint not set; email not saved'); return Promise.resolve(); }
    // Same Google Apps Script as the scorecard: anything without source=scorecard lands in the "Email list" tab.
    var body = new URLSearchParams({ email: email, source: 'resources: ' + (resource || 'newsletter'), page: location.pathname, website: '' });
    return fetch(endpoint, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() }).catch(function () {});
  }

  function startDownload(href, name) {
    var a = document.createElement('a');
    a.href = href; a.download = name || ''; // an empty name still downloads, using the file's own name
    document.body.appendChild(a); a.click(); a.remove();
  }

  // Filters
  var chips = document.querySelectorAll('.r-chip');
  var cards = document.querySelectorAll('#r-grid .r-card, .r-featured');
  var empty = document.getElementById('r-empty');
  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      var f = chip.getAttribute('data-filter'), shown = 0;
      chips.forEach(function (c) { c.setAttribute('aria-pressed', String(c === chip)); });
      cards.forEach(function (card) {
        var ok = f === 'all' || (' ' + card.getAttribute('data-kinds') + ' ').indexOf(' ' + f + ' ') > -1;
        card.hidden = !ok; if (ok) shown++;
      });
      if (empty) empty.hidden = shown > 0;
    });
  });

  // Free download box. Without JavaScript or <dialog>, the links simply download.
  var dlg = document.getElementById('dl');
  if (dlg && typeof dlg.showModal === 'function') {
    var form = document.getElementById('dl-form');
    var input = document.getElementById('dl-email');
    var err = document.getElementById('dl-error');
    var current = null;
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[data-dl]');
      if (!a) return;
      e.preventDefault();
      current = { href: a.getAttribute('href'), name: a.getAttribute('download') || '', resource: a.getAttribute('data-resource') };
      err.hidden = true;
      dlg.showModal();
      input.focus();
    });
    form.addEventListener('submit', function (e) {
      var submitter = e.submitter;
      if (submitter && submitter.value === 'cancel') return; // close button
      var email = input.value.trim();
      if (email && !EMAIL.test(email)) { e.preventDefault(); err.hidden = false; input.focus(); return; }
      if (current) {
        if (email) saveEmail(email, current.resource);
        startDownload(current.href, current.name);
      }
      input.value = '';
    });
  }

  // Newsletter strip
  var signup = document.querySelector('[data-signup]');
  if (signup) {
    signup.addEventListener('submit', function (e) {
      e.preventDefault();
      var inp = signup.querySelector('input[type=email]');
      var msg = signup.querySelector('.r-signup-msg');
      var email = inp.value.trim();
      msg.hidden = false;
      if (!EMAIL.test(email)) { msg.textContent = "That email doesn't look right. Please check it."; inp.focus(); return; }
      saveEmail(email, 'newsletter').then(function () {
        msg.textContent = "Thanks, you're on the list. You can unsubscribe anytime.";
        inp.value = '';
      });
    });
  }
})();
