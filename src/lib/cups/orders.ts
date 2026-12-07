// Orders: checking a submitted form, saving it, and recording the deposit.
import { randomBytes } from 'node:crypto';
import config from '../../data/cups.json';
import { all, get, run, now, type Row } from './db';

export { config };

export const STATUSES: Record<string, string> = {
  awaiting_deposit: 'Waiting for deposit',
  deposit_paid: 'Deposit paid',
  printing: 'Printing',
  ready: 'Ready',
  done: 'Picked up',
  cancelled: 'Cancelled',
};

const NIKUD = /[֑-ׇ]/g;
const NAMES = ['יהוה', 'אלהים', 'אלוהים', 'אדני', 'שדי', 'אלהי', 'אלוהי', 'אלהיכם', 'אלהינו', 'יה'];

export function hasName(text: string) {
  const plain = text.replace(NIKUD, '');
  return plain.includes('יהוה') || plain.split(/[^א-ת]+/).some((word) =>
    NAMES.some((name) => word.endsWith(name) && /^[והבלמשכ]{0,2}$/.test(word.slice(0, -name.length))));
}

const clean = (v: unknown, max = 200) => String(v ?? '').replace(NIKUD, '').replace(/\s+/g, ' ').trim().slice(0, max);

export type Values = Record<string, string>;
export type Errors = Record<string, string>;

/** Check a submitted order form. Returns { order } or { errors, values }. */
export function checkForm(body: Record<string, unknown>): { order?: Row; errors?: Errors; values: Values } {
  const v: Values = {
    option: body.option === 'custom' ? 'custom' : 'standard',
    pasuk_id: clean(body.pasuk_id, 40),
    pasuk_other: clean(body.pasuk_other, config.pasuk_max + 10),
    custom_line: clean(body.custom_line, config.custom_line_max + 10),
    color: clean(body.color, 20) || 'galaxy',
    name: clean(body.name, 80),
    phone: clean(body.phone, 30),
    email: clean(body.email, 120),
    notes: String(body.notes ?? '').trim().slice(0, 600),
  };
  const errors: Errors = {};
  let pasuk: { id: string; he: string; source: string } | undefined = config.pesukim.find((p) => p.id === v.pasuk_id);
  if (v.option === 'standard' && (v.pasuk_id === 'other' || v.pasuk_other)) {
    errors.pasuk = `Pick a pasuk from the list for the ₪${config.options.standard.price} cup. A pasuk of your own is ₪${config.options.custom.price}.`;
  } else if (v.pasuk_id === 'other') {
    if (v.pasuk_other.length < 3) errors.pasuk = "Write the pasuk you'd like, in Hebrew.";
    else if (v.pasuk_other.length > config.pasuk_max) errors.pasuk = `Keep the pasuk to ${config.pasuk_max} letters and spaces.`;
    else if (!/^[א-ת\s'"׳״\-־,.]+$/.test(v.pasuk_other)) errors.pasuk = 'Use Hebrew letters for the pasuk.';
    else if (hasName(v.pasuk_other)) errors.pasuk = 'Please choose a different pasuk.';
    pasuk = { id: 'other', he: v.pasuk_other, source: '' };
  } else if (!pasuk) errors.pasuk = 'Pick a pasuk.';

  if (v.option === 'custom') {
    if (!config.colors.some((c) => c.id === v.color)) errors.color = 'Pick a color for the letters.';
    if (v.custom_line.length > config.custom_line_max) errors.custom_line = `Keep your line to ${config.custom_line_max} letters and spaces.`;
    else if (v.custom_line && !/^[א-תA-Za-z0-9\s'"׳״\-־,.&]+$/.test(v.custom_line)) errors.custom_line = 'Use letters, numbers and spaces only.';
    else if (v.custom_line && hasName(v.custom_line)) errors.custom_line = 'Please choose different wording.';
    if (v.pasuk_id !== 'other' && !v.custom_line && v.color === 'galaxy') errors.custom_line = `Choose a custom pasuk, line or color, or pick the ₪${config.options.standard.price} cup.`;
  } else {
    v.custom_line = '';
    v.color = 'galaxy';
  }
  if (v.name.length < 2) errors.name = 'Your name, please.';
  if (v.phone.replace(/\D/g, '').length < 9) errors.phone = 'A phone number I can text when the cup is ready.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email)) errors.email = 'An email for the deposit link.';
  if (Object.keys(errors).length || !pasuk) return { errors, values: v };

  const price = config.options[v.option as 'standard' | 'custom'].price;
  return {
    values: v,
    order: {
      option: v.option, price, deposit: Math.round((price * config.deposit_percent) / 100),
      pasuk_id: pasuk.id, pasuk_text: pasuk.he, pasuk_source: pasuk.source,
      custom_line: v.custom_line || null, color: v.color,
      name: v.name, phone: v.phone, email: v.email, notes: v.notes || null,
    },
  };
}

export async function saveOrder(o: Row, a: Row) {
  const token = randomBytes(12).toString('base64url');
  await run(`INSERT INTO cups_orders (token, created_at, option, price, deposit, pasuk_id, pasuk_text, pasuk_source,
      custom_line, color, name, phone, email, notes, visitor, utm_source, utm_medium, utm_campaign, referrer)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    token, now(), o.option, o.price, o.deposit, o.pasuk_id, o.pasuk_text, o.pasuk_source, o.custom_line, o.color,
    o.name, o.phone, o.email, o.notes, a.visitor, a.utm_source, a.utm_medium, a.utm_campaign, a.referrer);
  return (await getOrder(token))!;
}

export const getOrder = (token: string) => get('SELECT * FROM cups_orders WHERE token = ?', token);
export const getOrderById = (id: number) => get('SELECT * FROM cups_orders WHERE id = ?', id);
export const colorOf = (id: string) => config.colors.find((c) => c.id === id) || config.colors[0];

/** Record the deposit as received by `method` (Bit, PayBox or cash), and move the order on to the print queue. */
export async function markDeposit(order: Row, method: string) {
  await run(`UPDATE cups_orders SET deposit_method = ?, deposit_paid_at = COALESCE(deposit_paid_at, ?),
      status = CASE status WHEN 'awaiting_deposit' THEN 'deposit_paid' ELSE status END WHERE id = ?`, method, now(), order.id);
  if (!order.deposit_paid_at)
    await run("INSERT INTO cups_events (ts, type, path, visitor, order_id) VALUES (?, 'deposit_paid', ?, ?, ?)",
      now(), `/cups/order/${order.token}`, order.visitor, order.id);
}

/** Take back a deposit recorded by mistake: the order waits for its deposit again. */
export async function undoDeposit(order: Row) {
  await run(`UPDATE cups_orders SET deposit_method = NULL, deposit_paid_at = NULL,
      status = CASE status WHEN 'deposit_paid' THEN 'awaiting_deposit' ELSE status END WHERE id = ?`, order.id);
  await run("DELETE FROM cups_events WHERE type = 'deposit_paid' AND order_id = ?", order.id);
}

/** Orders sent from this visitor in the last hour, to stop a flood. */
export const recentFrom = async (visitor: string) =>
  (await all('SELECT id FROM cups_orders WHERE visitor = ? AND created_at >= ?', visitor, new Date(Date.now() - 3600e3).toISOString())).length;
