/* HARMONI Lab shared behaviour: mobile menu, footer year, Formspree forms. */
(function () {
  var ENDPOINT = 'https://formspree.io/f/xgoolwyl';
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  document.querySelectorAll('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });

  var btn = document.getElementById('menu-btn');
  var menu = document.getElementById('mobile-menu');
  if (btn && menu) {
    btn.addEventListener('click', function () {
      var open = menu.classList.toggle('hidden') === false;
      btn.setAttribute('aria-expanded', String(open));
    });
    menu.addEventListener('click', function (e) {
      if (e.target.closest('a')) { menu.classList.add('hidden'); btn.setAttribute('aria-expanded', 'false'); }
    });
  }

  document.querySelectorAll('form[data-form]').forEach(function (form) {
    var scope = form.hasAttribute('data-outer') ? form.parentElement : form;
    var submit = form.querySelector('button[type="submit"]');
    var label = submit ? submit.textContent : '';
    var status = scope.querySelector('[data-status]');

    function setErr(name, msg) {
      var el = scope.querySelector('[data-err="' + name + '"]');
      if (!el) return;
      el.textContent = msg;
      el.classList.toggle('hidden', !msg);
    }
    function say(msg, ok) {
      if (!status) return;
      status.textContent = msg;
      status.className = 'text-xs ' + (ok ? 'text-plum-200' : 'text-red-300');
    }

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (form.elements._gotcha && form.elements._gotcha.value) return;
      var data = { source: document.body.getAttribute('data-source') || 'harmonilab.org' };
      var bad = false;
      ['name', 'email', 'message'].forEach(function (k) {
        var field = form.elements[k];
        if (!field) return;
        var v = field.value.trim();
        var err = !v ? 'Required.' : (k === 'email' && !EMAIL_RE.test(v) ? 'Enter a valid email.' : '');
        setErr(k, err);
        if (err) bad = true;
        data[k] = v;
      });
      if (bad) return;

      if (submit) { submit.disabled = true; submit.textContent = 'Sending...'; }
      if (status) status.classList.add('hidden');
      fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify(data) })
        .then(function (r) {
          if (status) status.classList.remove('hidden');
          if (r.ok) { form.reset(); say(form.getAttribute('data-form') === 'subscribe' ? "You're on the list." : 'Message sent.', true); }
          else say('Something went wrong. Please try again.', false);
        })
        .catch(function () { if (status) status.classList.remove('hidden'); say('Network error. Please try again.', false); })
        .then(function () { if (submit) { submit.disabled = false; submit.textContent = label; } });
    });
  });
})();
