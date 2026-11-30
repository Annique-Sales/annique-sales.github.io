const VERSION = '30 Nov 2026 (19)';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const R = n => (n < 0 ? '-R ' : 'R ') + Math.abs(n || 0).toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ' ');
const day = d => d ? new Date(d + 'T12:00').toLocaleDateString('en-ZA', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
const today = () => new Date().toLocaleDateString('en-CA');
const uid = () => crypto.randomUUID();
const num = v => Math.max(0, Number(v) || 0);

let rolled = false; // product list under More: closed until opened
let db = {}, idb, view = ['today'], local = {};
const get = id => db[id] && !db[id].deleted ? db[id] : null;
const all = t => live(db, t);
const settings = () => get('settings') || {};

// ---- storage
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const store = mode => idb.transaction('kv', mode).objectStore('kv');
async function load() {
  const open = indexedDB.open('anique', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('kv');
  idb = await req(open);
  db = await req(store('readonly').get('db')) || {};
  local = await req(store('readonly').get('local')) || {};
}
const persist = () => Promise.all([req(store('readwrite').put(db, 'db')), req(store('readwrite').put(local, 'local'))])
  .catch(e => say('NOT SAVED: ' + e.message));
const getFile = id => req(store('readonly').get('file:' + id));
const setFile = (id, data) => req(store('readwrite').put(data, 'file:' + id));
const dropFile = id => req(store('readwrite').delete('file:' + id));
function put(type, rec) {
  const id = rec.id || uid();
  db[id] = { ...rec, id, type, updatedAt: Math.max(Date.now(), (db[id]?.updatedAt || 0) + 1) };
  local.dirty = true;
  persist();
  return db[id];
}
const setOpening = (productId, qty) => put('adjust', { id: 'open-' + productId, productId, qty, note: 'Opening stock', date: get('open-' + productId)?.date || today() });
const remove = r => put(r.type, { ...r, deleted: true });

let timer;
function say(t) { $('#msg').textContent = t; clearTimeout(timer); timer = setTimeout(() => $('#msg').textContent = '', 4000); }
function go(...v) { view = v; render(); scrollTo(0, 0); }

// ---- small builders
const btn = (label, act, tip, cls = '', arg = '') => `<button type="button" class="${cls}" data-act="${act}" data-arg="${esc(arg)}" data-tip="${esc(tip)}">${esc(label)}</button>`;
const field = (label, name, value = '', type = 'text', extra = '') => `<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" ${type === 'number' ? 'step="0.01" min="0" inputmode="decimal"' : ''} ${extra}></label>`;
const finder = `<input type="search" data-find placeholder="Find a product…" aria-label="Find a product">`;
const pickList = (sel, keep = () => true) => { const l = byName('product').filter(p => p.id === sel || keep(p)); return options(l.map(p => p.out ? { ...p, name: p.name + ' (out of stock)' } : p), sel, l.length ? 'Choose…' : 'No match'); };
const options = (list, sel, blank) => (blank ? `<option value="">${blank}</option>` : '') + list.map(x => `<option value="${esc(x.id)}" ${x.id === sel ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
const byName = t => all(t).sort((a, b) => a.name.localeCompare(b.name));
const clientName = o => db[o.clientId]?.name || '?';
const supplierOf = id => db[id]?.supplier || 'Annique';
const tag = s => `<span class="tag ${['Delivered', 'Paid', 'Nothing due', 'Cancelled'].includes(s) ? 'ok' : 'warn'}">${s}</span>`;
const ago = date => { const n = days(date, today()); return n === 1 ? '1 day' : n + ' days'; };
const late = o => overdue(o, today()) ? `<span class="tag warn">Overdue: due ${day(o.due)}</span>` : '';
const oldest = list => list.sort((a, b) => a.date.localeCompare(b.date) || a.no.localeCompare(b.no));
const orderCard = o => `<div class="card"><div class="row"><b>${esc(o.no)} · ${esc(clientName(o))}</b><span>${R(total(o))}</span></div>
  <div class="row"><span>${tag(status(db, o))} ${tag(payStatus(db, o))} <span class="muted">${o.mode === 'drop' ? 'dropship' : 'bulk'} · ${day(o.date)}${o.lines.some(left) ? ' · ' + ago(o.date) + ' open' : ''}</span> ${late(o)}</span>${btn('Open', 'go', 'Deliver, take payment, make the invoice', '', 'order:' + o.id)}</div></div>`;
function summary() {
  const rows = monthly(db).slice(0, 12), mon = m => new Date(m + '-15').toLocaleDateString('en-ZA', { month: 'short', year: 'numeric' });
  if (!rows.length) return empty('Nothing yet.');
  return `<div class="card wide-table"><table><tr><th>Month</th><th class="n">Orders</th><th class="n">Sales</th><th class="n">Received</th><th class="n">Refunds</th><th class="n">Profit</th><th class="n">Bought</th><th class="n">Paid supplier</th></tr>
    ${rows.map(x => `<tr><td>${mon(x.month)}</td><td class="n">${x.orders}</td><td class="n">${R(x.sales)}</td><td class="n">${R(x.received)}</td><td class="n">${R(x.refunded)}</td><td class="n">${R(x.profit)}${x.noCost ? '*' : ''}</td><td class="n">${R(x.bought)}</td><td class="n">${R(x.supplier)}</td></tr>`).join('')}</table>
    <p class="muted">Sales, profit and bought by order date; money by payment date. ${rows.some(x => x.noCost) ? '* Some items have no cost yet, so profit is too high.' : ''}</p>${btn('Summary CSV', 'csvsummary', 'Open in Excel or Numbers')}</div>`;
}
const empty = t => `<p class="muted">${t}</p>`;

// ---- screens
const screens = {
  today() {
    const orders = oldest(all('order')), owed = orders.filter(o => balance(db, o) > 0), s = stock(db);
    const owing = all('buy').filter(b => buyTotal(b) > buyPaid(db, b)), refunds = orders.filter(o => balance(db, o) < 0);
    const low = all('product').filter(p => p.reorder > 0 && s[p.id].onHand - s[p.id].promised + s[p.id].onWay <= p.reorder);
    const by = st => orders.filter(o => status(db, o) === st);
    const dup = orders.map(o => o.no).filter((n, i, a) => a.indexOf(n) !== i);
    const block = (title, items, html) => `<h2>${title} (${items.length})</h2>` + (items.map(html).join('') || empty('Nothing.'));
    return ['Today', `
      ${GOOGLE_CLIENT_ID && local.synced && Date.now() - local.synced > 864e5 ? `<div class="card warn">Last sync ${stamp(local.synced)}. Sync before entering new records.</div>` : ''}
      ${Object.values(db).some(mine) && !(Date.now() - local.backup < 7 * 864e5) ? `<div class="card row"><span class="warn">${local.backup ? 'Last backup ' + stamp(local.backup) : 'No backup made yet'}. Sync is not a backup.</span>${btn('Back up now', 'backup', 'Save a data file somewhere safe')}</div>` : ''}
      ${local.dirty ? `<div class="card row"><span class="warn">Changes not yet ${GOOGLE_CLIENT_ID ? 'synced' : 'backed up'}.</span>${GOOGLE_CLIENT_ID ? btn('Sync now', 'sync', 'Merge with the Google Drive file', 'primary') : btn('Back up', 'backup', 'Save a data file', 'primary')}</div>` : ''}
      ${dup.length ? `<div class="card warn">Two orders share number ${esc(dup.join(', '))} (made on two devices before a sync).</div>` : ''}
      ${btn('+ New order', 'go', 'Capture a WhatsApp order', 'primary', 'edit:')}
      <div class="card"><div class="row">Clients owe you<b>${R(owed.reduce((t, o) => t + balance(db, o), 0))}</b></div><div class="row">You owe supplier<b>${R(owing.reduce((t, b) => t + buyTotal(b) - buyPaid(db, b), 0))}</b></div></div>
      ${block('Overdue deliveries', orders.filter(o => overdue(o, today())), orderCard)}
      ${block('To order from supplier', by('To order'), orderCard)}
      ${block('Awaiting supplier', [...by('Ordered'), ...by('Confirmed')], orderCard)}
      ${block('Ready to deliver', by('Ready to deliver'), orderCard)}
      ${block('Clients still to pay', owed, o => `<div class="card row"><span>${esc(o.no)} · ${esc(clientName(o))} · <b>${R(balance(db, o))}</b> <span class="muted">${ago(o.date)} since order</span></span>${btn('Open', 'go', 'Record a payment', '', 'order:' + o.id)}</div>`)}
      ${refunds.length ? block('Refunds due', refunds, o => `<div class="card row"><span>${esc(o.no)} · ${esc(clientName(o))} · <b>${R(-balance(db, o))}</b></span>${btn('Open', 'go', 'Record the refund', '', 'order:' + o.id)}</div>`) : ''}
      ${block('Low stock', low, p => `<div class="card">${esc(p.name)}: ${s[p.id].onHand} on hand</div>`)}`];
  },
  orders() {
    const list = all('order').sort((a, b) => b.no.localeCompare(a.no));
    return ['Orders', btn('+ New order', 'go', 'Capture a WhatsApp order', 'primary', 'edit:') + '<h2>All orders</h2>' + (list.map(orderCard).join('') || empty('No orders yet. Add products under More first.'))];
  },
  edit(id) {
    const o = get(id) || { lines: [{ qty: 1 }], mode: 'bulk', date: today() };
    const locked = o.supplied || o.lines.some(l => l.done) || !!o.id && all('buy').some(b => b.orderId === o.id);
    const lock = locked ? 'disabled' : '';
    const line = l => `<div class="row lines card">${id ? '' : '<label>Find<input type="search" data-pick placeholder="Name or code"></label>'}<label class="wide">Product<select name="productId" ${id ? 'disabled' : ''}>${pickList(l.productId)}</select></label>${field('Qty', 'qty', l.qty, 'number', lock + ' step="1"')}${field('Price each', 'price', l.price, 'number', id ? 'readonly' : '')}</div>`;
    return [id ? 'Edit ' + o.no : 'New order', `<form data-form="order" data-id="${esc(id)}">
      <label>Client<select name="clientId">${options(byName('client'), o.clientId, 'New client…')}</select></label>
      ${byName('product').length ? '' : `<div class="card warn">No products on this device yet, so the product list is empty.${listError ? ' Download failed: ' + esc(listError) + '.' : ''} ${btn('Download price list', 'getlist', 'Needs internet')}</div>`}
      ${o.clientId ? '' : field('New client name', 'newClient') + field('New client phone', 'phone', '', 'tel') + field('New client email', 'email', '', 'email')}
      ${field('Order date', 'date', o.date, 'date', 'required')}
      ${field('Promised delivery date (optional)', 'due', o.due, 'date')}
      <label>Supply<select name="mode" ${lock}><option value="bulk">Bulk: comes to you, you deliver</option><option value="drop" ${o.mode === 'drop' ? 'selected' : ''}>Dropship: supplier delivers to client</option></select></label>
      ${id ? `<p class="muted">Order placed: products and prices are fixed.${locked ? ' Already ordered or delivered, so quantities are fixed too.' : ''}</p>` : `<p class="muted">${listedText()}</p>`}
      <div id="lines">${o.lines.map(line).join('')}</div><template id="line">${line({ qty: 1 })}</template>
      ${id ? '' : btn('+ Another item', 'addline', 'Add a product line')}
      ${field('Delivery fee charged to client (R)', 'fee', o.fee, 'number')}
      ${field('Delivery cost to you (R)', 'deliveryCost', o.deliveryCost, 'number')}
      <div class="card row" aria-live="polite"><b>Order total</b><b data-total></b></div>
      <button class="primary" data-tip="Save this order">Save order</button></form>`];
  },
  order(id) {
    const o = get(id); if (!o) return screens.orders();
    const st = status(db, o), ready = allocate(db)[o.id];
    const pays = all('payment').filter(p => p.orderId === id);
    const free = o.mode === 'bulk' && !o.lines.some(l => l.done) && !o.supplied && !pays.length, credit = -balance(db, o);
    return [o.no, `<div class="card"><b>${esc(clientName(o))}</b> <span class="muted">${esc(db[o.clientId]?.phone)}</span><br>${tag(st)} ${tag(payStatus(db, o))}
      <table><tr><th>Item</th><th class="n">Qty</th><th class="n">Delivered</th><th class="n">Amount</th></tr>
      ${o.lines.map((l, i) => `<tr><td>${esc(l.name)}${ready ? `<div class="muted">${ready[i]} ready</div>` : ''}</td><td class="n">${l.qty}</td><td class="n">${l.done || 0}</td><td class="n">${R(l.qty * l.price)}</td></tr>`).join('')}</table>
      ${(o.changes || []).map(c => `<div class="muted">${day(c.date)}: ${esc(c.text)}</div>`).join('')}
      <div class="row">Delivery fee<span>${R(o.fee)}</span></div><div class="row"><b>Total</b><b>${R(total(o))}</b></div><div class="row">Paid<span>${R(paid(db, o))}</span></div><div class="row"><b>${credit > 0 ? 'Refund due to client' : 'Balance due'}</b><b>${R(Math.abs(balance(db, o)))}</b></div><div class="row muted">Your profit<span>${o.lines.every(l => l.cost) ? R(profit(o)) : 'type what you pay first'}</span></div></div>
      <div class="row">${btn('Preview invoice', 'preview', 'Check it before sending', '', id)}${btn('Invoice (PDF)', 'invoice', 'Save, send or print the PDF', 'primary', id)}${btn('Copy invoice text', 'invoicetext', 'Paste into WhatsApp', '', id)}${o.changes ? '' : btn('Edit', 'go', 'Change this order', '', 'edit:' + id)}${o.lines.some(l => l.done) || pays.length || all('buy').some(b => b.orderId === id) ? '' : btn('Delete', 'delorder', 'Only before ordering, delivery or payment', '', id)}</div>
      ${o.mode === 'drop' && st === 'To order' ? '<h2>Dropship</h2>' + btn('Order from supplier', 'go', 'Check prices and record the supplier order', '', 'drop:' + id) : ''}
      ${o.mode === 'drop' && st !== 'To order' && st !== 'Delivered' ? empty('Mark confirmation and delivery under Buy.') : ''}
      ${o.mode === 'bulk' && st !== 'Delivered' ? `<h2>Deliver to client</h2>${free && consolidate(db, [id]).every(c => !c.toOrder) ? btn('Use stock on hand', 'usestock', 'Supply from stock, nothing to order', '', id) : ''}<form data-form="deliver" data-id="${esc(id)}">${o.lines.map((l, i) => left(l) ? field('Delivering now: ' + esc(l.name), 'q' + i, ready?.[i] || 0, 'number', `step="1" max="${left(l)}"`) : '').join('')}${o.supplied ? '<button data-tip="Takes these out of stock">Record delivery</button>' : empty('Order it under Buy first.')}</form>` : ''}
      <h2>Payments from client</h2>${pays.map(p => `<div class="card row"><span>${day(p.date)} · ${p.amount < 0 ? 'Refund ' + R(-p.amount) : R(p.amount)}</span>${btn('Remove', 'delpay', 'Remove a payment entered by mistake', '', p.id)}</div>`).join('') || empty('None recorded.')}
      <form data-form="pay" data-id="${esc(id)}" class="card">${field('Amount received (R)', 'amount', Math.max(0, balance(db, o)) || '', 'number', 'required')}${field('Date', 'date', today(), 'date', 'required')}<button data-tip="Money seen in the bank account">Record payment</button></form>
      ${credit > 0 ? `<form data-form="refund" data-id="${esc(id)}" class="card"><b>Refund due: ${R(credit)}</b>${field('Amount refunded (R)', 'amount', credit, 'number', 'required')}${field('Date', 'date', today(), 'date', 'required')}<button data-tip="Money paid back to the client">Record refund</button></form>` : ''}
      ${st === 'Cancelled' ? '' : `<details class="card"><summary data-tip="Client cancelled, or brought items back">Cancel or return items</summary><form data-form="cancel" data-id="${esc(id)}">
        ${o.lines.map((l, i) => l.qty ? field(`${esc(l.name)}: how many to cancel or return (of ${l.qty})`, 'c' + i, 0, 'number', `step="1" min="0" max="${l.qty}"`) : '').join('')}
        ${field('Delivery fee after the change (R)', 'fee', o.fee || 0, 'number')}${field('Reason', 'reason', '', 'text', 'required')}
        <p class="muted">Items not yet delivered are cancelled first. Returned bulk items go back into stock.${o.mode === 'drop' ? ' Dropship: tell the supplier too.' : ''}</p>
        <div class="row">${btn('Whole order', 'cancelall', 'Fill in every item and no delivery fee', '', id)}<button data-tip="Lowers the order total">Cancel or return</button></div></form></details>`}
      ${proofs(id)}`];
  },
  buy() {
    const w = waiting(db).sort((a, b) => a.no.localeCompare(b.no));
    const buys = all('buy').sort((a, b) => b.date.localeCompare(a.date));
    return ['Buy', `<h2>Bulk: tick client orders to combine</h2>
      <form data-form="pick">${w.map(o => `<label class="card"><input type="checkbox" name="o" value="${esc(o.id)}" checked> ${esc(o.no)} · ${esc(clientName(o))}<div class="muted">${o.lines.map(l => `${left(l)} × ${esc(l.name)}`).join(', ')}</div></label>`).join('')}
      ${w.length ? '<button class="primary" data-tip="Total the quantities and check prices">Consolidate and check prices</button>' : empty('No bulk orders waiting.')}</form>
      <h2>Supplier orders</h2>${buys.map(b => `<div class="card"><div class="row"><b>${esc(b.supplier)} · ${day(b.date)}</b><span>${R(buyTotal(b))}</span></div>
        <span class="muted">${b.drop ? 'Dropship to ' + esc(clientName(db[b.orderId] || {})) : 'Bulk'} · ${b.confirmed ? 'confirmed' : 'not confirmed'} · ${R(buyPaid(db, b))} paid${!b.closed && b.lines.some(l => (l.done || 0) < l.qty) ? ' · ' + ago(b.date) + ' waiting' : ''}</span>
        <div class="row">${btn('Open', 'go', 'Confirm, receive, record payment', '', 'supply:' + b.id)}</div></div>`).join('') || empty('None yet.')}`];
  },
  check(...ids) { return priceCheck(consolidate(db, ids), ids.join(','), ''); },
  drop(id) {
    const o = get(id);
    return priceCheck(o.lines.map(l => ({ productId: l.productId, wanted: l.qty, free: 0, toOrder: l.qty })), id, id);
  },
  supply(id) {
    const b = get(id); if (!b) return screens.buy();
    const open = !b.closed && b.lines.some(l => (l.done || 0) < l.qty);
    const ready = Object.entries(allocate(db)).filter(([, q]) => q.some(n => n));
    const short = waitingShort();
    return [`${b.supplier} order`, `<div class="card"><span class="muted">${day(b.date)} · ${b.drop ? 'dropship' : 'bulk'}</span>
      <table><tr><th>Item</th><th class="n">Ordered</th><th class="n">${b.drop ? 'Delivered' : 'Received'}</th><th class="n">Cost</th></tr>${b.lines.map(l => `<tr><td>${esc(l.name)}</td><td class="n">${l.qty}</td><td class="n">${l.done || 0}</td><td class="n">${R(l.qty * l.cost)}</td></tr>`).join('')}</table>
      <div class="row"><b>Total</b><b>${R(buyTotal(b))}</b></div></div>
      <div class="row">${btn('Order sheet (PDF)', 'sheet', 'No client names', '', id)}${btn('Copy order text', 'sheettext', 'Paste into an email or WhatsApp', '', id)}${buyPaid(db, b) || b.lines.some(l => l.done) || b.drop && b.confirmed ? '' : btn('Delete', 'delbuy', 'Only before payment or delivery', '', id)}</div>
      <form data-form="supply" data-id="${esc(id)}" class="card">${proofTick('confirmed', "Supplier's email confirmation received", 'Order confirmation', b.confirmed, id)}
      ${b.drop || !open ? '' : b.lines.map((l, i) => l.qty > (l.done || 0) ? field('Received now: ' + esc(l.name), 'q' + i, 0, 'number', 'step="1"') : '').join('')}
      ${!b.drop && open ? '<label><input type="checkbox" name="closed"> Nothing more is coming on this order</label>' : ''}
      ${b.drop && open ? proofTick('delivered', 'Email confirms delivery to the client', 'Delivery confirmation', false, id, b.orderId) : ''}
      <button class="primary" data-tip="Save confirmation and goods">Save</button></form>
      <h2>Payments to supplier</h2>${b.paid ? `<div class="card row"><span>${day(b.date)} · ${R(b.paid)} <span class="muted">(total from before dated payments)</span></span></div>` : ''}${all('payment').filter(p => p.buyId === id).sort((x, y) => x.date.localeCompare(y.date)).map(p => `<div class="card row"><span>${day(p.date)} · ${R(p.amount)}</span>${btn('Remove', 'delpay', 'Remove a payment entered by mistake', '', p.id)}</div>`).join('')}
      <div class="row muted">Still to pay<span>${R(buyTotal(b) - buyPaid(db, b))}</span></div>
      <form data-form="buypay" data-id="${esc(id)}" class="card">${field('Amount paid (R)', 'amount', Math.max(0, money2(buyTotal(b) - buyPaid(db, b))) || '', 'number', 'required')}${field('Date', 'date', today(), 'date', 'required')}<button data-tip="Money paid to the supplier">Record payment</button></form>
      ${proofs(id)}
      ${b.drop ? '' : `<h2>Who gets what</h2>${ready.map(([oid, q]) => `<div class="card row"><span><b>${esc(clientName(db[oid]))}</b>: ${db[oid].lines.map((l, i) => q[i] ? `${q[i]} × ${esc(l.name)}` : '').filter(Boolean).join(', ')}</span>${btn('Open', 'go', 'Record the delivery', '', 'order:' + oid)}</div>`).join('') || empty('Nothing received for clients yet.')}
      <h2>Still short</h2>${short.map(([o, t]) => `<div class="card warn">${esc(clientName(o))}: ${t}</div>`).join('') || empty('No one.')}`}`];
  },
  stock() {
    const s = stock(db), moves = all('adjust');
    const busy = p => p.reorder > 0 || s[p.id].onHand || s[p.id].onWay || s[p.id].promised || moves.some(a => a.productId === p.id);
    const list = byName('product');
    return ['Stock', btn('+ Item not in the product list', 'go', 'For example loose single units bought before a pack special', '', 'product::stock') + (list.length ? finder + '<p class="muted">Shows products you hold or have ordered. Find any other to enter its stock.</p>' : '') + list.map(p => {
      const x = s[p.id], open = get('open-' + p.id);
      const history = moves.filter(a => a.productId === p.id).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt);
      return `<div class="card" data-stock="${esc(p.id)}" data-name="${esc(p.name.toLowerCase())}" ${busy(p) || list.length < 15 ? '' : 'data-idle hidden'}><b>${esc(p.name)}</b><div class="row"><span>On hand <b>${x.onHand}</b></span><span>Promised ${x.promised}</span><span>On the way ${x.onWay}</span><span>Reorder at ${p.reorder || 0}</span></div>
      <form data-form="opening" data-id="${esc(p.id)}" class="row"><label>Opening stock<input name="qty" type="number" min="0" step="1" required value="${open ? open.qty : ''}"></label><button data-tip="Count when you started using the app. Saving again replaces it">Save opening</button></form>
      <form data-form="adjust" data-id="${esc(p.id)}" class="row"><select name="kind" aria-label="Type of adjustment"><option value="add">Add</option><option value="remove">Remove</option><option value="count">Counted on shelf</option></select>
      <input name="qty" type="number" min="0" step="1" required placeholder="Quantity" aria-label="Quantity">
      <select name="reason" aria-label="Reason">${['Stock count', 'Damaged', 'Expired', 'Gift or sample', 'Own use', 'Client return', 'Advanced client delivery', 'Correction'].map(r => `<option>${r}</option>`).join('')}</select>
      <input name="note" placeholder="Note (optional)" aria-label="Note"><button data-tip="Change the quantity on hand and keep a record of why">Adjust</button></form>
      ${history.length ? `<details><summary>History (${history.length})</summary>${history.map(a => `<div class="row"><span>${day(a.date)} · <b>${a.qty > 0 ? '+' : ''}${a.qty}</b> · ${esc(a.note)}</span>${btn('Remove', 'deladjust', 'Undo an entry made by mistake', '', a.id)}</div>`).join('')}</details>` : ''}</div>`;
    }).join('') || empty('Add products under More.')];
  },
  more() {
    const cfg = settings();
    return ['More', `${btn('Help and user manual', 'help', 'How to use the app', '', 'start')}<h2>Data</h2><div class="card row">
      ${GOOGLE_CLIENT_ID ? btn('Sync with Google Drive', 'sync', 'Merge this device with the Drive file', 'primary') : '<span class="muted">Drive sync is not set up yet.</span>'}
      ${local.synced ? `<span class="muted">Last synced ${stamp(local.synced)} with ${esc(local.account)}</span>` : GOOGLE_CLIENT_ID ? '<span class="warn">This device has never synced. Sync before typing anything.</span>' : ''}
      ${btn('Back up', 'backup', 'Save a data file')}<label data-tip="Replaces everything on this device">Restore <input type="file" id="restore" accept=".json,application/json"></label>
      ${btn('Orders CSV', 'csvorders', 'Open in Excel or Numbers')}${btn('Stock CSV', 'csvstock', 'Open in Excel or Numbers')}</div>
      <h2>Monthly summary</h2>${summary()}
      <h2>Price list from annique.com</h2><div class="card">${btn('Update price list now', 'importlist', 'It also updates by itself when online. Needs internet')}<div class="muted" data-imported>${listedText()}</div></div>
      <h2>Products</h2>${btn('+ Product', 'go', 'Add a product', '', 'product:')}${btn('Price list (PDF)', 'pricelist', 'For clients: no costs shown')}${btn('Copy price list', 'pricetext', 'Paste into WhatsApp')}<div class="muted" data-pricelist></div>
      <details data-roll ${rolled ? 'open' : ''}><summary data-tip="Show or hide the product list">Product list (${all('product').length})</summary>${finder}${byName('product').map(p => `<div class="card row" data-name="${esc((p.name + ' ' + (p.code || '')).toLowerCase())}"><span>${esc(p.name)}${p.out ? ' <span class="warn">(out of stock on website)</span>' : ''}<div class="muted">${hiddenFromClients(p) ? "Not on client price list · " : ""}Advertised ${R(p.price)} · ${p.cost ? 'you pay ' + R(p.cost) : '<span class="warn">type what you pay</span>'} · checked ${day(p.checked) || 'never'}</div></span><span>${all('doc').some(x => x.parentId === p.id) ? btn('Picture', 'viewdoc', 'Show or share the newest photo or poster', '', all('doc').filter(x => x.parentId === p.id).sort((a, b) => b.updatedAt - a.updatedAt)[0].id) : ''} ${btn('Edit', 'go', 'Change this product', '', 'product:' + p.id)}</span></div>`).join('')}</details>
      <h2>Clients</h2>${byName('client').map(c => `<div class="card row"><span>${esc(c.name)}<div class="muted">${[c.phone, c.email, c.address].filter(Boolean).map(esc).join(' · ')}</div></span>${btn('Edit', 'go', 'Change this client', '', 'client:' + c.id)}</div>`).join('') || empty('Clients are added with their first order.')}
      <p class="muted">App version ${VERSION} · ${all('product').length} products on this device</p>
      <h2>Invoice settings</h2><form data-form="settings" class="card">
      ${field('Business name', 'name', cfg.name)}${field('Contact details', 'contact', cfg.contact)}
      ${field('Bank', 'bank', cfg.bank ?? 'Capitec')}${field('Account holder', 'holder', cfg.holder)}${field('Account number', 'account', cfg.account, 'text', 'inputmode="numeric"')}${field('Branch code', 'branch', cfg.branch)}
      <label>Logo (PNG, JPG or SVG, under 500 kB)<input type="file" name="logo" accept="image/*"></label>
      <button data-tip="Shown on invoices">Save settings</button></form>`];
  },
  product(id, back) {
    const p = get(id) || { supplier: 'Annique' };
    return [id ? 'Edit product' : 'New product', `<form data-form="product" data-id="${esc(id)}" data-back="${esc(back || '')}"><div class="card">${field('Annique website link', 'link', p.link, 'url', 'placeholder="https://annique.com/products/…"')}${btn('Get from link', 'fetchlink', 'Fill in name, code, price and picture. Needs internet')}<div class="muted" data-found></div><input type="hidden" name="image"></div>${field('Name', 'name', p.name, 'text', 'required')}${field('Product code', 'code', p.code)}${field('Supplier', 'supplier', p.supplier)}${field('Advertised price, client pays (R)', 'price', p.price, 'number', 'required')}${field('You pay supplier (R), can be filled in later', 'cost', p.cost || '', 'number')}${field('Reorder level (0 = no warning)', 'reorder', p.reorder, 'number')}<label><input type="checkbox" name="show" ${hiddenFromClients({ ...p, name: p.name || '' }) ? '' : 'checked'}> Show on the client price list</label>${id ? '' : field('Opening stock (units you have now)', 'opening', '', 'number', 'step="1"') + `<label>Photo or promo poster (optional)<input type="file" name="picture" accept="image/*,application/pdf"></label><label>It is a<select name="kind">${PICTURES.map(k => `<option>${k}</option>`).join('')}</select></label>`}<button class="primary" data-tip="Save product">Save</button></form>${id ? proofs(id) : ''}`];
  },
  client(id) {
    const c = get(id); if (!c) return screens.more();
    return ['Edit client', `<form data-form="client" data-id="${esc(id)}">${field('Name', 'name', c.name, 'text', 'required')}${field('Phone', 'phone', c.phone, 'tel')}${field('Email', 'email', c.email, 'email')}${field('Delivery address', 'address', c.address)}<button class="primary" data-tip="Save client">Save</button></form>`];
  },
};

function waitingShort() {
  const a = allocate(db);
  return Object.entries(a).map(([id, q]) => [db[id], db[id].lines.map((l, i) => left(l) > q[i] ? `${left(l) - q[i]} × ${esc(l.name)}` : '').filter(Boolean).join(', ')]).filter(x => x[1]);
}

const GMAIL_LABEL = 'Annique';
const gmailUrl = 'https://mail.google.com/mail/u/0/#label/' + GMAIL_LABEL;
const KINDS = ['Order confirmation', 'Payment confirmation', 'Delivery confirmation'];
const PICTURES = ['Product photo', 'Promo poster', 'Other'];
function proofs(parent) {
  const product = db[parent]?.type === 'product';
  const list = all('doc').filter(d => d.parentId === parent).sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt);
  return `<div id="proofs"><h2>${product ? 'Photos and posters' : 'Confirmations'}</h2>${list.map(d => `<div class="card row"><span><b>${esc(d.kind)}</b><div class="muted">${day(d.date)} · ${d.gmail ? 'in Gmail' : 'file in app'}${d.note ? ' · ' + esc(d.note) : ''}</div></span>
    <span>${d.gmail ? `<a href="${gmailUrl}" target="_blank" rel="noopener">Open Gmail label</a>` : btn('View', 'viewdoc', 'Look at the photo or PDF', '', d.id)} ${btn('Remove', 'deldoc', 'Delete this entry', '', d.id)}</span></div>`).join('') || empty('None saved.')}
    <form data-form="proof" data-id="${esc(parent)}" class="card"><label>Type<select name="kind">${(product ? PICTURES : KINDS).map(k => `<option>${k}</option>`).join('')}</select></label>
    ${field(product ? 'Note (for example, promotion end date)' : 'Note (email subject, reference)', 'note')}
    <label data-tip="Take a photo, or pick a saved screenshot or PDF">Photo or file<input type="file" name="file" accept="image/*,application/pdf"></label>
    ${product ? '' : `<label><input type="checkbox" name="gmail"> The email is filed in my Gmail label “${GMAIL_LABEL}”</label>`}
    <button data-tip="${product ? 'Attach to this product' : 'Attach to this order'}">${product ? 'Save picture or file' : 'Save confirmation'}</button></form></div>`;
}
// A tick needs a photo or file behind it; a Gmail note alone does not count.
const hasProof = (kind, ...parents) => all('doc').some(d => !d.gmail && d.kind === kind && parents.includes(d.parentId));
const proofTick = (name, label, kind, ticked, ...parents) => {
  const ok = ticked || hasProof(kind, ...parents);
  return `<label><input type="checkbox" name="${name}" data-proof="${kind}" data-parents="${esc(parents.join(' '))}" ${ticked ? 'checked' : ''} ${ok ? '' : 'disabled'}> ${label}<span class="warn" ${ok ? 'hidden' : ''}><br>First add a photo or file as “${kind}” under Confirmations below.</span></label>`;
};
// refresh only the list and the ticks: other half-typed forms on the screen are left alone
function refreshProofs(parent) {
  $('#proofs').outerHTML = proofs(parent);
  $$('[data-proof]').forEach(box => {
    const ok = box.checked || hasProof(box.dataset.proof, ...box.dataset.parents.split(' '));
    box.disabled = !ok;
    box.parentElement.querySelector('.warn').hidden = ok;
  });
}

const readDataUrl = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
function toBlob(data) {
  const [head, b64] = data.split(',');
  return new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: head.slice(5, head.indexOf(';')) });
}
const fileName = d => `annique-doc-${d.id}.${d.pdf ? 'pdf' : 'jpg'}`;
// Photos are shrunk to keep storage and sync small; text stays readable at 1600 px.
async function prepare(file) {
  if (file.type === 'application/pdf') {
    if (file.size > 3e6) throw new Error('PDF is over 3 MB. Take a screenshot of it instead.');
    return readDataUrl(file);
  }
  const img = await createImageBitmap(file).catch(() => { throw new Error('This file is not a photo or PDF the app can read.'); });
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.75);
}

async function lookup(text) {
  const where = anniqueLink(text);
  if (!where) throw new Error('Paste a product link from annique.com.');
  const r = await fetch(where.data, { cache: 'no-store' }).catch(() => { throw new Error('Could not reach annique.com. Check the internet connection.'); });
  if (!r.ok) throw new Error('That product was not found on annique.com.');
  return { ...anniqueProduct(await r.json(), where.variant), link: where.link };
}

const LIST = 'https://annique.com/collections/all/products.json';
// Website data keeps the record's own timestamp, so it can never overwrite something you typed on another device.
const putWeb = (old, rec) => db[rec.id] = { ...old, ...rec, type: 'product', updatedAt: old?.updatedAt ?? 1 };
let refreshing, listError = '';
// AbortSignal.timeout needs iOS 16
const timeout = ms => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
function refreshList() {
  return refreshing ||= (async () => {
    const list = [];
    for (let page = 1; page <= 20; page++) {
      const r = await fetch(`${LIST}?limit=250&page=${page}`, { cache: 'no-store', signal: timeout(8000) });
      if (!r.ok) throw new Error('annique.com answered ' + r.status);
      const { products } = await r.json();
      if (!products.length) break;
      list.push(...products);
    }
    if (!list.length) throw new Error('No products found on annique.com');
    const { add, change } = planImport(db, list);
    const moved = change.filter(c => c.old.price !== c.price);
    add.forEach(x => putWeb(null, { ...x, supplier: 'Annique', cost: 0, reorder: 0 }));
    change.forEach(c => putWeb(c.old, { id: c.old.id, price: c.price, code: c.code, link: c.link, out: c.out, image: c.image }));
    local.listed = Date.now();
    await persist();
    const gone = change.filter(c => c.gone).length;
    return `${list.length} products checked: ${add.length} new, ${gone ? gone + ' no longer on the website, ' : ''}${moved.length} price changes${moved.length ? ' (' + moved.slice(0, 5).map(c => `${c.old.name}: ${R(c.old.price)} to ${R(c.price)}`).join('; ') + ')' : ''}.`;
  })().then(r => { listError = ''; return r; }, e => { listError = e.message; throw e; }).finally(() => refreshing = null);
}
const listedText = () => local.listed ? 'Price list from website: ' + stamp(local.listed) : 'Price list not yet downloaded from the website';
const stale = minutes => !local.listed || Date.now() - local.listed > minutes * 6e4;
// Before a new order: bring prices up to date. Never blocks the order.
async function newOrder() {
  if (stale(10)) {
    say('Checking current prices…');
    try { if (!navigator.onLine) throw new Error(); await refreshList(); say(listedText()); }
    catch { say('Could not check prices. ' + listedText() + '.'); }
  }
  go('edit', '');
}

async function saveDoc(parentId, kind, note, data) {
  const id = uid();
  if (data) {
    if (!isProof(data)) throw new Error('This file could not be saved.');
    await setFile(id, data); // file first: never a record without its file
  }
  put('doc', { id, parentId, kind, note, gmail: !data, pdf: !!data?.startsWith('data:application/pdf'), date: today() });
}

function priceCheck(lines, ids, dropId) {
  return ['Check today\'s prices', `<p class="muted">Look up each price on the consultant hub. Type the new one if it changed, then tick it.</p>
    <form data-form="place" data-ids="${esc(ids)}" data-drop="${esc(dropId)}">${lines.map(l => { const p = db[l.productId]; return `<div class="card" data-line="${esc(l.productId)}"><b>${esc(p.name)}</b> <span class="muted">${esc(supplierOf(p.id))}</span>
      <div class="muted">Clients want ${l.wanted}, free stock ${l.free}. Last: you pay ${R(p.cost)}, advertised ${R(p.price)} (${day(p.checked) || 'never checked'})</div>
      <div class="row lines">${field('Order qty', 'qty', l.toOrder, 'number', 'step="1"')}${field('You pay today', 'cost', p.cost || '', 'number', 'required')}${field('Advertised today', 'price', p.price, 'number', 'required')}</div>
      ${p.link ? btn('Check price online', 'checkonline', 'Advertised price from annique.com', '', p.id) + '<div class="muted" data-online></div>' : ''}<div class="warn" data-diff></div><label><input type="checkbox" required> Checked on the hub today</label></div>`; }).join('')}
    <button class="primary" data-tip="Creates one order per supplier">Record supplier order</button></form>`];
}

// running total while capturing; same sum as total() once saved
function showTotal() {
  const out = $('[data-total]');
  if (!out) return;
  const val = (el, n) => num(el.querySelector(`[name=${n}]`).value);
  const lines = $$('#lines > .lines').filter(row => row.querySelector('[name=productId]').value)
    .map(row => ({ qty: Math.floor(val(row, 'qty')), price: val(row, 'price') }));
  out.textContent = R(total({ lines, fee: val($('main'), 'fee') }));
}
function render() {
  typed = false;
  const [name, ...args] = view;
  rolled = $('[data-roll]')?.open ?? rolled; // keep the list as it was left
  const [title, html] = screens[name](...args);
  $('#title').textContent = title;
  $('main').innerHTML = html;
  showTotal();
  prepareLogo();
  $('#logo').hidden = false;
  $('#logo').src = logoSource();
  const tab = { edit: 'orders', order: 'orders', check: 'buy', drop: 'buy', supply: 'buy', product: 'more', client: 'more' }[name] || name;
  $('nav').innerHTML = [['today', 'Today', 'What needs doing'], ['orders', 'Orders', 'Client orders'], ['buy', 'Buy', 'Supplier orders'], ['stock', 'Stock', 'What you hold'], ['more', 'More', 'Products, settings, backup']]
    .map(([k, l, tip]) => `<button type="button" data-act="go" data-arg="${k}" data-tip="${tip}" ${k === tab ? 'aria-current="page"' : ''}>${l}</button>`).join('');
}

// ---- documents
let logoJpeg = null, logoFor;
// the logo is converted ahead of time: sharing must start straight from the tap
// your own upload wins over the built-in brand logo
const logoSource = () => settings().logo?.startsWith('data:image/') ? settings().logo : 'logo.png';
async function prepareLogo() {
  const src = logoSource();
  if (src === logoFor) return;
  logoFor = src;
  logoJpeg = null;
  const img = new Image();
  img.src = src;
  await img.decode().catch(() => {});
  if (!img.width) return;
  const k = Math.min(1, 600 / img.width), c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.max(1, Math.round(img.height * k)) });
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  logoJpeg = { bytes: atob(c.toDataURL('image/jpeg', 0.85).split(',')[1]), width: c.width, height: c.height };
}
// Phones and tablets open the share sheet (Save to Files, WhatsApp, Mail, Print); computers download.
// Resolves true once shared or saved, false if cancelled.
let again; // a share the phone refused because the tap was too long ago
function deliver(bytes, name, type = 'application/pdf') {
  const file = new File([bytes], name, { type });
  const save = () => { download(name, file, type); say('Saved ' + name); return true; };
  if (!(matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] }))) return Promise.resolve(save());
  const share = () => navigator.share({ files: [file] }).then(() => true, e => e.name === 'AbortError' ? false : e.name === 'NotAllowedError' ? ask() : save());
  const ask = () => new Promise(ok => {
    again = () => share().then(ok);
    const d = $('#help');
    d.innerHTML = `<div class="helpbar">${btn('Close', 'closehelp', 'Back to your work')}</div><p>${esc(name)} is ready.</p>${btn('Send or save', 'again', 'Opens the share sheet', 'primary')}`;
    d.showModal();
  });
  return share();
}
// Small JPEG for the price list. Your own photo wins over the website picture; kept on the device for offline use.
async function thumb(p) {
  const own = all('doc').filter(d => d.parentId === p.id && !d.pdf && !d.gmail && d.kind === 'Product photo').sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const source = own ? own.id : p.image;
  if (!source) return null;
  const kept = await getFile('thumb:' + p.id);
  if (kept?.source === source) return kept;
  try {
    let blob;
    if (own) blob = toBlob(await getFile(own.id));
    else {
      const url = new URL(p.image, 'https://annique.com');
      if (!['cdn.shopify.com', 'annique.com'].includes(url.hostname)) return null;
      url.searchParams.set('width', '160');
      const r = await fetch(url, { signal: timeout(8000) });
      if (!r.ok) throw new Error(r.status);
      blob = await r.blob();
    }
    const img = await createImageBitmap(blob), k = Math.min(1, 120 / Math.max(img.width, img.height));
    const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(img.width * k)), height: Math.max(1, Math.round(img.height * k)) });
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    const made = { source, bytes: atob(c.toDataURL('image/jpeg', 0.8).split(',')[1]), width: c.width, height: c.height };
    await setFile('thumb:' + p.id, made);
    return made;
  } catch { return kept || null; } // offline or picture gone: the line prints without it
}
let ready; // the built price list waiting to be shared
const safe = s => s.replace(/[\\/:*?"<>|]/g, ' ').trim();
const copy = t => navigator.clipboard.writeText(t).then(() => say('Copied.'), () => say('Could not copy.'));
const noBank = () => !(settings().name && settings().account) && !say('Add your name and account number first: More, Invoice settings.');
const bankLines = c => [c.bank, c.holder, c.account && 'Account ' + c.account, c.branch && 'Branch ' + c.branch].filter(Boolean);
const head = (title, ...sub) => { const c = settings(); return [{ left: title, size: 18, bold: true }, { left: c.name || '', bold: true }, { left: c.contact || '' }, ...sub.map(left => ({ left }))]; };
const NUMS = [370, 460, 553]; // right edges: qty, price, amount
const cols = (left, cells, more) => ({ left, cells: cells.map((t, i) => [String(t), NUMS[NUMS.length - cells.length + i]]), ...more });
function invoiceRows(o) {
  const c = db[o.clientId] || {};
  return [...head('INVOICE', `${o.no}   ${day(o.date)}`),
    { left: 'To: ' + (c.name || ''), gap: 10 }, ...[c.address, c.phone, c.email].filter(Boolean).map(left => ({ left })),
    cols('Item', ['Qty', 'Price', 'Amount'], { bold: true, rule: true, gap: 14 }),
    ...o.lines.filter(l => l.qty).map(l => cols(l.name, [l.qty, R(l.price), R(l.qty * l.price)], { gap: 3 })),
    ...(o.fee ? [cols('Delivery', ['', '', R(o.fee)], { gap: 3 })] : []),
    cols('', ['Total', R(total(o))], { rule: false, gap: 12 }), cols('', ['Paid', R(paid(db, o))]),
    { left: (balance(db, o) < 0 ? 'Refund due to you: ' : 'Balance due: ') + R(Math.abs(balance(db, o))), size: 18, bold: true, gap: 8, rule: true },
    { left: bankLines(settings()).join('  -  '), gap: 10 }, { left: 'Payment reference: ' + o.no, bold: true, size: 12 }];
}
const invoiceText = o => [`${settings().name || ''} invoice ${o.no} (${day(o.date)})`, ...o.lines.filter(l => l.qty).map(l => `${l.qty} x ${l.name}: ${R(l.qty * l.price)}`), o.fee ? 'Delivery: ' + R(o.fee) : '', 'Total: ' + R(total(o)), 'Paid: ' + R(paid(db, o)), (balance(db, o) < 0 ? 'Refund due to you: ' : 'Balance due: ') + R(Math.abs(balance(db, o))), ...bankLines(settings()), 'Payment reference: ' + o.no].filter(Boolean).join('\n');
const sheetText = b => [`Order ${day(b.date)} - ${b.supplier}`, ...b.lines.map(l => `${l.qty} x ${l.name} @ ${R(l.cost)}`), 'Total: ' + R(buyTotal(b))].join('\n');
const priceText = () => ['Price list ' + day(today()), ...byName('product').filter(onPriceList).map(p => `${p.name}: ${R(p.price)}`)].join('\n');

function download(name, content, type) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([content], { type })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
// Leading =+-@ would run as a formula in a spreadsheet.
const csv = rows => '﻿' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/^([=+\-@\t\r])(?![\d.]*$)/, "'$1").replace(/"/g, '""')}"`).join(',')).join('\r\n');
const dataFile = files => JSON.stringify({ app: 'anique', saved: new Date().toISOString(), records: db, files });
async function allFiles() {
  const files = {};
  for (const d of all('doc').filter(d => !d.gmail)) { const f = await getFile(d.id); if (f) files[d.id] = f; }
  return files;
}

// ---- Google Drive sync: download, merge, upload one file. Only runs when asked and online.
// shortcut: two devices pressing Sync in the same second can lose the earlier upload until its next sync.
const DRIVE_FILE = 'annique-sales-data.json';
let gis;
function loadGis() {
  return gis ||= new Promise((ok, no) => {
    const s = Object.assign(document.createElement('script'), { src: 'https://accounts.google.com/gsi/client', onload: ok, onerror: () => { gis = null; s.remove(); no(new Error('No internet connection.')); } });
    document.head.append(s);
  });
}
function token() {
  return loadGis().then(() => new Promise((ok, no) => google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID, scope: 'https://www.googleapis.com/auth/drive.file',
    hint: local.account,
    callback: r => r.access_token ? ok(r.access_token) : no(new Error('Sign-in was not completed.')),
    error_callback: () => no(new Error('Sign-in window closed or blocked. Tap Sync again.')),
  }).requestAccessToken()));
}
let syncing = false, typed = false;
const stamp = t => new Date(t).toLocaleString('en-ZA', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
async function sync() {
  if (syncing) return say('Sync is already running.');
  if (!navigator.onLine) return say('No internet. Your records are safe on this device; sync later.');
  syncing = true;
  try {
    say('Syncing… keep the app open.');
    const t = await token();
    const api = async (url, opt = {}) => {
      const r = await fetch('https://www.googleapis.com/' + url, { ...opt, cache: 'no-store', headers: { Authorization: 'Bearer ' + t, ...opt.headers } });
      if (!r.ok) throw new Error(r.status === 401 ? 'Google sign-in expired. Tap Sync again.' : r.status === 403 ? 'Google refused access. Allow Drive access, and check storage is not full.' : 'Google Drive error ' + r.status);
      return r;
    };
    // wrong-account guard: records must never go to a different person's Drive by accident
    const account = (await (await api('drive/v3/about?fields=user(emailAddress)')).json()).user.emailAddress;
    if (local.account && account !== local.account && !confirm(`This device syncs with ${local.account}, but you signed in as ${account}. Switch to ${account}?`))
      throw new Error('Wrong Google account. Sign in as ' + local.account + '.');
    const list = async () => (await (await api(`drive/v3/files?q=${encodeURIComponent(`name='${DRIVE_FILE}' and trashed=false`)}&orderBy=createdTime&fields=files(id)`)).json()).files;
    const version = async id => (await (await api(`drive/v3/files/${id}?fields=version`)).json()).version;
    let files = await list();
    if (!files.length && local.synced && !confirm('The data file is no longer in your Google Drive. Create it again from the records on this device?'))
      throw new Error('Stopped. Check the bin in Google Drive.');
    let done = false;
    // shortcut: Drive has no "write only if unchanged", so re-check the version just before writing; a write in that last instant is merged at the next sync.
    for (let attempt = 0; attempt < 3 && !done; attempt++) {
      const id = files[0]?.id || (await (await api('drive/v3/files', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: DRIVE_FILE }) })).json()).id;
      const seen = await version(id);
      let remote = {};
      // more than one data file (two devices set up at once): read them all
      for (const f of files) {
        const text = await (await api(`drive/v3/files/${f.id}?alt=media`)).text();
        // empty = an earlier first sync that broke off. Anything unreadable stops the sync and is not overwritten.
        if (text) remote = merge(remote, parseData(text));
      }
      const both = Object.values(remote).some(mine) && Object.values(db).some(mine);
      if (!local.synced && both && !Object.values(db).some(r => mine(r) && remote[r.id]) && !confirm('This device and Google Drive already hold different records. Combining them may list products or clients twice. Back up first if unsure. Combine now?'))
        throw new Error('Stopped. Nothing was changed.');
      db = merge(db, remote); // read db only now, so entries made while downloading are kept
      await persist();
      if (await version(id) !== seen) { files = await list(); continue; }
      local.dirty = false; // edits made during the upload set it again
      await api(`upload/drive/v3/files/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: dataFile() });
      done = true;
    }
    if (!done) throw new Error('Another device is syncing. Wait a minute and tap Sync again.');
    local.account = account;
    // records are safe first; a photo that fails must not undo them
    const failed = await syncFiles(api);
    if (failed) local.dirty = true;
    else local.synced = Date.now();
    await persist();
    if (!typed) render(); // never wipe a half-typed form
    say(failed ? `Records synced, but ${failed} photo or PDF did not. Tap Sync again.` : 'Synced with Google Drive.');
  } catch (e) { local.dirty = true; await persist(); say('Sync failed: ' + e.message); }
  finally { syncing = false; }
}

// shortcut: a removed confirmation stays in Drive; add trashing if the folder gets cluttered.
async function syncFiles(api) {
  const there = {};
  let page = '';
  do {
    const r = await (await api(`drive/v3/files?q=${encodeURIComponent('trashed=false')}&pageSize=1000&fields=nextPageToken,files(id,name)&pageToken=${page}`)).json();
    r.files.forEach(f => there[f.name] = f.id);
    page = r.nextPageToken || '';
  } while (page);
  let failed = 0;
  for (const d of all('doc').filter(d => !d.gmail)) try {
    const name = fileName(d), have = await getFile(d.id);
    if (have && !there[name]) {
      const bound = 'annique' + uid(), blob = toBlob(have);
      await api('upload/drive/v3/files?uploadType=multipart', { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + bound },
        body: new Blob([`--${bound}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify({ name })}\r\n--${bound}\r\nContent-Type: ${blob.type}\r\n\r\n`, blob, `\r\n--${bound}--`]) });
    } else if (!have && there[name]) {
      const blob = await (await api(`drive/v3/files/${there[name]}?alt=media`)).blob();
      const data = await readDataUrl(new Blob([blob], { type: d.pdf ? 'application/pdf' : 'image/jpeg' }));
      if (!isProof(data)) throw new Error('damaged');
      await setFile(d.id, data);
    }
  } catch { failed++; }
  return failed;
}

// ---- actions
const actions = {
  go: a => { const [v, id = '', back] = a.split(':'); if (v === 'edit' && !id) return newOrder(); go(v, ...(['edit', 'product', 'client', 'order', 'supply', 'drop'].includes(v) ? [id] : []), ...(back ? [back] : [])); },
  addline: () => $('#lines').append($('#line').content.cloneNode(true)),
  delorder: id => { if (confirm('Delete this order?')) { remove(db[id]); go('orders'); } },
  delpay: id => { if (confirm('Remove this payment?')) { remove(db[id]); render(); } },
  delbuy: id => {
    if (!confirm('Delete this supplier order?')) return;
    const b = db[id];
    remove(b);
    (b.orderIds || []).forEach(o => { if (get(o) && !db[o].lines.some(l => l.done) && !live(db, 'buy').some(x => !x.drop && x.orderIds?.includes(o))) put('order', { ...db[o], supplied: false }); });
    go('buy');
  },
  deladjust: id => { if (confirm('Remove this stock entry?')) { remove(db[id]); render(); } },
  cancelall: id => {
    const f = $(`[data-form=cancel]`);
    db[id].lines.forEach((l, i) => { if (f.elements['c' + i]) f.elements['c' + i].value = l.qty; });
    f.elements.fee.value = 0;
  },
  usestock: id => { put('order', { ...db[id], supplied: true }); render(); },
  // same rows as the PDF, so what you see is what gets sent
  preview: id => {
    if (noBank()) return;
    const d = $('#help');
    d.innerHTML = `<div class="helpbar">${btn('Close', 'closehelp', 'Back to the order')}${btn('Send or save the PDF', 'invoice', 'Share sheet on phone, download on computer', 'primary', id)}</div>
      <div class="paper"><img src="${logoSource()}" alt="Logo">${invoiceRows(db[id]).map(r => `<div class="pv${r.bold ? ' b' : ''}${r.size >= 18 ? ' big' : ''}${r.rule ? ' rule' : ''}"${r.gap ? ' style="margin-top:10px"' : ''}><span>${esc(r.left)}</span>${(r.cells || []).map(([t]) => `<span class="n">${esc(t)}</span>`).join('')}</div>`).join('')}</div>`;
    d.showModal();
  },
  invoice: id => noBank() || deliver(makePdf(invoiceRows(db[id]), logoJpeg), safe(`${db[id].no} ${clientName(db[id])}`) + '.pdf'),
  invoicetext: id => copy(invoiceText(db[id])),
  sheet: id => {
    const b = db[id];
    deliver(makePdf([...head('ORDER', day(b.date), 'Supplier: ' + b.supplier), cols('Item', ['Qty', 'Price'], { bold: true, rule: true, gap: 14 }),
      ...b.lines.map(l => cols(l.name, [l.qty, R(l.cost)], { gap: 3 })), cols('', ['Total', R(buyTotal(b))], { bold: true, gap: 12 })], logoJpeg), `Supplier order ${b.date}.pdf`);
  },
  sheettext: id => copy(sheetText(db[id])),
  pricelist: async () => {
    const note = $('[data-pricelist]');
    // products saved by an earlier version have no picture address yet: fetch the list first
    if (navigator.onLine && (stale(10) || all('product').some(p => p.link && p.image === undefined))) {
      note.textContent = 'Updating the list…';
      await refreshList().catch(() => {});
    }
    const list = byName('product').filter(onPriceList);
    if (!list.length) return say('There are no products yet. Update the price list first.');
    const pictures = [];
    for (let i = 0; i < list.length; i += 8) {
      note.textContent = `Getting pictures… ${i} of ${list.length}`;
      pictures.push(...await Promise.all(list.slice(i, i + 8).map(thumb)));
    }
    const missing = pictures.filter(x => !x).length;
    ready = makePdf([...head('PRICE LIST', day(today())), cols('Product', ['Price'], { bold: true, rule: true, gap: 14 }),
      ...list.map((p, i) => cols(p.name, [R(p.price)], { gap: 6, img: pictures[i], indent: true }))], logoJpeg);
    // gathering pictures takes too long for the phone to open the share sheet by itself
    note.innerHTML = `${list.length} products${missing ? `, ${missing} without a picture (connect to the internet and tap Price list (PDF) again)` : ''}. ${btn('Send or save the PDF', 'sendlist', 'Share sheet on phone, download on computer', 'primary')}`;
  },
  sendlist: () => deliver(ready, `Price list ${today()}.pdf`),
  pricetext: () => copy(priceText()),
  sync,
  help: id => {
    const d = $('#help');
    d.innerHTML = `<div class="helpbar">${btn('Close', 'closehelp', 'Back to your work', 'primary')}${btn('Manual (PDF)', 'manual', 'Save, send or print the whole manual')}
      <select id="helpgo" aria-label="Help topic">${HELP.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></div>${manualHtml()}`;
    if (!d.open) d.showModal(); // a dialog keeps a half-typed order behind it
    const topic = id || HELP_FOR[view[0]] || 'start';
    $('#helpgo').value = topic;
    d.querySelector('#help-' + topic).scrollIntoView();
  },
  closehelp: () => $('#help').close(),
  getlist: async () => {
    say('Downloading…');
    try { say(await refreshList()); } catch (e) { say('Download failed: ' + e.message); }
    go('edit', '');
  },
  importlist: async () => {
    const note = $('[data-imported]');
    note.textContent = 'Downloading…';
    try {
      const result = await refreshList();
      render();
      $('[data-imported]').textContent = result;
    } catch (e) { note.textContent = 'Could not update: ' + (e.name === 'TypeError' ? 'no connection to annique.com' : e.message) + '. ' + listedText() + '.'; }
  },
  fetchlink: async () => {
    const f = $('main form[data-form=product]'), note = f.querySelector('[data-found]'), el = n => f.querySelector(`[name=${n}]`);
    note.textContent = 'Looking up…';
    try {
      const x = await lookup(el('link').value);
      const same = all('product').find(p => p.id !== f.dataset.id && (p.link === x.link || x.code && p.code === x.code));
      el('link').value = x.link; el('name').value = x.name; el('code').value = x.code; el('price').value = x.price; el('image').value = x.image;
      note.textContent = `Found: ${x.name}, ${R(x.price)}${x.available ? '' : ' (shown as out of stock)'}. Check it, type what you pay, then Save.${same ? ' You already have this product: ' + same.name + '.' : ''}`;
    } catch (e) { note.textContent = e.message; }
  },
  checkonline: async (id) => {
    const row = $(`[data-line="${id}"]`), note = row.querySelector('[data-online]');
    note.textContent = 'Looking up…';
    try {
      const x = await lookup(db[id].link), price = row.querySelector('[name=price]');
      price.value = x.price;
      price.dispatchEvent(new Event('input', { bubbles: true }));
      note.textContent = `Website today: ${R(x.price)}${x.available ? '' : ', out of stock'}. Still check what you pay on the hub.`;
    } catch (e) { note.textContent = e.message; }
  },
  viewdoc: async id => {
    const data = await getFile(id);
    if (!isProof(data)) return say('This file is not on this device yet. Sync to fetch it.');
    const d = $('#help');
    d.innerHTML = `<div class="helpbar">${btn('Close', 'closehelp', 'Back to your work', 'primary')}${btn('Share or save', 'sharedoc', 'Send or keep a copy', '', id)}</div>${data.startsWith('data:image/') ? `<img class="proof" src="${data}" alt="${esc(db[id].kind)}">` : '<p>PDF document. Use Share or save to open it.</p>'}`;
    d.showModal();
  },
  sharedoc: async id => {
    const blob = toBlob(await getFile(id)), file = new File([blob], fileName(db[id]), { type: blob.type });
    if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {});
    download(file.name, blob, blob.type);
  },
  deldoc: async id => {
    const doc = db[id], parent = doc.parentId;
    // the last file behind a tick stays until a replacement is added
    const parentsOf = b => doc.kind === 'Delivery confirmation' ? [b.id, b.orderId] : [b.id];
    const backs = b => !doc.gmail && parentsOf(b).includes(parent) && (doc.kind === 'Order confirmation' && b.confirmed
      || doc.kind === 'Delivery confirmation' && b.drop && b.lines.every(l => l.done >= l.qty));
    const others = b => all('doc').some(d => d.id !== id && !d.gmail && d.kind === doc.kind && parentsOf(b).includes(d.parentId));
    if (all('buy').some(b => backs(b) && !others(b))) return say('This file backs a tick. Add the replacement first, then take this one off.');
    if (!confirm('Remove this file?')) return;
    remove(db[id]);
    await dropFile(id);
    refreshProofs(parent);
  },
  again: () => { $('#help').close(); again?.(); },
  manual: async () => {
    const r = await fetch('help/manual.pdf').catch(() => null);
    if (!r?.ok) return say('Manual not available offline yet. Open the app online once.');
    deliver(await r.arrayBuffer(), 'Annique Sales - User Manual.pdf');
  },
  backup: async () => { if (!await deliver(dataFile(await allFiles()), `annique-backup-${today()}.json`, 'application/json')) return say('Backup NOT saved.'); local.backup = Date.now(); if (!GOOGLE_CLIENT_ID) local.dirty = false; await persist(); if (view[0] === 'today') render(); },
  csvsummary: () => deliver(csv([['Month', 'Orders', 'Sales', 'Received', 'Refunds', 'Profit', 'Items without cost', 'Bought', 'Paid supplier'], ...monthly(db).map(x => [x.month, x.orders, x.sales, x.received, x.refunded, x.profit, x.noCost, x.bought, x.supplier])]), `summary-${today()}.csv`, 'text/csv'),
  csvorders: () => deliver(csv([['Invoice', 'Date', 'Client', 'Supply', 'Status', 'Total', 'Paid', 'Balance', 'Profit'], ...all('order').map(o => [o.no, o.date, clientName(o), o.mode, status(db, o), total(o), paid(db, o), balance(db, o), profit(o)])]), `orders-${today()}.csv`, 'text/csv'),
  csvstock: () => { const s = stock(db); deliver(csv([['Product', 'On hand', 'Promised', 'On the way', 'Reorder level', 'Cost', 'Price'], ...byName('product').map(p => [p.name, s[p.id].onHand, s[p.id].promised, s[p.id].onWay, p.reorder || 0, p.cost, p.price])]), `stock-${today()}.csv`, 'text/csv'); },
};

const forms = {
  order(f, d, id) {
    const old = get(id);
    const lines = [...f.querySelectorAll('#lines > .lines')].map((row, i) => {
      const v = n => row.querySelector(`[name=${n}]`).value, productId = v('productId'), p = db[productId], prev = old?.lines[i]?.productId === productId ? old.lines[i] : null;
      return p && { productId, name: prev?.name || p.name, qty: Math.floor(num(v('qty'))), price: prev ? prev.price : v('price') === '' ? p.price : num(v('price')), cost: prev?.cost ?? p.cost, done: prev?.done || 0 };
    }).filter(l => l && l.qty);
    if (!lines.length) return say('Choose at least one product and quantity.');
    let clientId = d.get('clientId');
    if (!clientId) {
      if (!d.get('newClient')?.trim()) return say('Choose a client or type a new name.');
      clientId = put('client', { name: d.get('newClient').trim(), phone: d.get('phone'), email: d.get('email').trim() }).id;
    }
    const o = put('order', { ...old, no: old?.no || nextNo(db), clientId, date: d.get('date'), due: d.get('due'), mode: d.get('mode') || old.mode, lines, fee: num(d.get('fee')), deliveryCost: num(d.get('deliveryCost')) });
    go('order', o.id);
  },
  deliver(f, d, id) {
    const o = db[id], s = stock(db), use = {};
    const q = o.lines.map((l, i) => Math.floor(num(d.get('q' + i))));
    // any client may be served first, as long as the goods are physically there
    if (o.lines.some((l, i) => q[i] > left(l) || (use[l.productId] = (use[l.productId] || 0) + q[i]) > s[l.productId].onHand)) return say('Not enough stock on hand for that.');
    put('order', { ...o, lines: o.lines.map((l, i) => ({ ...l, done: (l.done || 0) + q[i] })) });
    render();
  },
  pay(f, d, id) {
    const amount = num(d.get('amount'));
    if (!amount) return say('Type the amount received.');
    put('payment', { orderId: id, amount, date: d.get('date') });
    render();
  },
  refund(f, d, id) {
    const amount = num(d.get('amount')), credit = -balance(db, db[id]);
    if (!(amount > 0)) return say('Type the amount refunded.');
    if (amount > credit + 0.001) return say(`The refund due is only ${R(credit)}.`);
    put('payment', { orderId: id, amount: -amount, date: d.get('date') });
    render();
  },
  buypay(f, d, id) {
    const amount = num(d.get('amount'));
    if (!amount) return say('Type the amount paid.');
    put('payment', { buyId: id, amount, date: d.get('date') });
    render();
  },
  cancel(f, d, id) {
    const o = db[id], n = o.lines.map((l, i) => Math.floor(num(d.get('c' + i))));
    if (!n.some(Boolean) && num(d.get('fee')) === (o.fee || 0)) return say('Type how many to cancel or return.');
    let lines;
    try { lines = cancelLines(o, n); } catch (e) { return say(e.message); }
    const what = o.lines.map((l, i) => n[i] ? `${n[i]} × ${l.name}` : '').filter(Boolean).join(', ') || 'delivery fee changed';
    if (!confirm(`Cancel or return ${what}?`)) return;
    put('order', { ...o, lines, fee: num(d.get('fee')), changes: [...(o.changes || []), { date: today(), text: `Cancelled or returned: ${what}. Reason: ${d.get('reason').trim()}` }] });
    render();
  },
  pick(f, d) {
    if (!d.getAll('o').length) return say('Tick at least one order.');
    go('check', ...d.getAll('o'));
  },
  place(f) {
    const drop = f.dataset.drop, ids = f.dataset.ids.split(',');
    const bySupplier = {};
    f.querySelectorAll('[data-line]').forEach(row => {
      const v = n => num(row.querySelector(`[name=${n}]`).value), productId = row.dataset.line, p = db[productId];
      const cost = v('cost'), qty = Math.floor(v('qty'));
      put('product', { ...p, cost, price: v('price'), checked: today() });
      ids.forEach(id => { const o = db[id]; if (o.lines.some(l => l.productId === productId && !l.done)) put('order', { ...o, lines: o.lines.map(l => l.productId === productId && !l.done ? { ...l, cost } : l) }); });
      if (qty) (bySupplier[supplierOf(productId)] ||= []).push({ productId, name: p.name, qty, cost, done: 0 });
    });
    if (drop && !Object.keys(bySupplier).length) return say('Order quantity is zero.');
    if (!drop) ids.forEach(id => put('order', { ...db[id], supplied: true }));
    Object.entries(bySupplier).forEach(([supplier, lines]) => put('buy', { supplier, date: today(), drop: !!drop, orderId: drop, orderIds: drop ? [] : ids, lines, paid: 0, confirmed: false }));
    go('buy');
  },
  supply(f, d, id) {
    const b = db[id], done = !!d.get('delivered');
    if (d.get('confirmed') && !b.confirmed && !hasProof('Order confirmation', id)) return say('Add the order confirmation photo or file first.');
    if (done && !hasProof('Delivery confirmation', id, b.orderId)) return say('Add the delivery confirmation photo or file first.');
    const extra = b.drop ? [] : b.lines.map((l, i) => ({ ...l, n: Math.floor(num(d.get('q' + i))) - (l.qty - (l.done || 0)) })).filter(x => x.n > 0);
    if (extra.length && !confirm(`More than ordered: ${extra.map(x => `${x.n} extra ${x.name}`).join(', ')}. Add the extra to stock?`)) return;
    extra.forEach(x => put('adjust', { productId: x.productId, qty: x.n, note: 'Extra received on supplier order', date: today() }));
    const lines = b.lines.map((l, i) => ({ ...l, done: done ? l.qty : Math.min(l.qty, (l.done || 0) + Math.floor(num(d.get('q' + i)))) }));
    put('buy', { ...b, confirmed: !!d.get('confirmed'), lines, closed: b.closed || !!d.get('closed') });
    if (done) {
      const o = db[b.orderId], got = new Set(b.lines.map(l => l.productId));
      put('order', { ...o, lines: o.lines.map(l => got.has(l.productId) ? { ...l, done: l.qty } : l) });
    }
    say('Saved.');
    render();
  },
  opening(f, d, id) {
    setOpening(id, Math.floor(num(d.get('qty'))));
    say('Opening stock saved.');
    render();
  },
  adjust(f, d, id) {
    const n = Math.floor(num(d.get('qty'))), have = stock(db)[id].onHand, kind = d.get('kind');
    const qty = kind === 'count' ? n - have : kind === 'remove' ? -n : n;
    if (kind === 'remove' && n > have) return say(`Only ${have} on hand.`);
    if (!qty) return say('No change in stock.');
    put('adjust', { productId: id, qty, note: [d.get('reason'), d.get('note').trim()].filter(Boolean).join(': '), date: today() });
    render();
  },
  async product(f, d, id) {
    const file = d.get('picture');
    let picture = null;
    try { if (file?.size) picture = await prepare(file); } // read it first, so a bad file leaves the form as it is
    catch (e) { return say('NOT SAVED: ' + e.message); }
    const image = d.get('image'), has = all('doc').some(x => x.parentId === id);
    let kind = d.get('kind') || 'Product photo';
    if (!picture && image && !has) { // website picture; the product is saved even if this fails
      try { picture = await prepare(await (await fetch(image)).blob()); kind = 'Product photo'; }
      catch { say('Product saved without the website picture.'); }
    }
    const code = d.get('code').trim();
    const p = put('product', { ...get(id || (code && webId(code))), id: id || (code ? webId(code) : undefined), name: d.get('name').trim(), supplier: d.get('supplier').trim() || 'Annique', price: num(d.get('price')), cost: num(d.get('cost')), reorder: Math.floor(num(d.get('reorder'))), code: d.get('code').trim(), link: anniqueLink(d.get('link'))?.link || '', hide: !d.get('show') });
    if (num(d.get('opening'))) setOpening(p.id, Math.floor(num(d.get('opening'))));
    all('order').filter(o => o.lines.some(l => l.productId === p.id && !l.cost)).forEach(o => put('order', { ...o, lines: o.lines.map(l => l.productId === p.id && !l.cost ? { ...l, cost: p.cost } : l) }));
    if (picture) await saveDoc(p.id, kind, '', picture).catch(e => say('Product saved, picture NOT saved: ' + e.message));
    go(f.dataset.back || 'more');
  },
  client(f, d, id) { put('client', { ...db[id], name: d.get('name').trim(), phone: d.get('phone'), email: d.get('email').trim(), address: d.get('address') }); go('more'); },
  async proof(f, d, parent) {
    const file = d.get('file'), gmail = !!d.get('gmail');
    if (!file?.size && !gmail) return say('Add a photo or file first.');
    try {
      await saveDoc(parent, d.get('kind'), d.get('note').trim(), file?.size ? await prepare(file) : null);
      refreshProofs(parent);
      say('Saved.');
    } catch (e) { say('NOT SAVED: ' + e.message); }
  },
  async settings(f, d) {
    const file = d.get('logo');
    let logo = settings().logo;
    if (file?.size) {
      if (file.size > 500000 || !file.type.startsWith('image/')) return say('Logo must be an image under 500 kB.');
      logo = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(file); });
    }
    d.delete('logo');
    put('settings', { ...Object.fromEntries(d), id: 'settings', logo });
    render();
    say('Settings saved.');
  },
};

document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) actions[b.dataset.act](b.dataset.arg); });
// busy: a second tap while a photo is still being read would save it twice
document.addEventListener('submit', async e => { e.preventDefault(); const f = e.target; if (f.busy) return; f.busy = true; try { await forms[f.dataset.form](f, new FormData(f), f.dataset.id); } finally { f.busy = false; } });
document.addEventListener('input', e => {
  if (e.target.matches('[data-pick]')) {
    const sel = e.target.closest('.lines').querySelector('[name=productId]'), words = e.target.value.toLowerCase().trim();
    sel.innerHTML = pickList(sel.value, p => (p.name + ' ' + (p.code || '')).toLowerCase().includes(words));
    if (sel.options.length === 2 && !sel.value) { sel.selectedIndex = 1; sel.dispatchEvent(new Event('input', { bubbles: true })); }
    return;
  }
  if (e.target.matches('[data-find]')) {
    const words = e.target.value.toLowerCase().trim();
    return $$('main [data-name]').forEach(c => c.hidden = words ? !c.dataset.name.includes(words) : 'idle' in c.dataset);
  }
  if (e.target.closest('main form')) typed = true;
  const row = e.target.closest('[data-line]');
  if (row) {
    const p = db[row.dataset.line], cost = num(row.querySelector('[name=cost]').value), price = num(row.querySelector('[name=price]').value);
    row.querySelector('[data-diff]').textContent = cost !== p.cost || price !== p.price ? `Price changed. Difference per unit was ${R(p.price - p.cost)}, now ${R(price - cost)}. Client quotes stay as they are.` : '';
  }
  if (e.target.name === 'productId' && db[e.target.value]) e.target.closest('.lines').querySelector('[name=price]').value = db[e.target.value].price;
  showTotal();
});
document.addEventListener('change', async e => {
  if (e.target.id === 'helpgo') return $('#help-' + e.target.value).scrollIntoView();
  if (e.target.id !== 'restore' || !e.target.files[0]) return;
  try {
    const text = await e.target.files[0].text(), records = parseData(text);
    if (!confirm('Replace ALL records on this device with this backup?')) return;
    for (const [id, f] of Object.entries(JSON.parse(text).files || {})) await setFile(id, f);
    db = records;
    local.dirty = true;
    await persist();
    render();
    say('Backup restored.');
  } catch (err) { say(err.message); }
});

load().then(async () => {
  render();
  if (navigator.onLine && stale(60)) {
    const before = view.join();
    await refreshList().then(() => { if (!typed && view.join() === before && !$('#help').open) render(); }).catch(() => {});
  }
}, e => say('Cannot open storage: ' + e.message));
navigator.storage?.persist?.();
// preload so the sign-in window opens straight from the Sync tap (Safari blocks it otherwise)
if (GOOGLE_CLIENT_ID && navigator.onLine) loadGis().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
