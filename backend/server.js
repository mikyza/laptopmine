import { createServer } from 'http';
import { parse } from 'url';
import next from 'next';
import { Server as SocketIOServer } from 'socket.io';
import express from 'express';
import { Sequelize, DataTypes, Op } from 'sequelize';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();

const dev = process.env.NODE_ENV !== 'production';
const hostname = process.env.HOSTNAME || 'localhost';
const port = parseInt(process.env.PORT || '3000', 10);
const JWT_SECRET = process.env.JWT_SECRET || 'SUPER_SECRET_LAPTOP_STORE_KEY_2026';

// Initialize Next.js compilation app
// Initialize Next.js compilation app
const nextApp = next({ 
  dev: process.env.NODE_ENV !== 'production', 
  hostname: process.env.HOSTNAME || 'localhost', 
port: parseInt(process.env.PORT || '3000', 10),
  dir: '../frontend/my-app' // This points to your actual frontend folder
});
const nextHandler = nextApp.getRequestHandler();


console.log('🚀 Initializing premium laptop e-commerce backend platform...');

// 1. DATABASE SCHEMAS & MODELS (SEQUELIZE/MARIADB)
const sequelize = new Sequelize(process.env.MARIADB_URI, {
  dialect: 'mariadb',
  logging: false,
  dialectOptions: {} // Ensure this is empty, do NOT add socketPath here
});

const SystemConfig = sequelize.define('SystemConfig', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  key: { type: DataTypes.STRING, allowNull: false, unique: true },
  value: { type: DataTypes.JSON },
  updatedBy: { type: DataTypes.UUID }
});

const User = sequelize.define('User', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  phoneNumber: { type: DataTypes.STRING, allowNull: false, unique: true },
  password: { 
    type: DataTypes.STRING, 
    allowNull: true, 
    validate: {
      customValidator(value) {
        if (!this.googleId && !value) {
          throw new Error("Password is required if not using Google Auth");
        }
      }
    }
  },
  googleId: { type: DataTypes.STRING, unique: true },
  fullName: { type: DataTypes.STRING, allowNull: false },
  role: { type: DataTypes.ENUM('user', 'admin'), defaultValue: 'user' },
  isActive: { type: DataTypes.BOOLEAN, defaultValue: true },
  resetPasswordToken: DataTypes.STRING,
  resetPasswordExpires: DataTypes.DATE
});

const Laptop = sequelize.define('Laptop', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  brand: { type: DataTypes.STRING, allowNull: false },
  modelName: { type: DataTypes.STRING, allowNull: false },
  basePrice: { type: DataTypes.FLOAT, allowNull: false },
  bfPrice: { type: DataTypes.FLOAT, defaultValue: null },
  stockQuantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  images: { type: DataTypes.JSON }, // Stored as JSON array
  specs: { type: DataTypes.JSON },  // Stored as JSON object
  isFeatured: { type: DataTypes.BOOLEAN, defaultValue: false }
});

const Order = sequelize.define('Order', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  items: { type: DataTypes.JSON, allowNull: false }, // Stored as JSON to match Mongoose schema easily
  transportFee: { type: DataTypes.FLOAT, allowNull: false },
  subTotal: { type: DataTypes.FLOAT, allowNull: false },
  grandTotal: { type: DataTypes.FLOAT, allowNull: false },
  status: { type: DataTypes.ENUM('pending', 'processing', 'shipped', 'delivered', 'cancelled'), defaultValue: 'pending' },
  paymentDetails: { type: DataTypes.JSON }
});

const AdminLog = sequelize.define('AdminLog', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  adminId: { type: DataTypes.UUID, allowNull: false },
  action: { type: DataTypes.STRING, allowNull: false },
  targetType: { type: DataTypes.STRING, allowNull: false },
  targetId: DataTypes.STRING,
  changes: DataTypes.JSON,
  ipAddress: DataTypes.STRING
});

// Relationships
User.hasMany(Order, { foreignKey: 'userId' });
Order.belongsTo(User, { foreignKey: 'userId' });

User.hasMany(AdminLog, { foreignKey: 'adminId', as: 'Admin' });
AdminLog.belongsTo(User, { foreignKey: 'adminId', as: 'Admin' });

// ==========================================
// 2. LIVE BLACK FRIDAY ENGINE UTILS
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
        // Expired while offline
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
    const totalRemaining = Date.now() - new Date(bfState.endTime).getTime();
    if (totalRemaining >= 0) {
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
        msRemaining: Math.abs(totalRemaining)
      });
    }
  }, 1000);
}

// ==========================================
// 3. MIDDLEWARES
// ==========================================
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Access token missing' });

  jwt.verify(token, JWT_SECRET, (err, decodedUser) => {
    if (err) return res.status(403).json({ error: 'Token invalid or expired' });
    req.user = decodedUser;
    next();
  });
};

const requireAdmin = async (req, res, next) => {
  try {
    const userInstance = await User.findByPk(req.user.id);
    if (!userInstance || userInstance.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied. Administrator privileges required.' });
    }
    if (!userInstance.isActive) return res.status(403).json({ error: 'Admin account disabled' });
    req.adminUser = userInstance;
    next();
  } catch (error) {
    res.status(500).json({ error: 'Internal role evaluation crash' });
  }
};





// ==========================================
// 4. NEXT.JS PREPARATION & APP INITIALIZATION
// ==========================================
nextApp.prepare().then(async () => {
  console.log('📦 Next.js frontend rendering engine compiled.');

  // Connect Database
  await sequelize.authenticate();
  await sequelize.sync({ alter: true }); // Creates/updates tables safely
  console.log('🍃 MariaDB Online Data Core Connected successfully.');

  // Create Express App Core
  const expressApp = express();
  const server = createServer(expressApp);

  // Initialize Global Parameters if not present
  await SystemConfig.findOrCreate({
    where: { key: 'transport_fee' },
    defaults: { value: 250 }
  });
  
  await SystemConfig.findOrCreate({
    where: { key: 'black_friday' },
    defaults: { value: { active: false, endTime: null } }
  });

  // Initialize Socket Server Channels
  const io = new SocketIOServer(server, {
    cors: { origin: '*', methods: ['GET', 'POST'] }
  });
  
  initializeBlackFridayEngine(io);

  expressApp.use(cors());
  expressApp.use(express.json());

  // Socket Connection Pipeline
  io.on('connection', (socket) => {
    if (bfState.active) {
      socket.emit('blackFridayTick', { active: true, endTime: bfState.endTime });
    }
    socket.on('joinAdminChannel', (token) => {
      jwt.verify(token, JWT_SECRET, async (err, decoded) => {
        if (!err && decoded.role === 'admin') {
          socket.join('admin-dashboard-room');
        }
      });
    });
  });

  // ==========================================
  // 5. REST CORE API CONTROLLERS
  // ==========================================

  // --- PUBLIC AUTHENTICATION ENDPOINTS ---
  expressApp.post('/api/auth/signup', async (req, res) => {
    try {
      const { phoneNumber, password, fullName } = req.body;
      if (!phoneNumber || !password || !fullName) {
        return res.status(400).json({ error: 'All parameters (phoneNumber, password, fullName) are requested' });
      }
      const existingUser = await User.findOne({ where: { phoneNumber } });
      if (existingUser) return res.status(409).json({ error: 'Mobile registration payload matches active record' });

      const hashedPassword = await bcrypt.hash(password, 12);
      const newUser = await User.create({ phoneNumber, password: hashedPassword, fullName });
      
      const token = jwt.sign({ id: newUser.id, role: newUser.role }, JWT_SECRET, { expiresIn: '7d' });
      res.status(201).json({ token, user: { id: newUser.id, fullName: newUser.fullName, role: newUser.role } });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  expressApp.post('/api/auth/login', async (req, res) => {
    try {
      const { phoneNumber, password } = req.body;
      const user = await User.findOne({ where: { phoneNumber } });
      if (!user || !user.isActive) return res.status(401).json({ error: 'Invalid record entry parameters or identity match' });

      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch) return res.status(401).json({ error: 'Invalid record entry parameters or identity match' });

      const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
      res.json({ token, user: { id: user.id, fullName: user.fullName, role: user.role, phoneNumber: user.phoneNumber } });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  expressApp.post('/api/auth/google', async (req, res) => {
    try {
      const { googleId, fullName, phoneNumber } = req.body; 
      let user = await User.findOne({ 
        where: { [Op.or]: [{ googleId }, { phoneNumber }] } 
      });

      if (!user) {
        user = await User.create({ googleId, fullName, phoneNumber: phoneNumber || `G-${googleId}`, role: 'user' });
      } else if (!user.googleId) {
        user.googleId = googleId;
        await user.save();
      }

      if (!user.isActive) return res.status(403).json({ error: 'Account has been structuralized to disabled.' });
      
      const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
      res.json({ token, user: { id: user.id, fullName: user.fullName, role: user.role } });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });


  
  expressApp.post('/api/auth/forgot-password', async (req, res) => {
    try {
      const { phoneNumber } = req.body;
      const user = await User.findOne({ where: { phoneNumber } });
      if (!user) return res.status(404).json({ error: 'Identity signature mismatch' });

      const mockOtp = Math.floor(100000 + Math.random() * 900000).toString();
      user.resetPasswordToken = mockOtp; 
      user.resetPasswordExpires = Date.now() + 3600000; 
      await user.save();

      console.log(`📟 [SMS AUTHENTICATION DISPATCH HOOK] OTP Sent to ${phoneNumber}: Code -> ${mockOtp}`);
      res.json({ message: 'Authentication verification sequence sent over active channels' });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- GENERAL APP FLOW PRODUCT ENDPOINTS ---
expressApp.get('/api/products/catalog', async (req, res) => {
    try {
        // 1. Check if Laptop model exists
        if (!Laptop) {
            console.error("CRITICAL: Laptop model is undefined!");
            return res.status(500).json({ error: "Laptop model not initialized" });
        }

        // 2. Query the DB
        const laptops = await Laptop.findAll();
        console.log(`DEBUG: Database query returned ${laptops.length} laptops.`);

        // 3. Log bfState status
        console.log(`DEBUG: Current bfState.active: ${bfState ? bfState.active : 'UNDEFINED'}`);

        const optimizedCatalog = laptops.map(laptop => {
            const laptopObj = laptop.toJSON();
            let currentEffectivePrice = laptopObj.basePrice;
            
            // Check if bfState exists before using it
            if (bfState && bfState.active && laptopObj.bfPrice !== null) {
                currentEffectivePrice = laptopObj.bfPrice;
            }
            return {
                ...laptopObj,
                price: currentEffectivePrice,
                isBlackFridayApplied: (bfState && bfState.active && laptopObj.bfPrice !== null)
            };
        });

        res.json(optimizedCatalog);
    } catch (err) {
        console.error("API ERROR:", err); // This will show the actual database connection error
        res.status(500).json({ error: err.message });
    }
});

  expressApp.get('/api/products/:id', async (req, res) => {
    try {
      const laptop = await Laptop.findByPk(req.params.id);
      if (!laptop) return res.status(404).json({ error: 'Product profile index target mismatch' });
      
      const laptopObj = laptop.toJSON();
      let currentPrice = laptopObj.basePrice;
      if (bfState.active && laptopObj.bfPrice !== null) currentPrice = laptopObj.bfPrice;

      res.json({
        ...laptopObj,
        price: currentPrice,
        isBlackFridayApplied: (bfState.active && laptopObj.bfPrice !== null)
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- FULL USER ORDERS & PAYMENTS (CART COMPUTATION LOGIC) ---
  expressApp.post('/api/orders/compute-checkout', async (req, res) => {
    try {
      const { cartItems } = req.body; 
      if (!cartItems || cartItems.length === 0) return res.status(400).json({ error: 'Empty items operational profile array' });

      let computedSubTotal = 0;
      const verifiedLineItems = [];

      const feeConfig = await SystemConfig.findOne({ where: { key: 'transport_fee' } });
      const dynamicTransportFee = feeConfig ? Number(feeConfig.value) : 0;

      for (const item of cartItems) {
        const laptop = await Laptop.findByPk(item.laptopId);
        if (!laptop) return res.status(404).json({ error: `Product profile references missing record targeting identity: ${item.laptopId}` });

        let price = laptop.basePrice;
        if (bfState.active && laptop.bfPrice !== null) price = laptop.bfPrice;

        const dynamicItemCost = price * item.quantity;
        computedSubTotal += dynamicItemCost;

        verifiedLineItems.push({
          laptopId: laptop.id,
          brand: laptop.brand,
          modelName: laptop.modelName,
          quantity: item.quantity,
          pricePerItem: price,
          totalLineCost: dynamicItemCost
        });
      }

      res.json({
        lineItems: verifiedLineItems,
        transportFee: dynamicTransportFee,
        subTotal: computedSubTotal,
        grandTotal: computedSubTotal + dynamicTransportFee
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  expressApp.post('/api/orders/create', authenticateToken, async (req, res) => {
    try {
      const { cartItems, paymentMethod } = req.body;
      if (!cartItems || cartItems.length === 0) return res.status(400).json({ error: 'Order profile processing criteria lacks array items' });

      let calculatedSubtotal = 0;
      const builtOrderLineItems = [];

      const feeConfig = await SystemConfig.findOne({ where: { key: 'transport_fee' } });
      const activeTransportCharge = feeConfig ? Number(feeConfig.value) : 0;

      for (const item of cartItems) {
        const laptop = await Laptop.findByPk(item.laptopId);
        if (!laptop || laptop.stockQuantity < item.quantity) {
          return res.status(422).json({ error: `Inventory clearance threshold failure for model target code reference ID: ${item.laptopId}` });
        }

        let purchasePrice = laptop.basePrice;
        if (bfState.active && laptop.bfPrice !== null) purchasePrice = laptop.bfPrice;

        calculatedSubtotal += (purchasePrice * item.quantity);
        laptop.stockQuantity -= item.quantity; 
        await laptop.save();

        builtOrderLineItems.push({
          laptop: laptop.id,
          quantity: item.quantity,
          priceAtPurchase: purchasePrice
        });
      }

      const generatedOrder = await Order.create({
        userId: req.user.id,
        items: builtOrderLineItems,
        transportFee: activeTransportCharge,
        subTotal: calculatedSubtotal,
        grandTotal: calculatedSubtotal + activeTransportCharge,
        paymentDetails: { method: paymentMethod, isPaid: false }
      });

      io.to('admin-dashboard-room').emit('newOrderAlert', generatedOrder);
      res.status(201).json(generatedOrder);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ==========================================
  // 6. OMNIPOTENT ADMINISTRATIVE ENGINE
  // ==========================================

  // --- GLOBAL SYSTEM PARAMS & BLACK FRIDAY TOGGLE CONTROLS ---
  expressApp.post('/api/admin/config/transport', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const { amount } = req.body;
      if (amount === undefined || amount < 0) return res.status(400).json({ error: 'Invalid numeric amount criteria payload value' });

      const previousConfig = await SystemConfig.findOne({ where: { key: 'transport_fee' } });
      
      let updatedConfig;
      if (previousConfig) {
        previousConfig.value = Number(amount);
        previousConfig.updatedBy = req.adminUser.id;
        updatedConfig = await previousConfig.save();
      } else {
        updatedConfig = await SystemConfig.create({ key: 'transport_fee', value: Number(amount), updatedBy: req.adminUser.id });
      }

      await AdminLog.create({
        adminId: req.adminUser.id,
        action: 'UPDATE_TRANSPORT_FEE',
        targetType: 'config',
        changes: { from: previousConfig ? previousConfig.value : null, to: amount },
        ipAddress: req.ip
      });

      res.json({ message: 'Transport processing base modification updated', config: updatedConfig });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  expressApp.post('/api/admin/config/black-friday', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const { active, durationHours, priceOverrides } = req.body; 

      const currentBfConfig = await SystemConfig.findOne({ where: { key: 'black_friday' } });

      if (active) {
        const computedExpirationStamp = new Date(Date.now() + (durationHours * 60 * 60 * 1000));
        
        if (priceOverrides && Array.isArray(priceOverrides)) {
          for (const item of priceOverrides) {
            await Laptop.update({ bfPrice: item.promoPrice }, { where: { id: item.laptopId } });
          }
        }

        bfState.active = true;
        bfState.endTime = computedExpirationStamp.toISOString();
        
        if (currentBfConfig) {
          currentBfConfig.value = { active: true, endTime: bfState.endTime };
          currentBfConfig.updatedBy = req.adminUser.id;
          currentBfConfig.changed('value', true);
          await currentBfConfig.save();
        }

        startBfCountdown(io);
        io.emit('blackFridayStarted', { active: true, endTime: bfState.endTime });
        console.log(`🔥 Omnipotent system status modification: Black Friday broadcast trigger deployed by Admin ID ${req.adminUser.id}`);
      } else {
        if (bfState.countdownIntervalId) clearInterval(bfState.countdownIntervalId);
        bfState.active = false;
        bfState.endTime = null;

        if (currentBfConfig) {
          currentBfConfig.value = { active: false, endTime: null };
          currentBfConfig.updatedBy = req.adminUser.id;
          currentBfConfig.changed('value', true);
          await currentBfConfig.save();
        }
        
        await Laptop.update({ bfPrice: null }, { where: {} });

        io.emit('blackFridayEnded', { active: false });
        console.log('🏁 Omnipotent system status modification: Black Friday broadcast trigger halted manually.');
      }

      await AdminLog.create({
        adminId: req.adminUser.id,
        action: 'TOGGLE_BLACK_FRIDAY',
        targetType: 'config',
        changes: { before: currentBfConfig ? currentBfConfig.value : null, current: { active, durationHours } },
        ipAddress: req.ip
      });

      res.json({ message: 'Black Friday configuration modifications parsed successfully', engineState: bfState });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- USER CONTROLS AND FORCE DELETIONS / SESSIONS CONTROL ---
  expressApp.get('/api/admin/users', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const systemRegisteredUsers = await User.findAll({ attributes: { exclude: ['password'] } });
      res.json(systemRegisteredUsers);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  expressApp.put('/api/admin/users/:id/modify', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const { fullName, role, isActive } = req.body;
      const targetUserRecord = await User.findByPk(req.params.id);
      if (!targetUserRecord) return res.status(404).json({ error: 'Target identity index references an invalid document' });

      const operationalBackupPayload = { fullName: targetUserRecord.fullName, role: targetUserRecord.role, isActive: targetUserRecord.isActive };

      if (fullName !== undefined) targetUserRecord.fullName = fullName;
      if (role !== undefined) targetUserRecord.role = role;
      if (isActive !== undefined) targetUserRecord.isActive = isActive;

      await targetUserRecord.save();

      await AdminLog.create({
        adminId: req.adminUser.id,
        action: 'MODIFY_USER_PROFILE_DATA',
        targetType: 'user',
        targetId: targetUserRecord.id,
        changes: { previousState: operationalBackupPayload, targetedCurrentState: { fullName, role, isActive } },
        ipAddress: req.ip
      });

      res.json({ message: 'User reference context mapped safely', record: targetUserRecord });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  expressApp.delete('/api/admin/users/:id/destroy', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const targetRecordId = req.params.id;
      const targetUser = await User.findByPk(targetRecordId);
      if (!targetUser) return res.status(404).json({ error: 'Target user record not found' });

      await User.destroy({ where: { id: targetRecordId } });
      await Order.destroy({ where: { userId: targetRecordId } });

      await AdminLog.create({
        adminId: req.adminUser.id,
        action: 'PERMANENT_USER_DELETION_CASCADE',
        targetType: 'user',
        targetId: targetRecordId,
        changes: { wipedProfileRecordName: targetUser.fullName, verificationPhoneContact: targetUser.phoneNumber },
        ipAddress: req.ip
      });

      res.json({ message: 'Account context profile along with order cascades cleared from structural storage clusters.' });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- COMPREHENSIVE REPOSITORY LIVE OMNISCIENT AUDITING ---
  expressApp.get('/api/admin/audit-logs', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const historicAuditRegistry = await AdminLog.findAll({
        include: [{ model: User, as: 'Admin', attributes: ['fullName', 'role', 'phoneNumber'] }],
        order: [['createdAt', 'DESC']]
      });
      res.json(historicAuditRegistry);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  expressApp.get('/api/admin/user-actions/:userId', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const historicUserPurchaseHistory = await Order.findAll({ 
        where: { userId: req.params.userId } 
      });
      res.json({
        userId: req.params.userId,
        associatedOrderHistoryRecords: historicUserPurchaseHistory
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- CONTROL PRODUCT CATALOG (LAPTOP LOGISTICS) ---
  expressApp.post('/api/admin/laptops/add', authenticateToken, requireAdmin, async (req, res) => {
    try {
      const createdLaptopRecord = await Laptop.create(req.body);
      await AdminLog.create({
        adminId: req.adminUser.id,
        action: 'CREATE_LAPTOP_DOCUMENT',
        targetType: 'laptop',
        targetId: createdLaptopRecord.id,
        changes: createdLaptopRecord.toJSON(),
        ipAddress: req.ip
      });
      res.status(201).json(createdLaptopRecord);
    } catch (err) {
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
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // ==========================================
  // 7. INTERCEPT NEXT.JS ROUTING PARSING OVERRIDES
  // ==========================================
 // To this:
  expressApp.all(/.*/, (req, res) => {
    const parsedUrl = parse(req.url, true);
    nextHandler(req, res, parsedUrl);
  });
  // Establish active interface configuration port binding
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
