(function () {
  var KEY = 'nds_cart', REL = window.SHOP_REL || '', MAX_LINES = 12;
  var load = function () { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } };
  var save = function (c) { localStorage.setItem(KEY, JSON.stringify(c)); count(c); };
  var count = function (c) { var el = document.getElementById('cartCount'); if (el) el.textContent = c.reduce(function (s, i) { return s + i.qty; }, 0); };
  var $ = function (id) { return document.getElementById(id); };
  count(load());

  // Category chips on the home page
  document.querySelectorAll('.chips button').forEach(function (b) {
    b.onclick = function () {
      var f = b.getAttribute('data-f');
      document.querySelectorAll('.card').forEach(function (c) { c.hidden = f && c.getAttribute('data-cat') !== f; });
    };
  });

  // Product page
  if ($('add')) {
    var sel = $('variant');
    if (sel.tagName === 'SELECT') sel.onchange = function () { $('price').textContent = '$' + (+sel.selectedOptions[0].dataset.price).toFixed(2); };
    $('add').onclick = function () {
      var c = load(), code = sel.value, q = Math.min(9, Math.max(1, parseInt($('qty').value, 10) || 1));
      var line = c.filter(function (i) { return i.code === code; })[0];
      if (line) line.qty = Math.min(9, line.qty + q);
      else if (c.length >= MAX_LINES) { alert('Your cart is full. Please check out first.'); return; }
      else c.push({ code: code, qty: q });
      save(c); location.href = REL + 'cart.html';
    };
  }

  // Cart page
  if ($('cart')) {
    fetch(REL + 'catalog.json').then(function (r) { return r.json(); }).then(function (cat) {
      var c = load().filter(function (i) { return cat[i.code]; }); save(c);
      var total = function () { return c.reduce(function (s, i) { return s + cat[i.code].pr * i.qty; }, 0); };
      var render = function () {
        $('cart').innerHTML = c.length ? c.map(function (i, n) {
          var x = cat[i.code];
          return '<div class="line"><img src="' + x.img + '" alt=""><div><a href="' + REL + 'p/' + x.s + '.html">' + x.t.replace(/</g, '&lt;') + '</a><small>' + x.v.replace(/</g, '&lt;') + '</small></div>' +
            '<input type="number" min="0" max="9" value="' + i.qty + '" data-n="' + n + '"><b>$' + (x.pr * i.qty).toFixed(2) + '</b></div>';
        }).join('') : '<p>Your cart is empty.</p>';
        $('total').textContent = '$' + total().toFixed(2);
        $('cart').querySelectorAll('input').forEach(function (inp) {
          inp.onchange = function () { var n = +inp.dataset.n, q = Math.min(9, parseInt(inp.value, 10) || 0); if (q) c[n].qty = q; else c.splice(n, 1); save(c); render(); };
        });
        var pp = $('pay-buttons'); if (pp) pp.hidden = !c.length;
      };
      render();
      if (window.paypal && window.paypal.Buttons && $('pay-buttons')) {
        paypal.Buttons({
          createOrder: function (d, actions) {
            var items = c.map(function (i) { var x = cat[i.code]; return { name: (x.t + ' - ' + x.v).slice(0, 127), sku: i.code, quantity: String(i.qty), unit_amount: { currency_code: 'USD', value: x.pr.toFixed(2) } }; });
            var t = total().toFixed(2);
            return actions.order.create({
              purchase_units: [{ custom_id: c.map(function (i) { return i.code + '*' + i.qty; }).join(','), items: items,
                amount: { currency_code: 'USD', value: t, breakdown: { item_total: { currency_code: 'USD', value: t } } } }],
              application_context: { shipping_preference: 'GET_FROM_FILE' }
            });
          },
          onApprove: function (d, actions) {
            return actions.order.capture().then(function () { c = []; save(c); render(); $('pay-buttons').hidden = true; $('done').hidden = false; });
          }
        }).render('#pay-buttons');
      }
    });
  }
})();
