// server.js (or index.js)
import dns from 'dns';
dns.setDefaultResultOrder('ipv4first'); // <-- ADD THIS LINE RIGHT HERE

// ... rest of your imports
import express from 'express';
import { createServer } from 'http';
import { parse } from 'url';
import next from 'next';
import { Server as SocketIOServer } from 'socket.io';
import { Sequelize, DataTypes, Op } from 'sequelize';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import cors from 'cors';
import dotenv from 'dotenv';
import multer from 'multer';
import fs from 'fs';
import path, { dirname } from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

// ==========================================
// 0. SYSTEM INITIALIZATION & PATHS
// ==========================================
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const dev = process.env.NODE_ENV !== 'production';
const hostname = process.env.HOSTNAME || 'localhost';
const port = parseInt(process.env.PORT || '3000', 10);
const JWT_SECRET = process.env.JWT_SECRET || 'SUPER_SECRET_LAPTOP_STORE_KEY_2026';

console.log('🚀 Initializing premium laptop e-commerce backend platform...');
console.log('DEBUG: Booting unified index.js architecture...');

// Initialize Next.js compilation app
const nextApp = next({ 
  dev, 
  hostname, 
  port,
  dir: path.join(__dirname, '../frontend/my-app') 
});
const nextHandler = nextApp.getRequestHandler();

// ==========================================
// 1. OFFLINE UPLOAD CONFIGURATION (MULTER)
// ==========================================
const uploadDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
  console.log('DEBUG: Created missing upload directory at', uploadDir);
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname.replace(/\s+/g, '-'))
});
const upload = multer({ storage });

// ==========================================
// 2. DATABASE SCHEMAS & MODELS (SEQUELIZE/MARIADB)
// ==========================================


import { 
  User, 
  Laptop, 
  Order, 
  Review, 
  AdminLog, 
  SystemConfig, 
  sequelize 
} from './lib/db.js';

// ==========================================
// 3. LIVE BLACK FRIDAY ENGINE UTILS
// ==========================================
let bfState = {
  active: false,
  endTime: null,
  countdownIntervalId: null
};

function initializeBlackFridayEngine(io) {
  SystemConfig.findOne({ where: { key: 'black_friday' } }).then((config) => {
    if (config && config.value && config.value.active) {
      const remainingTime = new Date(config.value.endTime).getTime() - Date.now();
      if (remainingTime > 0) {
        bfState.active = true;
        bfState.endTime = config.value.endTime;
        startBfCountdown(io);
        console.log(`🔥 Black Friday Engine Restored! Active until: ${bfState.endTime}`);
      } else {
        config.value = { ...config.value, active: false };
        config.changed('value', true);
        config.save();
      }
    }
  }).catch(err => console.error('❌ Failed to boot Black Friday Engine state:', err));
}

function startBfCountdown(io) {
  if (bfState.countdownIntervalId) clearInterval(bfState.countdownIntervalId);
  
  bfState.countdownIntervalId = setInterval(() => {
    const totalRemaining = new Date(bfState.endTime).getTime() - Date.now();
    if (totalRemaining <= 0) {
      clearInterval(bfState.countdownIntervalId);
      bfState.active = false;
      bfState.endTime = null;
      io.emit('blackFridayEnded', { active: false });
      
      SystemConfig.findOne({ where: { key: 'black_friday' } }).then(config => {
        if(config) {
          config.value = { ...config.value, active: false };
          config.changed('value', true);
          config.save();
        }
      });
      console.log('🏁 Black Friday structural window has closed.');
    } else {
      io.emit('blackFridayTick', {
        active: true,
        endTime: bfState.endTime,
        msRemaining: totalRemaining
      });
    }
  }, 1000);
}

// ==========================================
// 4. MIDDLEWARES
// ==========================================
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) {
    console.log('DEBUG: Auth failed - Missing token');
    return res.status(401).json({ error: 'Access token missing' });
  }

  jwt.verify(token, JWT_SECRET, (err, decodedUser) => {
    if (err) {
      console.log('DEBUG: Auth failed - Invalid token');
      return res.status(403).json({ error: 'Token invalid or expired' });
    }
    req.user = decodedUser;
    next();
  });
};



const requireAdmin = async (req, res, next) => {
  try {
    const userInstance = await User.findByPk(req.user.id);
    if (!userInstance || userInstance.role !== 'admin') {
      console.log(`DEBUG: Admin clearance rejected for user ID: ${req.user.id}`);
      return res.status(403).json({ error: 'Access denied. Administrator privileges required.' });
    }
    if (!userInstance.isActive) return res.status(403).json({ error: 'Admin account disabled' });
    req.adminUser = userInstance;
    next();
  } catch (error) {
    console.error('DEBUG: Role evaluation crash:', error);
    res.status(500).json({ error: 'Internal role evaluation crash' });
  }
};

// ==========================================
// 5. NEXT.JS PREPARATION & APP INITIALIZATION
// ==========================================
nextApp.prepare().then(async () => {
  console.log('📦 Next.js frontend rendering engine compiled.');

  await sequelize.authenticate();
await sequelize.sync();
  console.log('🍃 MariaDB Online Data Core Connected successfully.');

  const expressApp = express();
  const server = createServer(expressApp);

  await SystemConfig.findOrCreate({ where: { key: 'transport_fee' }, defaults: { value: 250 } });
  await SystemConfig.findOrCreate({ where: { key: 'black_friday' }, defaults: { value: { active: false, endTime: null } } });

  // ==========================================
  // A. CAROUSEL SEEDING CORE
  // ==========================================
  await SystemConfig.findOrCreate({
    where: { key: 'homepage_carousel' },
    defaults: {
      value: [
        { id: "1", type: 'video', url: 'https://assets.mixkit.co/videos/preview/mixkit-typing-on-a-backlit-keyboard-in-the-dark-42211-large.mp4', title: 'Unleash Ultimate Performance', subtitle: 'Experience professional-grade next-gen laptop engineering.' },
        { id: "2", type: 'image', url: 'https://images.unsplash.com/photo-1603302576837-37561b2e2302?auto=format&fit=crop&w=1200&q=80', title: 'Sleek Design. Elite Precision.', subtitle: 'Crafted with premium materials for full-stack workflows.' },
        { id: "3", type: 'image', url: 'https://images.unsplash.com/photo-1593642632823-8f785ba67e45?auto=format&fit=crop&w=1200&q=80', title: 'Uncompromising Mobile Power', subtitle: 'Desktop-tier speed anywhere your ambitions take you.' }
      ]
    }
  });

expressApp.use(cors());

  // Use a targeted middleware that detects if a request is meant for Next.js
  // without needing to maintain a long list of excluded paths.
  expressApp.use((req, res, next) => {
    // Simply check if the request is destined for the NextAuth API route
    if (req.path.startsWith('/api/auth/')) {
      // By calling next() without running jsonParser, 
      // we leave the request stream 100% untouched for Next.js
      return next();
    }
    
    // For every other route (your custom endpoints), run the parser
    express.json()(req, res, (err) => {
      if (err) return next(err);
      express.urlencoded({ extended: true })(req, res, next);
    });
  });

  // 3. Your custom Google Sync endpoint (Now safely receiving parsed bodies)
 // Updated route path to prevent middleware interference with NextAuth
expressApp.post('/api/sync/google', async (req, res) => {
    // Because we moved this out of /api/auth/, req.body is now correctly 
    // parsed by your global express.json() middleware.
    const { googleId, fullName, email } = req.body;
    
    if (!googleId) {
      console.error("DEBUG: google-sync received an empty payload");
      return res.status(400).json({ error: "Missing identity credentials" });
    }

    try {
      let user = await User.findOne({ where: { googleId } });
      if (!user) {
        user = await User.create({ 
          googleId, 
          fullName, 
          email, // Added email since you are destructuring it
          role: 'user',
          isActive: true
        });
        console.log(`✨ Created fresh database profile for Google user: ${fullName}`);
      } else {
        console.log(`🔐 Verified existing database profile for Google user: ${fullName}`);
      }
      res.status(200).json({ message: "User synced", user });
    } catch (error) {
      console.error("Database Sync Error:", error);
      res.status(500).json({ error: "DB Sync Failed" });
    }
  });
  const io = new SocketIOServer(server, { 
    cors: { origin: '*', methods: ['GET', 'POST'] } 
  });

  initializeBlackFridayEngine(io);
  
  expressApp.use('/uploads', express.static(path.join(__dirname, 'public/uploads')));

  io.on('connection', (socket) => {
    if (bfState.active) socket.emit('blackFridayTick', { active: true, endTime: bfState.endTime });
    socket.on('joinAdminChannel', (token) => {
      jwt.verify(token, JWT_SECRET, async (err, decoded) => {
        if (!err && decoded.role === 'admin') {
          socket.join('admin-dashboard-room');
          console.log(`DEBUG: Admin joined real-time channel. Node ID: ${decoded.id}`);
        }
      });
    });
  });

  // ==========================================
  // 6. REST CORE API CONTROLLERS
  // ==========================================

  // --- PUBLIC AUTHENTICATION ENDPOINTS ---
  
 // Change path from '/api/auth/signup' to '/api/user/signup'
expressApp.post('/api/user/signup', async (req, res) => {
    try {
      const { phoneNumber, password, fullName } = req.body;
      
      // Validation will now succeed because req.body is properly parsed
      if (!phoneNumber || !password || !fullName) {
        return res.status(400).json({ error: 'All parameters required' });
      }
      
      const existingUser = await User.findOne({ where: { phoneNumber } });
      if (existingUser) {
        return res.status(409).json({ error: 'Mobile registration payload matches active record' });
      }

      const hashedPassword = await bcrypt.hash(password, 12);
      const newUser = await User.create({ phoneNumber, password: hashedPassword, fullName });
      
      const token = jwt.sign({ id: newUser.id, role: newUser.role }, JWT_SECRET, { expiresIn: '7d' });
      res.status(201).json({ token, user: { id: newUser.id, fullName: newUser.fullName, role: newUser.role } });
    } catch (err) { 
      console.error("Signup Error:", err);
      res.status(500).json({ error: err.message }); 
    }
  });

  // Change from /api/auth/login to /api/user/login
expressApp.post('/api/user/login', async (req, res) => {
    try {
      // req.body is now correctly parsed because this path doesn't start with /api/auth/
      const { phoneNumber, password } = req.body;
      
      const user = await User.findOne({ where: { phoneNumber } });
      if (!user || !user.isActive) return res.status(401).json({ error: 'Invalid record entry' });

      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch) return res.status(401).json({ error: 'Invalid record entry' });

      const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
      res.json({ token, user: { id: user.id, fullName: user.fullName, role: user.role, phoneNumber: user.phoneNumber } });
    } catch (err) { 
      console.error("Login Error:", err);
      res.status(500).json({ error: err.message }); 
    }
  });

  // --- GENERAL APP FLOW PRODUCT ENDPOINTS ---
  expressApp.get('/api/products/catalog', async (req, res) => {
    try {
        const laptops = await Laptop.findAll();
        const optimizedCatalog = laptops.map(laptop => {
            const laptopObj = laptop.toJSON();
            let currentEffectivePrice = laptopObj.basePrice;
            if (bfState && bfState.active && laptopObj.bfPrice !== null) currentEffectivePrice = laptopObj.bfPrice;
            return {
                ...laptopObj,
                price: currentEffectivePrice,
                isBlackFridayApplied: (bfState && bfState.active && laptopObj.bfPrice !== null)
            };
        });
        res.json(optimizedCatalog);
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  // --- FULL USER ORDERS & PAYMENTS ---
  expressApp.get('/api/orders/my-orders', authenticateToken, async (req, res) => {
    try {
      const orders = await Order.findAll({
        where: { userId: req.user.id },
        order: [['createdAt', 'DESC']]
      });
      res.json(orders);
    } catch (err) { 
      res.status(500).json({ error: err.message }); 
    }
  });

  expressApp.post('/api/orders/create', authenticateToken, async (req, res) => {
    try {
      const { cartItems, paymentMethod, county, shippingFee, grandTotal } = req.body;
      let calculatedSubtotal = 0;
      const builtOrderLineItems = [];

      for (const item of cartItems) {
        const laptop = await Laptop.findByPk(item.laptopId);
        if (!laptop || laptop.stockQuantity < item.quantity) return res.status(422).json({ error: `Inventory failure for ${item.laptopId}` });

        let purchasePrice = laptop.basePrice;
        if (bfState.active && laptop.bfPrice !== null) purchasePrice = laptop.bfPrice;

        calculatedSubtotal += (purchasePrice * item.quantity);
        laptop.stockQuantity -= item.quantity; 
        await laptop.save();

        builtOrderLineItems.push({ laptop: laptop.id, quantity: item.quantity, priceAtPurchase: purchasePrice });
        io.emit('stockUpdated', { laptopId: laptop.id, newStockQuantity: laptop.stockQuantity });
      }

      const activeTransportCharge = shippingFee || 0; 

      const generatedOrder = await Order.create({
        userId: req.user.id,
        items: builtOrderLineItems,
        transportFee: activeTransportCharge,
        subTotal: calculatedSubtotal,
        grandTotal: grandTotal || (calculatedSubtotal + activeTransportCharge),
        paymentDetails: { method: paymentMethod, isPaid: false },
        county: county || 'Not Specified', 
        status: 'pending' 
      });

      io.to('admin-dashboard-room').emit('newOrderAlert', generatedOrder);
      res.status(201).json(generatedOrder);
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  // ==========================================
  // 7. OMNIPOTENT ADMINISTRATIVE ENGINE
  // ==========================================

  expressApp.post('/api/admin/upload', authenticateToken, requireAdmin, upload.single('image'), (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'No file buffered to stream' });
      const fileUrl = `/uploads/${req.file.filename}`;
      res.json({ url: fileUrl });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  expressApp.put('/api/admin/orders/:id/status', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const order = await Order.findByPk(req.params.id);
      if (!order) return res.status(404).json({ error: 'Order not found' });
      
      const oldStatus = order.status;
      order.status = req.body.status;
      await order.save();

      await AdminLog.create({
        adminId: req.adminUser.id,
        action: 'UPDATE_ORDER_STATUS',
        targetType: 'order',
        targetId: order.id,
        changes: { oldStatus, newStatus: req.body.status },
        ipAddress: req.ip
      });

      res.json(order);
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  // --- USER CONTROLS AND FORCE DELETIONS ---
  expressApp.get('/api/admin/users', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const systemRegisteredUsers = await User.findAll({ attributes: { exclude: ['password'] } });
      res.json(systemRegisteredUsers);
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  expressApp.put('/api/admin/users/:id/modify', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const { fullName, role, isActive } = req.body;
      const targetUserRecord = await User.findByPk(req.params.id);
      if (!targetUserRecord) return res.status(404).json({ error: 'Invalid document' });

      if (fullName !== undefined) targetUserRecord.fullName = fullName;
      if (role !== undefined) targetUserRecord.role = role;
      if (isActive !== undefined) targetUserRecord.isActive = isActive;

      await targetUserRecord.save();
      
      await AdminLog.create({
        adminId: req.adminUser.id,
        action: 'MODIFY_USER',
        targetType: 'user',
        targetId: targetUserRecord.id,
        changes: req.body,
        ipAddress: req.ip
      });

      res.json({ message: 'User updated', record: targetUserRecord });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  expressApp.delete('/api/admin/users/:id', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const targetUserRecord = await User.findByPk(req.params.id);
      if (!targetUserRecord) return res.status(404).json({ error: 'User not found' });
      if (targetUserRecord.id === req.user.id) return res.status(403).json({ error: 'Cannot delete current active session admin' });

      await targetUserRecord.destroy();

      await AdminLog.create({
        adminId: req.adminUser.id,
        action: 'DELETE_USER',
        targetType: 'user',
        targetId: req.params.id,
        ipAddress: req.ip
      });

      res.json({ message: 'User permanently deleted' });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  // --- SYSTEM LOGS ---
  expressApp.get('/api/admin/logs', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const logs = await AdminLog.findAll({
        include: [{ model: User, as: 'Admin', attributes: ['fullName'] }],
        order: [['createdAt', 'DESC']],
        limit: 150 
      });
      res.json(logs);
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  // --- CONTROL PRODUCT CATALOG (LAPTOP LOGISTICS) ---
  expressApp.post('/api/admin/laptops/add', authenticateToken, requireAdmin, async (req, res) => {
    try {
      console.log("DEBUG: Raw Laptop Payload:", req.body); 
      const createdLaptopRecord = await Laptop.create(req.body);
      
      await AdminLog.create({
        adminId: req.adminUser.id,
        action: 'CREATE_LAPTOP',
        targetType: 'laptop',
        targetId: createdLaptopRecord.id,
        changes: { model: createdLaptopRecord.modelName },
        ipAddress: req.ip
      });
      
      res.status(201).json(createdLaptopRecord);
    } catch (err) {
      if (err.name === 'SequelizeValidationError') {
        console.error("DEBUG: VALIDATION ERROR:", err.errors.map(e => e.message));
        return res.status(400).json({ error: 'Validation Failed', details: err.errors.map(e => e.message) });
      }
      console.error("DEBUG: SERVER ERROR:", err);
      res.status(500).json({ error: err.message }); 
    }
  });

  expressApp.put('/api/admin/laptops/:id/edit', authenticateToken, requireAdmin, async (req, res) => {
    try {
      await Laptop.update(req.body, { where: { id: req.params.id } });
      const updatedLaptop = await Laptop.findByPk(req.params.id);
      
      await AdminLog.create({
        adminId: req.adminUser.id,
        action: 'EDIT_LAPTOP_SPEC_OR_PRICE',
        targetType: 'laptop',
        targetId: updatedLaptop.id,
        changes: req.body,
        ipAddress: req.ip
      });
      res.json(updatedLaptop);
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  expressApp.delete('/api/admin/laptops/:id/destroy', authenticateToken, requireAdmin, async (req, res) => {
    try {
      await Laptop.destroy({ where: { id: req.params.id } });
      
      await AdminLog.create({
        adminId: req.adminUser.id,
        action: 'DELETE_LAPTOP',
        targetType: 'laptop',
        targetId: req.params.id,
        ipAddress: req.ip
      });

      res.json({ message: 'Hardware profile wiped.' });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  // ==========================================
  // B. NEW CONFIG & REALTIME SEARCH ENDPOINTS 
  // ==========================================

  expressApp.get('/api/config/carousel', async (req, res) => {
    try {
      const config = await SystemConfig.findOne({ where: { key: 'homepage_carousel' } });
      res.json(config ? config.value : []);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  expressApp.post('/api/admin/config/carousel', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const { slides } = req.body;
      if (!Array.isArray(slides)) {
        return res.status(400).json({ error: 'Slides validation failed: input must be an array' });
      }

      let config = await SystemConfig.findOne({ where: { key: 'homepage_carousel' } });
      if (!config) {
        config = await SystemConfig.create({ key: 'homepage_carousel', value: slides });
      } else {
        config.value = slides;
        config.changed('value', true);
        await config.save();
      }

      await AdminLog.create({
        adminId: req.adminUser.id,
        action: 'UPDATE_CAROUSEL_CONFIG',
        targetType: 'config',
        changes: { slides },
        ipAddress: req.ip
      });

      res.json({ message: 'Homepage carousel configuration synchronized successfully', slides: config.value });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ==========================================
  // C. ADMIN ORDERS ROUTE WITH FULL USER DETAILS & FUZZY SEARCH (CORRECTED)
  // ==========================================
  expressApp.get('/api/admin/orders', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const { search } = req.query;
      
      // Define the include to allow filtering by User attributes
      const include = [{
        model: User,
        attributes: ['id', 'fullName', 'phoneNumber', 'role', 'isActive']
      }];

      let whereCondition = {};

      if (search && search.trim() !== '') {
        const searchStr = `%${search.trim()}%`;
        whereCondition = {
          [Op.or]: [
            { id: { [Op.like]: searchStr } },
            { county: { [Op.like]: searchStr } },
            // Use nested where on the included User model instead of $User.field$
            { '$User.fullName$': { [Op.like]: searchStr } },
            { '$User.phoneNumber$': { [Op.like]: searchStr } }
          ]
        };
      }

      const orders = await Order.findAll({
        where: whereCondition,
        include: include,
        order: [['createdAt', 'DESC']]
      });

      res.json(orders);
    } catch (err) {
      console.error("DEBUG: Order Fetch Error:", err); // Check your server terminal for the exact error message
      res.status(500).json({ error: err.message });
    }
  });

  // --- CONFIG: BLACK FRIDAY & TRANSPORT ---
  expressApp.post('/api/admin/config/transport', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const { amount } = req.body;
      const previousConfig = await SystemConfig.findOne({ where: { key: 'transport_fee' } });
      
      let updatedConfig;
      if (previousConfig) {
        previousConfig.value = Number(amount);
        updatedConfig = await previousConfig.save();
      } else {
        updatedConfig = await SystemConfig.create({ key: 'transport_fee', value: Number(amount) });
      }

      await AdminLog.create({
        adminId: req.adminUser.id,
        action: 'UPDATE_TRANSPORT_FEE',
        targetType: 'config',
        changes: { newAmount: amount },
        ipAddress: req.ip
      });

      res.json({ message: 'Transport fee updated', config: updatedConfig });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  expressApp.post('/api/admin/config/black-friday', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const { active, durationHours } = req.body; 
      const currentBfConfig = await SystemConfig.findOne({ where: { key: 'black_friday' } });

      if (active) {
        const computedExpirationStamp = new Date(Date.now() + (durationHours * 60 * 60 * 1000));
        bfState.active = true;
        bfState.endTime = computedExpirationStamp.toISOString();
        
        if (currentBfConfig) {
          currentBfConfig.value = { active: true, endTime: bfState.endTime };
          currentBfConfig.changed('value', true);
          await currentBfConfig.save();
        }

        startBfCountdown(io);
        io.emit('blackFridayStarted', { active: true, endTime: bfState.endTime });
      } else {
        if (bfState.countdownIntervalId) clearInterval(bfState.countdownIntervalId);
        bfState.active = false;
        bfState.endTime = null;

        if (currentBfConfig) {
          currentBfConfig.value = { active: false, endTime: null };
          currentBfConfig.changed('value', true);
          await currentBfConfig.save();
        }
        io.emit('blackFridayEnded', { active: false });
      }

      await AdminLog.create({
        adminId: req.adminUser.id,
        action: 'TOGGLE_BLACK_FRIDAY',
        targetType: 'config',
        changes: { active, durationHours },
        ipAddress: req.ip
      });

      res.json({ message: 'Black Friday configuration updated', engineState: bfState });
    } catch (err) { res.status(500).json({ error: err.message }); }
  });

  // ==========================================
  // 8. INTERCEPT NEXT.JS ROUTING PARSING OVERRIDES
  // ==========================================
  // ==========================================\n
// 8. INTERCEPT NEXT.JS ROUTING PARSING OVERRIDES\n
// ==========================================\n
expressApp.all(/.*/, (req, res) => {
  // EXPLICITLY IGNORE NEXTAUTH ROUTES TO PREVENT COLLISIONS
  if (req.path.startsWith('/api/auth/')) {
    // This allows Next.js/NextAuth to handle its own traffic directly
    return nextHandler(req, res, parse(req.url, true));
  }

  // Handle everything else as a standard Next.js page/route
  const parsedUrl = parse(req.url, true);
  nextHandler(req, res, parsedUrl);
});

  server.listen(port, () => {
    console.log(`\n=============================================================`);
    console.log(`💎 Premium Laptop Multi-Role Web Architecture Core Engine Is Live`);
    console.log(`📡 Serving API Requests and Live WebSockets at http://${hostname}:${port}`);
    console.log(`=============================================================\n`);
  });

}).catch((fatalInitCrashErr) => {
  console.error('❌ Root System Initialization Core Failure encountered:', fatalInitCrashErr);
  process.exit(1);
});