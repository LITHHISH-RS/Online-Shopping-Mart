const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const dns = require('dns');
dotenv.config({ path: path.join(__dirname, '.env') });

// Use system DNS (removed forced Google DNS as it might be blocked)


const app = express();
app.use(cors());
app.use(express.json());

// Request Logger
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Serve frontend static files
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// ========== MODELS ==========
const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  createdAt: { type: Date, default: Date.now }
});
const User = mongoose.model('User', userSchema);

const orderSchema = new mongoose.Schema({
  customerName: { type: String, required: true },
  phone: { type: String, required: true },
  address: { type: String, required: true },
  paymentMethod: { type: String, required: true },
  items: [{ name: { type: String }, price: { type: Number } }],
  subtotal: { type: Number, required: true },
  discount: { type: Number, default: 0 },
  total: { type: Number, required: true },
  status: { type: String, default: 'Processing' },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  createdAt: { type: Date, default: Date.now }
});
const Order = mongoose.model('Order', orderSchema);

// ========== DB CONNECTION ==========
// Increase buffering timeout to handle slow network resolution
mongoose.set('bufferTimeoutMS', 30000);

async function connectMongo() {
  const uri = process.env.MONGODB_URI;
  if (!uri || uri.includes('<db_password>')) {
    console.error('❌ Error: MONGODB_URI is missing or contains a placeholder in .env');
    return;
  }

  console.log('🔄 Attempting MongoDB Connection...');
  
  const options = {
    serverSelectionTimeoutMS: 15000,
    connectTimeoutMS: 15000,
  };

  return new Promise(async (resolve) => {
    try {
        // 1. Try standard connection (uses SRV)
        console.log('📡 Trying SRV connection...');
        await mongoose.connect(uri, options);
        console.log('✅ Connected to MongoDB via SRV');
        resolve();
    } catch (err) {
        console.error('❌ SRV Connection Failed:', err.message);
        
        // 2. If SRV fails, attempt manual resolution or hardcoded fallback
        console.log('🕵️ Attempting manual shard resolution fallback...');
        const urlParts = uri.split('@');
        const credentials = urlParts[0].split('://')[1];
        const hostFull = urlParts[1].split('/')[0].split('?')[0];
        const dbAndQuery = urlParts[1].split('/')[1] || '';
        const srvHost = '_mongodb._tcp.' + hostFull;

        dns.resolveSrv(srvHost, async (srvErr, addresses) => {
            if (!srvErr && addresses.length > 0) {
                const shards = addresses.map(a => `${a.name}:${a.port}`).join(',');
                const manualUri = `mongodb://${credentials}@${shards}/${dbAndQuery}${dbAndQuery.includes('?') ? '&' : '?'}ssl=true&authSource=admin`;
                try {
                    await mongoose.connect(manualUri, options);
                    console.log('✅ Connected to MongoDB via manual shard resolution!');
                    resolve();
                    return;
                } catch (shardErr) {
                    console.error('❌ Shard Connection Failed:', shardErr.message);
                }
            }

            // 3. Final resort: Hardcoded shard
            console.log('⚠️ Using hardcoded fallback shard...');
            const fallbackUri = `mongodb://${credentials}@ac-l0ojoqj-shard-00-00.hfnid3m.mongodb.net:27017/${dbAndQuery}${dbAndQuery.includes('?') ? '&' : '?'}ssl=true&authSource=admin`;
            try { 
                await mongoose.connect(fallbackUri, options); 
                console.log('✅ Connected via hardcoded fallback!');
                resolve();
            } catch (e) { 
                console.error('❌ All connection attempts failed.');
                resolve(); // Still resolve to allow server to start, but queries will fail
            }
        });
    }
  });
}


// Removed immediate call to connectMongo, handled in startServer()


// ========== AUTH MIDDLEWARE ==========
const auth = (req, res, next) => {
  const token = req.header('x-auth-token');
  if (!token) return res.status(401).json({ message: 'No token, authorization denied. Please login.' });
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secretkey');
    req.user = decoded;
    next();
  } catch (e) {
    res.status(400).json({ message: 'Token is not valid' });
  }
};


// ========== API ROUTES ==========
app.get('/api/test', (req, res) => {
  console.log('Test route hit!');
  res.json({ message: 'API is working!' });
});


app.post('/api/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;
    const existingUser = await User.findOne({ $or: [{ email }, { username }] });
    if (existingUser) return res.status(400).json({ message: 'User already exists' });
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    const newUser = new User({ username, email, password: hashedPassword });
    await newUser.save();
    res.status(201).json({ message: 'User registered successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error: ' + error.message });
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: 'Invalid credentials' });
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(400).json({ message: 'Invalid credentials' });
    const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET || 'secretkey', { expiresIn: '24h' });
    res.json({ token, username: user.username, userId: user._id, message: 'Login successful' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
});

app.post('/api/orders', auth, async (req, res) => {
  try {
    const orderData = req.body;
    orderData.userId = req.user.userId; // Securely set userId from token
    const newOrder = new Order(orderData);
    await newOrder.save();
    res.status(201).json({ message: 'Order placed successfully', orderId: newOrder._id });
  } catch (error) {
    res.status(500).json({ message: 'Server error: ' + error.message });
  }
});

app.get('/api/my-orders', auth, async (req, res) => {
  try {
    const orders = await Order.find({ userId: req.user.userId }).sort({ createdAt: -1 });
    res.json(orders);
  } catch (error) {
    res.status(500).json({ message: 'Server error: ' + error.message });
  }
});

app.get('/api/orders', auth, async (req, res) => {
  try {
    // Only admins or specific users should see all orders, but for now we'll allow it if authorized
    const orders = await Order.find().sort({ createdAt: -1 });
    res.json(orders);
  } catch (error) {
    res.status(500).json({ message: 'Server error: ' + error.message });
  }
});


app.get('/api/users', async (req, res) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: 'Server error: ' + error.message });
  }
});

// Fallback for SPA (Catch-all)
app.use((req, res) => {
  res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html'));
});

// ========== START SERVER ==========
async function startServer() {
  await connectMongo();
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
  });
}

startServer();

