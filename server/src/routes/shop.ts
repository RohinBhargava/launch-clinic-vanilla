import { Router } from 'express';
import Stripe from 'stripe';
import { query } from '../db.js';

export const shopRouter = Router();

const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;
const WEB_URL = process.env.WEB_URL || 'http://localhost:5602';

async function getCart(userId: string) {
  const items = await query(
    `SELECT ci.product_id, ci.quantity, p.name, p.price_cents, p.price_cents * ci.quantity AS line_cents
     FROM cart_items ci JOIN products p ON p.id = ci.product_id WHERE ci.user_id = $1 ORDER BY p.name`,
    [userId],
  );
  const totalCents = items.reduce((sum, item) => sum + Number(item.line_cents), 0);
  return { items, totalCents };
}

shopRouter.get('/products', async (_req, res) => {
  res.json(await query(`SELECT id, name, description, price_cents FROM products WHERE active ORDER BY name`));
});

shopRouter.get('/cart', async (req, res) => {
  res.json(await getCart(req.user.id));
});

shopRouter.post('/cart/items', async (req, res) => {
  const { productId, quantity = 1 } = req.body || {};
  const qty = Math.floor(Number(quantity));
  if (!productId || !(qty > 0)) return res.status(400).json({ error: 'Pick a product and a quantity.' });
  const [product] = await query(`SELECT id FROM products WHERE id = $1 AND active`, [productId]);
  if (!product) return res.status(404).json({ error: 'Product not found.' });
  await query(
    `INSERT INTO cart_items (user_id, product_id, quantity) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, product_id) DO UPDATE SET quantity = cart_items.quantity + EXCLUDED.quantity`,
    [req.user.id, productId, qty],
  );
  res.json(await getCart(req.user.id));
});

shopRouter.delete('/cart/items/:productId', async (req, res) => {
  await query(`DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2`, [req.user.id, req.params.productId]);
  res.json(await getCart(req.user.id));
});

// Creates an order from the cart and a Stripe Checkout session to pay for it.
shopRouter.post('/checkout', async (req, res) => {
  const cart = await getCart(req.user.id);
  if (!cart.items.length) return res.status(400).json({ error: 'Your cart is empty.' });

  const [order] = await query(
    `INSERT INTO orders (clinic_id, user_id, total_cents, status) VALUES ($1, $2, $3, 'pending') RETURNING id`,
    [req.user.clinicId, req.user.id, cart.totalCents],
  );
  for (const item of cart.items) {
    await query(`INSERT INTO order_items (order_id, product_id, name, quantity, price_cents) VALUES ($1, $2, $3, $4, $5)`, [
      order.id,
      item.product_id,
      item.name,
      item.quantity,
      item.price_cents,
    ]);
  }

  if (!stripe) {
    // No Stripe key: pretend the payment went through so the flow can be tried locally.
    console.log(`[shop] no STRIPE_SECRET_KEY, simulating payment for order ${order.id}`);
    await query(`UPDATE orders SET status = 'simulated' WHERE id = $1`, [order.id]);
    await query(`DELETE FROM cart_items WHERE user_id = $1`, [req.user.id]);
    return res.json({ orderId: order.id, url: `${WEB_URL}/?order=${order.id}`, simulated: true });
  }

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    customer_email: req.user.email,
    line_items: cart.items.map(item => ({
      quantity: item.quantity,
      price_data: { currency: 'usd', unit_amount: item.price_cents, product_data: { name: item.name } },
    })),
    metadata: { orderId: order.id },
    success_url: `${WEB_URL}/?order=${order.id}`,
    cancel_url: `${WEB_URL}/?cancelled=${order.id}`,
  });
  await query(`UPDATE orders SET stripe_session_id = $2 WHERE id = $1`, [order.id, session.id]);
  res.json({ orderId: order.id, url: session.url });
});

// Called when Stripe sends the customer back. Asks Stripe whether the session was paid.
shopRouter.get('/orders/:id', async (req, res) => {
  const [order] = await query(`SELECT * FROM orders WHERE id = $1 AND user_id = $2`, [req.params.id, req.user.id]);
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  if (order.status === 'pending' && stripe && order.stripe_session_id) {
    const session = await stripe.checkout.sessions.retrieve(order.stripe_session_id);
    if (session.payment_status === 'paid') {
      await query(`UPDATE orders SET status = 'paid' WHERE id = $1`, [order.id]);
      await query(`DELETE FROM cart_items WHERE user_id = $1`, [req.user.id]);
      order.status = 'paid';
    }
  }
  const items = await query(`SELECT name, quantity, price_cents FROM order_items WHERE order_id = $1`, [order.id]);
  res.json({ id: order.id, status: order.status, total_cents: order.total_cents, created_at: order.created_at, items });
});

shopRouter.get('/orders', async (req, res) => {
  res.json(
    await query(`SELECT id, status, total_cents, created_at FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`, [
      req.user.id,
    ]),
  );
});
