// User manual. One source for the in-app help and the PDF (manual.py). Update it when a screen changes.
const pic = (name, caption) => `<figure><img src="help/${name}.png" alt="${caption}"><figcaption>${caption}</figcaption></figure>`;
const steps = list => `<ol>${list.map(s => `<li>${s}</li>`).join('')}</ol>`;
const points = list => `<ul>${list.map(s => `<li>${s}</li>`).join('')}</ul>`;
const grid = rows => `<table>${rows.map((r, i) => `<tr>${r.map(c => i ? `<td>${c}</td>` : `<th>${c}</th>`).join('')}</tr>`).join('')}</table>`;

const HELP = [
  ['start', 'Getting started', `
    <p>The app records client orders, what you buy from the supplier, deliveries, payments and stock. It works without internet. It does not read WhatsApp, email, your bank or the consultant hub: you type in what happens.</p>
    <p>At the top of every screen, <b>Help</b> explains that screen and <b>User manual</b> opens the manual from the start. A half-typed form stays as it was.</p>
    <p><b>Install (once, with internet)</b>. Web address: <b>annique-sales.github.io</b></p>
    ${steps(['iPhone or iPad: open the address in Safari, tap <b>Share</b>, then <b>Add to Home Screen</b>.', 'Mac: open the address in Safari, then <b>File</b>, <b>Add to Dock</b>.', 'From then on, always open the app from that icon. <b>Do not delete the icon</b>: on iPhone and iPad that can erase your records.'])}
    <p><b>Set up (once)</b></p>
    ${steps(['Stay on the internet for a minute. The app downloads the Annique product list by itself.', '<b>More</b>, <b>Invoice settings</b>: your name or business name, contact number and bank details. <b>Save settings</b>. The Annique logo is already in; upload another only if you want to replace it.', '<b>More</b>, <b>Sync with Google Drive</b>, and sign in with your own Google account.', '<b>Stock</b>: find each product you already have and enter its opening stock.', 'Check your bank account number with <b>Preview invoice</b> before you send the first invoice.'])}`],
  ['day', 'The order process', `
    ${grid([['Step', 'Bulk order', 'Dropship order'],
      ['1. Client confirms on WhatsApp', 'Capture the order', 'Capture the order'],
      ['2. Order from supplier', 'Buy: combine several orders', 'Open the order, Order from supplier'],
      ['3. Supplier email confirms', 'Buy: tick confirmation', 'Buy: tick confirmation'],
      ['4. Goods arrive', 'Buy: enter quantity received', 'Supplier delivers to the client'],
      ['5. Client gets the goods', 'Open the order: Record delivery', 'Buy: tick delivery confirmed'],
      ['6. Invoice and payment', 'Any time after step 1', 'Any time after step 1']])}`],
  ['today', 'Today screen', `
    <p>Start here. It lists what needs your attention.</p>
    ${pic('today', 'Today: money owed and jobs waiting')}
    ${points(['<b>Clients owe you</b>: total of all unpaid balances.', '<b>You owe supplier</b>: supplier orders less what you have paid.', '<b>Refunds due</b>: clients who paid more than their order now costs.', '<b>Overdue deliveries</b>: orders past their promised date. Lists show the oldest first, with the number of days open.', '<b>To order from supplier</b>, <b>Awaiting supplier</b>, <b>Ready to deliver</b>: tap Open on an order to work on it.', '<b>Low stock</b>: products at or below their reorder level.', '<b>Back up now</b> appears when the last backup on this device is more than a week old.'])}`],
  ['orders', 'Capture and change orders', `
    ${steps(['Tap <b>+ New order</b>.', 'Choose the client, or type a new client name, phone number and email.', 'Choose <b>Bulk</b> (comes to you) or <b>Dropship</b> (supplier delivers to the client).', 'Add a <b>promised delivery date</b> if you gave the client one.', 'Type part of the name or code in <b>Find</b>, then choose the product and quantity. Items marked <b>(out of stock)</b> are out on the website. The advertised price fills in; you may change it now, before saving. Use <b>+ Another item</b> for more lines.', 'Enter the delivery fee you charge and the delivery cost you pay, if any.', 'Check the <b>Order total</b> with the client. It adds the items and the delivery fee as you type.', 'Tap <b>Save order</b>.'])}
    ${pic('edit', 'New order')}
    <p><b>Order status:</b> To order, Ordered, Confirmed (supplier confirmation ticked), Ready to deliver (goods in stock), Delivered.</p>
    <p><b>Changing an order:</b> open it and tap <b>Edit</b>. Once saved, its products and prices are fixed. Quantities lock when it has been ordered from the supplier or delivered. For another product, make a new order; if an order is wrong, delete it and capture it again. <b>Delete</b> is offered only while there is no delivery, payment or dropship supplier order.</p>`],
  ['order', 'Invoice, delivery and payment', `
    ${pic('order', 'One order')}
    <p><b>Send an invoice</b></p>
    ${steps(['Open the order and tap <b>Preview invoice</b>.', 'Check the client, items, prices, total, balance and bank details.', 'Tap <b>Send or save the PDF</b>. <b>Close</b> goes back without sending.', 'iPhone or iPad: the share sheet opens. Tap <b>WhatsApp</b> and choose the client, or <b>Mail</b>, <b>Save to Files</b> or <b>Print</b>. Mac: the PDF goes to Downloads.'])}
    ${pic('preview', 'Invoice preview')}
    <p><b>Invoice (PDF)</b> sends it without the preview. <b>Copy invoice text</b> gives plain text. The client pays with the invoice number as reference.</p>
    <p><b>Payment:</b> check your bank account, type the amount received and the date, tap <b>Record payment</b>. Part payments are allowed. <b>Remove</b> deletes a wrong entry.</p>
    <p><b>Cancel or return items</b> (at the bottom of the order)</p>
    ${steps(['Tap <b>Cancel or return items</b>.', 'For each item, type how many the client cancelled or brought back. <b>Whole order</b> fills in everything and sets the delivery fee to 0.', 'Change the delivery fee if needed and type the reason.', 'Tap <b>Cancel or return</b> and confirm.'])}
    ${points(['Items not yet delivered are cancelled first; the rest count as returned. Returned bulk items go back into your stock. Dropship: tell the supplier too.', 'The order total drops and the reason is listed on the order. A fully cancelled order shows <b>Cancelled</b>. An order with a cancellation can no longer be edited.', 'If the client has paid more than the new total, the order and <b>Today</b> show <b>Refund due</b>. After paying the client back, type the amount and date under <b>Refund due</b> and tap <b>Record refund</b>.'])}
    <p><b>Delivery (bulk):</b> type the quantity you are handing over and tap <b>Record delivery</b>. This takes it out of stock. If you already have the goods in stock, tap <b>Use stock on hand</b> first.</p>
    <p><b>Profit</b> shown on the order = prices plus delivery fee, less what you pay the supplier and your delivery cost. It never appears on the invoice.</p>`],
  ['buy', 'Order from the supplier', `
    <p><b>Bulk</b></p>
    ${steps(['Open <b>Buy</b>. Tick the client orders to combine.', 'Tap <b>Consolidate and check prices</b>. Quantities are added per product, less free stock.', 'For products added from a link, <b>Check price online</b> fills in the advertised price from the website.', 'Look up each price on the consultant hub. Type the new price if it changed, and tick <b>Checked on the hub today</b>.', 'Change the order quantity if you wish, then tap <b>Record supplier order</b>. One order is made per supplier.', 'Open that order to save it as a PDF or copy its text. It carries no client names.'])}
    ${pic('check', 'Checking the prices before ordering')}
    <p><b>Dropship:</b> open the client order and tap <b>Order from supplier</b>.</p>
    <p>A price change never changes an order already placed: its products and prices are fixed.</p>`],
  ['supply', 'Confirm and receive', `
    <p>Open <b>Buy</b>, then tap <b>Open</b> on the supplier order.</p>
    ${steps(['When the email arrives, add it as a photo or file under <b>Confirmations</b> (type: Order confirmation). Only then can you tick <b>Supplier’s email confirmation received</b>.', 'Bulk: when goods arrive, enter the quantity received now for each item. Dropship: add a <b>Delivery confirmation</b> photo or file, then tick <b>Email confirms delivery to the client</b>.', 'Tap <b>Save</b>.'])}
    <p><b>Payments to supplier:</b> each time you pay, type the amount and date under <b>Payments to supplier</b> and tap <b>Record payment</b>. <b>Still to pay</b> shows what is left. A total typed in an older version of the app stays listed.</p>
    <p>If more arrives than you ordered, type what arrived. The app asks, then adds the extra to stock. The supplier total does not change.</p>
    ${pic('supply', 'Receiving goods and who gets what')}
    ${points(['<b>Who gets what</b> shares the stock to the oldest orders first. Use it when you repack.', '<b>Still short</b> names the clients whose goods have not all arrived.', 'If the rest will never come, tick <b>Nothing more is coming</b> and save. The short orders return to the bulk list to be ordered again.'])}`],
  ['proof', 'Saving confirmations', `
    <p>Keep proof of each order, payment and delivery. Open a client order or a supplier order and go to <b>Confirmations</b>.</p>
    <p><b>Photo or file</b></p>
    ${steps(['Choose the type: order, payment or delivery confirmation.', 'Tap <b>Photo or file</b>. Take a photo, or pick a screenshot or PDF you saved.', 'Add a short note, such as the reference number.', 'Tap <b>Save confirmation</b>. <b>View</b> shows it again.'])}
    <p><b>Email attachment</b>: in Gmail, open the email, save the attachment to Files (or take a screenshot), then add it as above.</p>
    <p><b>Leave it in Gmail instead</b></p>
    ${steps(['In Gmail, create a label called <b>Annique</b> once.', 'Put the label on the confirmation email.', 'In the app, type the email subject as the note, tick <b>The email is filed in my Gmail label</b> and save.'])}
    <p>The two ticks on a supplier order need a photo or file. A Gmail note alone does not unlock them. The last file behind a tick cannot be removed until you add a replacement.</p>
    <p>The app cannot read your Gmail. <b>Open Gmail label</b> needs internet and your own Gmail sign-in. Photos and PDFs are included in Back up and Sync. PDFs must be under 3 MB.</p>`],
  ['stock', 'Stock', `
    ${grid([['Word', 'Meaning'], ['On hand', 'What is physically with you'], ['Promised', 'Ordered by clients, not yet delivered'], ['On the way', 'Ordered from the supplier, not yet received'], ['Reorder at', 'Warning level, set on the product']])}
    <p>The screen shows products you hold or have ordered. Use <b>Find a product</b> to reach any other.</p>
    <p><b>+ Item not in the product list:</b> for stock the website no longer sells that way, for example loose single units bought before a 5-pack special. Give it its own name (such as <i>Rooibos Cream - single</i>), your selling price and the opening stock, then <b>Save</b>. Leave the website link empty: the price list update then never changes it or marks it out of stock. Untick <b>Show on the client price list</b> if clients should not see it.</p>
    ${pic('stock', 'Stock screen')}
    <p><b>Opening stock:</b> your count when you started using the app, before any deliveries recorded here. Saving it again replaces the old figure.</p>
    <p><b>Adjust:</b> choose <b>Add</b>, <b>Remove</b> or <b>Counted on shelf</b>, type the quantity, pick a reason and tap <b>Adjust</b>. Use <b>Advanced client delivery</b> when you hand a client stock before their order is in the app. For a count, type what you counted; the app works out the difference.</p>
    <p><b>History</b> lists the entries. <b>Remove</b> undoes a wrong one. Dropship goods never enter your stock.</p>`],
  ['more', 'Products, clients and price list', `
    ${pic('more', 'More: price list, products and settings')}
    <p><b>Monthly summary</b></p>
    ${points(['One line per month, newest first: number of orders, sales, money received, refunds, your profit, what you bought from the supplier and what you paid them.', 'Orders, sales, profit and purchases count in the month of the order date. Money counts in the month it was paid.', 'A <b>*</b> after the profit means some items have no cost yet, so the profit shown is too high. Fill in what you pay under Products.', 'On a phone, swipe the table sideways. <b>Summary CSV</b> gives the same figures for Excel or Numbers.'])}
    <p><b>Price list from annique.com</b></p>
    ${points(['When online, the app downloads all products when you open it and again before a new order. <b>Update price list now</b> does it on demand.', 'It adds new products and updates advertised prices. A product no longer on the website is marked out of stock and left off the client price list; it returns if the website lists it again. It never changes what you pay.', 'A price you typed over on a website product is replaced at the next update.', 'Orders already saved keep their products and prices.', 'Offline, the last downloaded prices are used.'])}
    <p><b>Your products</b></p>
    ${points(['Tap <b>Product list</b> to open or close it. <b>Find a product</b> searches by name or code.', '<b>Edit</b>: what you pay, reorder level, and whether it shows on the client price list. New website products show <b>type what you pay</b>; profit appears once it is filled in.', '<b>+ Product</b> adds one by hand. Or paste its address into <b>Annique website link</b> and tap <b>Get from link</b>; this also fetches its picture.', 'Add a <b>photo or promo poster</b> under Edit, <b>Photos and posters</b>. <b>Picture</b> shows the newest; <b>Share or save</b> sends it on. Names and prices are not read from a picture.'])}
    <p><b>Client price list</b></p>
    ${steps(['Tap <b>Price list (PDF)</b> and wait while the pictures are collected (internet needed the first time).', 'Tap <b>Send or save the PDF</b>, then choose WhatsApp, Mail or Save to Files.'])}
    ${points(['It shows your name and number from Invoice settings, the selling price and a small picture. It never shows what you pay.', 'Business tools, starter packs and donations are left off, and so are items out of stock on the website.', 'To hide or show any product, use <b>Show on the client price list</b> under Edit. It can still be ordered.', '<b>Copy price list</b> gives the same list as text.'])}
    <p><b>Clients and files</b></p>
    ${points(['Clients are added with their first order. The list shows each client\'s name, phone and email. Edit them here to add an email or delivery address.', '<b>Orders CSV</b> and <b>Stock CSV</b> open in Excel or Numbers (on iPhone, choose Save to Files). The orders file includes your profit, so do not send it to clients.'])}`],
  ['data', 'Backup, sync and safety', `
    <p>Your records are kept <b>on each device</b>; Sync copies them through your Google Drive. Deleting the app icon or clearing website data can erase what is on that device.</p>
    <p><b>Back up</b> (More) at least once a week. On iPhone or iPad the share sheet opens: tap <b>Save to Files</b> and choose iCloud Drive or Google Drive, or mail it to yourself. The backup only counts once you have saved or sent it; if you cancel, the app says <b>Backup NOT saved</b>. If a <b>Send or save</b> button appears, tap it.</p>
    <p><b>Restore</b> replaces all records on this device with those in the file.</p>
    <p><b>Google Drive sync</b>: tap <b>Sync</b> when you start and when you finish on a device. The newest change to each record wins.</p>
    ${points(['Set up and sync the iPhone first.', 'On a new device, sync before typing anything, or products are entered twice.', 'After a restore, the next sync brings back anything newer from Drive.'])}
    <p><b>Built-in checks</b></p>
    ${grid([['The app says', 'What to do'],
      ['You signed in as a different account', 'Choose Cancel, tap Sync again and pick the usual account.'],
      ['Device and Drive hold different records', 'Happens if you typed before the first sync. Back up first. Combining may show products twice.'],
      ['The data file is no longer in your Drive', 'Look in the Drive bin first. Restore it there, or let the app create it again.'],
      ['Photo or PDF did not sync', 'Records are safe. Tap Sync again on a good connection.'],
      ['This is not a data file from this app', 'The Drive file is damaged. Nothing was overwritten. Ask for help before deleting it.']])}
    <p>More shows when this device last synced and with which account. Do not edit or delete the file in Drive.</p>
    <p>Backup files hold client details and your bank details. Do not share them.</p>`],
  ['problems', 'If something goes wrong', `
    ${grid([['Problem', 'What to do'],
      ['Not enough stock on hand', 'Record the goods received under Buy, or correct the stock under Stock.'],
      ['An order is missing from the bulk list', 'It is dropship, already ordered, or already delivered.'],
      ['Two orders have the same number', 'They were made on two devices before syncing. Delete one if allowed and capture it again.'],
      ['Invoice will not open: Add your name and account number first', 'Fill in More, Invoice settings, then Save settings.'],
      ['A confirmation tick is greyed out', 'Add a photo or file of the right type under Confirmations on that order.'],
      ['The product list on a new order is empty', 'Connect to the internet, then More, Update price list now. More also shows the app version and how many products are on the device.'],
      ['Sync failed', 'Check the internet connection and tap Sync again. Your records stay on the device.'],
      ['The app looks out of date', 'Open it with internet, swipe it closed and open it again. <b>More</b> shows the app version. Do not delete the icon.'],
      ['The price list has no pictures', 'Connect to the internet and tap Price list (PDF) again.'],
      ['Google says Access blocked', 'Check you opened annique-sales.github.io. If so, ask for help with the Google setup.']])}`],
];

// Which section the ? button opens for each screen.
const HELP_FOR = { today: 'today', orders: 'orders', edit: 'orders', order: 'order', buy: 'buy', check: 'buy', drop: 'buy', supply: 'supply', stock: 'stock', more: 'more', product: 'more', client: 'more' };
const manualHtml = () => `<h1>Annique Sales: user manual</h1>${HELP.map(([id, title, body]) => `<section id="help-${id}"><h2>${title}</h2>${body}</section>`).join('')}`;
