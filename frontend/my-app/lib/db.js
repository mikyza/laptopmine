import { Sequelize, DataTypes } from 'sequelize';
import dotenv from 'dotenv'; // 1. Import dotenv
dotenv.config();           // 2. Load the .env file immediately

export const sequelize = new Sequelize(process.env.MARIADB_URI, { 
  dialect: 'mariadb',
  logging: false, 
  dialectOptions: {} 
});


// Exported Models
export const SystemConfig = sequelize.define('SystemConfig', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  key: { type: DataTypes.STRING, allowNull: false, unique: true },
  value: { type: DataTypes.JSON },
  updatedBy: { type: DataTypes.UUID }
});

export const User = sequelize.define('User', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  // CRITICAL FIX: Changed allowNull to true to support Google Auth users who lack a phone number
  phoneNumber: { type: DataTypes.STRING, allowNull: true, unique: true }, 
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

export const Laptop = sequelize.define('Laptop', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  brand: { type: DataTypes.STRING, allowNull: false },
  modelName: { type: DataTypes.STRING, allowNull: false },
  basePrice: { type: DataTypes.FLOAT, allowNull: false },
  bfPrice: { type: DataTypes.FLOAT, defaultValue: null },
  countyPrices: { type: DataTypes.JSON, defaultValue: {} }, 
  stockQuantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  images: { type: DataTypes.JSON }, 
  specs: { type: DataTypes.JSON },  
  isFeatured: { type: DataTypes.BOOLEAN, defaultValue: false }
});

export const Order = sequelize.define('Order', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  userId: { type: DataTypes.UUID, allowNull: false },
  items: { type: DataTypes.JSON, allowNull: false }, 
  transportFee: { type: DataTypes.FLOAT, allowNull: false },
  subTotal: { type: DataTypes.FLOAT, allowNull: false },
  grandTotal: { type: DataTypes.FLOAT, allowNull: false },
  status: { type: DataTypes.ENUM('pending', 'processing', 'shipped', 'delivered', 'cancelled'), defaultValue: 'pending' },
  paymentDetails: { type: DataTypes.JSON },
  county: { type: DataTypes.STRING },
  trackingNumber: { type: DataTypes.STRING, allowNull: true } 
});

export const Review = sequelize.define('Review', {
  id: { 
    type: DataTypes.CHAR(36), 
    defaultValue: () => crypto.randomUUID(),
    primaryKey: true 
  },
  rating: { type: DataTypes.INTEGER, allowNull: false },
  comment: { type: DataTypes.TEXT },
  UserId: {
    type: DataTypes.CHAR(36),
    allowNull: false,
    references: { model: 'Users', key: 'id' }
  }
});

export const AdminLog = sequelize.define('AdminLog', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  adminId: { type: DataTypes.UUID, allowNull: false },
  action: { type: DataTypes.STRING, allowNull: false },
  targetType: { type: DataTypes.STRING, allowNull: false },
  targetId: DataTypes.STRING,
  changes: DataTypes.JSON,
  ipAddress: DataTypes.STRING
});

// Define Relationships here
User.hasMany(Order, { foreignKey: 'userId' });
Order.belongsTo(User, { foreignKey: 'userId' });

User.hasMany(Review);
Review.belongsTo(User);