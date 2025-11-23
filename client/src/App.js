import { useState, useEffect } from 'react';
import axios from 'axios';
import './App.css'; // Assume basic CSS is here

// Use environment variable for API URL (Set this in Render later)
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

function App() {
  const [view, setView] = useState('home'); // home, cart, admin
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState(null);

  useEffect(() => {
    axios.get(`${API_URL}/products`)
      .then(res => setProducts(res.data))
      .catch(err => console.error(err));
  }, []);

  const addToCart = (product) => {
    setCart(product);
    setView('checkout');
  };

  return (
    <div className="container">
      <header>
        <h1>UniEase Services</h1>
        <nav>
          <button onClick={() => setView('home')}>Home</button>
          <button onClick={() => setView('admin')}>Admin Login</button>
        </nav>
      </header>

      {view === 'home' && <ProductList products={products} onBuy={addToCart} />}
      {view === 'checkout' && cart && <CheckoutForm product={cart} />}
      {view === 'admin' && <AdminDashboard />}
    </div>
  );
}

function ProductList({ products, onBuy }) {
  return (
    <div className="product-grid">
      <h2>Available Academic Services</h2>
      {products.map(p => (
        <div key={p.id} className="product-card">
          <h3>{p.name}</h3>
          <p>{p.description}</p>
          <p className="price">GHS {p.price}</p>
          <button onClick={() => onBuy(p)}>Buy Now</button>
        </div>
      ))}
    </div>
  );
}

function CheckoutForm({ product }) {
  const [formData, setFormData] = useState({ name: '', email: '', phone: '' });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await axios.post(`${API_URL}/create-payment`, {
        ...formData,
        productId: product.id,
        amount: product.price
      });
      // Redirect user to Paystack to pay via MoMo or Bank
      window.location.href = res.data.authorization_url;
    } catch (err) {
      alert('Error initializing payment');
      setLoading(false);
    }
  };

  return (
    <div className="checkout-box">
      <h3>Checkout: {product.name}</h3>
      <p>Total: <strong>GHS {product.price}</strong></p>
      <form onSubmit={handleSubmit}>
        <input 
          placeholder="Full Name" 
          required 
          onChange={e => setFormData({...formData, name: e.target.value})} 
        />
        <input 
          placeholder="Email Address" 
          type="email" 
          required 
          onChange={e => setFormData({...formData, email: e.target.value})} 
        />
        <input 
          placeholder="Phone Number (MoMo)" 
          required 
          onChange={e => setFormData({...formData, phone: e.target.value})} 
        />
        <button disabled={loading}>
          {loading ? 'Processing...' : 'Pay with Mobile Money / Card'}
        </button>
      </form>
    </div>
  );
}

function AdminDashboard() {
  const [orders, setOrders] = useState([]);

  useEffect(() => {
    axios.get(`${API_URL}/orders`).then(res => setOrders(res.data));
  }, []);

  return (
    <div className="admin-panel">
      <h2>Admin Dashboard</h2>
      <table>
        <thead>
          <tr>
            <th>Order Ref</th>
            <th>Customer</th>
            <th>Product</th>
            <th>Status</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {orders.map(order => (
            <tr key={order.id}>
              <td>{order.reference.substring(0, 8)}...</td>
              <td>{order.customer_name}<br/>{order.customer_phone}</td>
              <td>{order.product_name}</td>
              <td style={{color: order.status === 'success' ? 'green' : 'orange'}}>
                {order.status}
              </td>
              <td>GHS {order.amount}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default App;