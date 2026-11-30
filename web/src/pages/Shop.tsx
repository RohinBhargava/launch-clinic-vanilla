import { useEffect, useState } from 'react';
import { api, money } from '../api';

type Product = { id: string; name: string; description: string; price_cents: number };
type Cart = { items: { product_id: string; name: string; quantity: number; price_cents: number; line_cents: number }[]; totalCents: number };
type Order = { id: string; status: string; total_cents: number };

export function Shop() {
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<Cart>({ items: [], totalCents: 0 });
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Product[]>('/shop/products').then(setProducts).catch(err => setError(err.message));
    api<Cart>('/shop/cart').then(setCart).catch(err => setError(err.message));
    // Back from checkout
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get('order');
    if (orderId) {
      api<Order>(`/shop/orders/${orderId}`)
        .then(o => {
          setOrder(o);
          return api<Cart>('/shop/cart').then(setCart);
        })
        .catch(err => setError(err.message));
      window.history.replaceState({}, '', '/');
    }
  }, []);

  const run = async (fn: () => Promise<Cart>) => {
    setError('');
    try {
      setCart(await fn());
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="split">
      <section>
        {order && (
          <div className="card ok">
            Order {order.id.slice(0, 8)}: {order.status === 'pending' ? 'payment not finished yet' : `${order.status}, thank you`} ·{' '}
            {money(order.total_cents)}
          </div>
        )}
        {error && <p className="error">{error}</p>}
        <div className="grid">
          {products.map(p => (
            <div className="card" key={p.id} style={{ marginBottom: 0 }}>
              <strong>{p.name}</strong>
              <p className="muted">{p.description}</p>
              <div className="row">
                <span className="mono grow">{money(p.price_cents)}</span>
                <button onClick={() => run(() => api<Cart>('/shop/cart/items', { body: { productId: p.id, quantity: 1 } }))}>
                  Add to cart
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
      <aside className="card">
        <h2>Cart</h2>
        {cart.items.length === 0 && <p className="muted">Your cart is empty.</p>}
        {cart.items.map(item => (
          <div className="line" key={item.product_id}>
            <span>
              {item.quantity} × {item.name}
            </span>
            <span className="mono">
              {money(Number(item.line_cents))}{' '}
              <button onClick={() => run(() => api<Cart>(`/shop/cart/items/${item.product_id}`, { method: 'DELETE' }))}>×</button>
            </span>
          </div>
        ))}
        {cart.items.length > 0 && (
          <>
            <div className="line total">
              <span>Total</span>
              <span className="mono">{money(cart.totalCents)}</span>
            </div>
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError('');
                try {
                  const { url } = await api<{ url: string }>('/shop/checkout', { method: 'POST' });
                  window.location.href = url;
                } catch (err) {
                  setError((err as Error).message);
                  setBusy(false);
                }
              }}
            >
              {busy ? 'Opening checkout…' : 'Checkout'}
            </button>
          </>
        )}
      </aside>
    </div>
  );
}
