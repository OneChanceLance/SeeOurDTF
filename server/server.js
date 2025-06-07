const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

require('./functions/firebaseAdmin');

const app = express();

// 🔧 CORS setup (for localhost dev)
app.use(cors({
  origin: 'http://localhost:3000',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  credentials: true,
}));

app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ extended: true, limit: '100mb' }));

// 🔍 Logger for all requests
app.use((req, res, next) => {
  console.log(`➡️  ${req.method} ${req.originalUrl}`);
  next();
});

// ✅ Simple ping route to confirm server is alive
app.get('/ping', (req, res) => {
  console.log('✅ /ping route hit');
  res.send('pong');
});

// 🔌 Mount API routes (must be above static serving)
app.use('/api', require('./routes'));
app.use('/api/auth', require('./routes/auth'));

app.use('/invoices', express.static(path.join(__dirname, 'invoices')));
// 🧱 Serve React frontend from /build (after API)
app.use(express.static(path.join(__dirname, '../build')));

// 🎯 React fallback route for unknown frontend paths
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../build', 'index.html'));
});

const PORT = process.env.PORT || 5050;

app.listen(PORT, () => {
  console.log(`✅ Server running on http://localhost:${PORT}`);
});