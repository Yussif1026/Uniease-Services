const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const dotenv = require('dotenv');
const axios = require('axios');
const crypto = require('crypto');
const nodemailer = require('nodemailer');

dotenv.config();
const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Database Connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

// 1. Get Products API
app.get('/api/products', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM products ORDER BY id ASC');
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error fetching products' });
  }
});

// 2. Initialize Payment (Paystack)
app.post('/api/create-payment', async (req, res) => {
  const { name, email, phone, productId, amount } = req.body;
  
  try {
    // Initialize transaction with Paystack
    const response = await axios.post(
      'https://api.paystack.co/transaction/initialize',
      {
        email: email,
        amount: amount * 100, // Paystack expects amount in pesewas (GHS 1 = 100 pesewas)
        currency: 'GHS',
        channels: ['card', 'mobile_money', 'bank_transfer'], // Enforce Ghana channels
        metadata: {
          custom_fields: [
            { display_name: "Customer Name", variable_name: "customer_name", value: name },
            { display_name: "Phone", variable_name: "phone", value: phone },
            { display_name: "Product ID", variable_name: "product_id", value: productId }
          ]
        }
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.GATEWAY_SECRET_KEY}`,
          'Content-Type': 'application/json'
        }
      }
    );

    // Save temporary order in DB
    const reference = response.data.data.reference;
    await pool.query(
      'INSERT INTO orders (customer_name, customer_email, customer_phone, product_id, amount, reference, status) VALUES ($1, $2, $3, $4, $5, $6, $7)',
      [name, email, phone, productId, amount, reference, 'pending']
    );

    // Send the authorization URL back to frontend
    res.json({ authorization_url: response.data.data.authorization_url });

  } catch (error) {
    console.error("Payment Init Error:", error.message);
    res.status(500).json({ error: 'Payment initialization failed' });
  }
});

// 3. Webhook (Security Critical)
// Paystack calls this URL automatically when payment is successful
app.post('/api/webhook', async (req, res) => {
  // Validate event
  const hash = crypto.createHmac('sha512', process.env.GATEWAY_SECRET_KEY).update(JSON.stringify(req.body)).digest('hex');
  
  if (hash == req.headers['x-paystack-signature']) {
    const event = req.body;
    
    if (event.event === 'charge.success') {
      const reference = event.data.reference;
      console.log(`Payment Successful for ref: ${reference}`);
      
      // Update database status to 'success'
      await pool.query("UPDATE orders SET status = 'success' WHERE reference = $1", [reference]);
      
      // Send Email Notification (Simplified)
      // sendConfirmationEmail(event.data.customer.email, reference);
    }
    res.sendStatus(200);
  } else {
    res.sendStatus(400);
  }
});

// 4. Admin: Get Orders
app.get('/api/orders', async (req, res) => {
    // In production, add middleware here to check JWT_SECRET or Admin Token
    try {
        const result = await pool.query(`
            SELECT orders.*, products.name as product_name 
            FROM orders 
            JOIN products ON orders.product_id = products.id 
            ORDER BY created_at DESC
        `);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({error: err.message});
    }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});