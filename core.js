// Pure calculations. All records live in one map {id: record}; deleted records stay as tombstones so sync can merge.
const live = (db, type) => Object.values(db).filter(r => r.type === type && !r.deleted);
const mine = r => r.updatedAt > 1 && r.type !== 'settings';
const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
const money2 = n => Math.round(n * 100) / 100;
const left = l => l.qty - (l.done || 0);

const total = o => money2(sum(o.lines, l => l.qty * l.price) + (o.fee || 0));
const paid = (db, o) => money2(sum(live(db, 'payment').filter(p => p.orderId === o.id), p => p.amount));
const balance = (db, o) => money2(total(o) - paid(db, o));
const profit = o => money2(total(o) - sum(o.lines, l => l.qty * l.cost) - (o.deliveryCost || 0));
// Supplier payments are dated records; older versions kept one total on the supplier order (b.paid).
const buyPaid = (db, b) => money2((b.paid || 0) + sum(live(db, 'payment').filter(p => p.buyId === b.id), p => p.amount));
// closed = nothing more is coming, so only what arrived counts.
const buyTotal = b => money2(sum(b.lines, l => (b.closed ? l.done || 0 : l.qty) * l.cost));

// Stock is what is physically with the seller: dropship never touches it.
function stock(db) {
  const s = {};
  const at = id => s[id] ||= { onHand: 0, onWay: 0, promised: 0, covered: 0 };
  live(db, 'product').forEach(p => at(p.id));
  live(db, 'buy').filter(b => !b.drop).forEach(b => b.lines.forEach(l => {
    at(l.productId).onHand += l.done || 0;
    at(l.productId).onWay += b.closed ? 0 : Math.max(0, l.qty - (l.done || 0));
  }));
  live(db, 'order').filter(o => o.mode === 'bulk').forEach(o => o.lines.forEach(l => {
    const x = at(l.productId);
    x.onHand -= l.done || 0;
    x.promised += left(l);
    if (o.supplied) x.covered += left(l);
  }));
  live(db, 'adjust').forEach(a => at(a.productId).onHand += a.qty);
  return s;
}

// Not yet supplied, or supplied but stock plus goods on the way no longer cover it.
function waiting(db) {
  const s = stock(db), short = l => left(l) && s[l.productId].covered > s[l.productId].onHand + s[l.productId].onWay;
  return live(db, 'order').filter(o => o.mode === 'bulk' && (o.supplied ? o.lines.some(short) : o.lines.some(left)));
}

// Ticked client orders -> quantity per product to buy, less stock not already promised to a supplied order.
function consolidate(db, ids) {
  const s = stock(db), need = {};
  const own = {};
  waiting(db).filter(o => ids.includes(o.id)).forEach(o => o.lines.filter(left).forEach(l => {
    need[l.productId] = (need[l.productId] || 0) + left(l);
    if (o.supplied) own[l.productId] = (own[l.productId] || 0) + left(l);
  }));
  return Object.entries(need).map(([productId, wanted]) => {
    const x = s[productId], free = Math.max(0, x.onHand + x.onWay - x.covered + (own[productId] || 0));
    return { productId, wanted, free, toOrder: Math.max(0, wanted - free) };
  });
}

// Who gets what: hand stock on hand to supplied orders, oldest first.
function allocate(db) {
  const s = stock(db), have = {}, out = {};
  live(db, 'order').filter(o => o.mode === 'bulk' && o.supplied && o.lines.some(left))
    .sort((a, b) => a.no.localeCompare(b.no))
    .forEach(o => out[o.id] = o.lines.map(l => {
      have[l.productId] ??= Math.max(0, s[l.productId]?.onHand || 0);
      const n = Math.min(left(l), have[l.productId]);
      have[l.productId] -= n;
      return n;
    }));
  return out;
}

function status(db, o) {
  if (o.lines.every(l => !l.qty)) return 'Cancelled';
  if (!o.lines.some(left)) return 'Delivered';
  if (o.mode === 'bulk') {
    if (!o.supplied) return 'To order';
    const a = allocate(db)[o.id];
    if (o.lines.every((l, i) => a[i] === left(l))) return 'Ready to deliver';
  }
  const buys = live(db, 'buy').filter(b => o.mode === 'drop' ? b.orderId === o.id : !b.drop && b.orderIds?.includes(o.id));
  if (o.mode === 'drop' && !buys.length) return 'To order';
  return buys.length && buys.every(b => b.confirmed) ? 'Confirmed' : 'Ordered';
}

const days = (from, to) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 864e5));
const overdue = (o, today) => !!o.due && o.due < today && o.lines.some(left);

// Only annique.com product pages; returns the address of the page's public product data.
function anniqueLink(text) {
  let u;
  try { u = new URL(String(text).trim()); } catch { return null; }
  const m = u.pathname.match(/\/products\/([a-z0-9-]+)\/?$/i);
  if (u.protocol !== 'https:' || !['annique.com', 'www.annique.com'].includes(u.hostname) || !m) return null;
  const variant = u.searchParams.get('variant');
  return { data: `https://annique.com/products/${m[1]}.js`, link: `https://annique.com/products/${m[1]}${/^\d+$/.test(variant) ? '?variant=' + variant : ''}`, variant };
}
// The shop gives prices in cents.
function anniqueProduct(d, variant) {
  const v = d.variants.length === 1 ? d.variants[0] : d.variants.find(x => String(x.id) === variant);
  if (!v) throw new Error('This product has several options. Choose one on the website and copy that link.');
  const price = v.price / 100, image = v.featured_image?.src || d.featured_image;
  if (!(price > 0) || !d.title) throw new Error('No price found on that page.');
  return { name: d.variants.length > 1 ? `${d.title} - ${v.title}` : String(d.title), price, code: String(v.sku || ''), available: !!v.available, image: image ? new URL(image, 'https://annique.com').href : '' };
}

const webId = key => 'web-' + String(key).replace(/[^\w-]/g, '-');
// What an import would do. Matches on product code, then link, then name; never touches what you pay.
// A website product missing from the full list is marked out, so it leaves the client price list; it comes back if it reappears.
function planImport(db, list) {
  const mine = live(db, 'product'), add = [], change = [], seen = new Set(), found = new Set();
  for (const item of list) for (const v of item.variants) {
    const many = item.variants.length > 1, code = String(v.sku || ''), price = Number(v.price);
    const name = String(many ? `${item.title} - ${v.title}` : item.title);
    const link = `https://annique.com/products/${item.handle}${many ? '?variant=' + v.id : ''}`;
    if (!(price > 0) || seen.has(code || link)) continue;
    seen.add(code || link);
    const old = mine.find(p => code && p.code === code) || mine.find(p => p.link === link) || mine.find(p => !p.code && p.name.toLowerCase() === name.toLowerCase());
    if (old) found.add(old.id);
    const out = v.available === false, image = v.featured_image?.src || item.images?.[0]?.src || '';
    if (!old) add.push({ id: webId(code || item.handle + (many ? '-' + v.id : '')), name, code, link, price, out, image });
    else if (old.price !== price || !old.link || !old.code || !!old.out !== out || (old.image || '') !== image) change.push({ old, code: code || old.code, link, price, out, image });
  }
  for (const p of mine) if (p.link && !p.out && !found.has(p.id)) change.push({ old: p, code: p.code, link: p.link, price: p.price, out: true, image: p.image || '', gone: true });
  return { add, change };
}

// Business tools, starter packs and donations are for the seller, not clients. The tick on the product overrides this.
const hiddenFromClients = p => p.hide ?? /^business\b|starter pack|donation/i.test(p.name);
const onPriceList = p => !p.out && !hiddenFromClients(p);

const payStatus = (db, o) => balance(db, o) < 0 ? 'Refund due' : !total(o) && !paid(db, o) ? 'Nothing due' : balance(db, o) === 0 ? 'Paid' : paid(db, o) > 0 ? 'Part paid' : 'Unpaid';

// Cancel what is not yet delivered first; the rest comes back as a return (bulk returns go back into stock).
function cancelLines(o, n) {
  if (n.some((x, i) => !Number.isInteger(x) || x < 0 || x > o.lines[i].qty)) throw new Error('More than was ordered.');
  return o.lines.map((l, i) => {
    const back = Math.max(0, n[i] - left(l));
    return { ...l, qty: l.qty - n[i], done: (l.done || 0) - back };
  });
}

// Per month: orders by order date, money by payment date. Supplier totals before dated payments count in the order's month.
function monthly(db) {
  const m = {}, at = date => m[String(date).slice(0, 7)] ||= { orders: 0, sales: 0, profit: 0, noCost: 0, received: 0, refunded: 0, bought: 0, supplier: 0 };
  live(db, 'order').filter(o => o.lines.some(l => l.qty)).forEach(o => {
    const x = at(o.date);
    x.orders++; x.sales += total(o); x.profit += profit(o);
    if (o.lines.some(l => l.qty && !l.cost)) x.noCost++;
  });
  live(db, 'payment').forEach(p => {
    const x = at(p.date);
    if (p.buyId) x.supplier += p.amount; else if (p.amount < 0) x.refunded -= p.amount; else x.received += p.amount;
  });
  live(db, 'buy').forEach(b => { at(b.date).bought += buyTotal(b); at(b.date).supplier += b.paid || 0; });
  return Object.entries(m).sort(([a], [b]) => b.localeCompare(a)).map(([month, x]) => ({ month, ...Object.fromEntries(Object.entries(x).map(([k, v]) => [k, money2(v)])) }));
}

const nextNo = db => 'INV-' + String(1 + Math.max(0, ...Object.values(db).filter(r => r.type === 'order').map(o => +o.no.slice(4) || 0))).padStart(4, '0');

// Newest change wins, record by record.
function merge(a, b) {
  const out = { ...a };
  for (const [id, r] of Object.entries(b)) if (!out[id] || r.updatedAt > out[id].updatedAt) out[id] = r;
  return out;
}

// Trust boundary: backup and Drive files.
function parseData(text) {
  const d = JSON.parse(text);
  const types = ['product', 'client', 'order', 'payment', 'buy', 'adjust', 'doc', 'settings'];
  const ok = d?.app === 'anique' && d.records && Object.entries(d.records).every(([id, r]) =>
    r && r.id === id && /^[\w-]+$/.test(id) && types.includes(r.type) && typeof r.updatedAt === 'number' &&
    ['price', 'cost', 'reorder', 'qty', 'amount', 'paid', 'fee', 'deliveryCost'].every(k => r[k] === undefined || Number.isFinite(r[k])) &&
    (!['order', 'buy'].includes(r.type) || (Array.isArray(r.lines) && r.lines.every(l => Number.isFinite(l.qty) && Number.isFinite(l.cost) && Number.isFinite(l.done ?? 0)))) &&
    (r.type !== 'order' || typeof r.no === 'string'));
  if (!ok) throw new Error('This is not a data file from this app.');
  if (!Object.entries(d.files || {}).every(([id, f]) => d.records[id]?.type === 'doc' && isProof(f))) throw new Error('This backup has a damaged attachment.');
  return d.records;
}

// Attachments are only ever JPEG photos or PDFs.
const isProof = f => typeof f === 'string' && /^data:(image\/jpeg|application\/pdf);base64,[A-Za-z0-9+/=]+$/.test(f);

if (typeof module !== 'undefined') module.exports = { buyPaid, cancelLines, monthly, total, paid, balance, profit, buyTotal, stock, waiting, consolidate, allocate, status, payStatus, nextNo, merge, parseData, isProof, live, days, overdue, anniqueLink, anniqueProduct, planImport, webId, mine, hiddenFromClients, onPriceList };
