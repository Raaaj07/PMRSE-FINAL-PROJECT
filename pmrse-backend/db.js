const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('✅ MongoDB connected:', process.env.MONGODB_URI);
    await seedAdmin();
  } catch (err) {
    console.error('❌ MongoDB connection error:', err.message);
    process.exit(1);
  }
};

const seedAdmin = async () => {
  try {
    const User = require('./models/User');
    const { generateRSAKeyPair, encryptPrivateKey } = require('./utils/crypto');

    const existing = await User.findOne({ role: 'admin' });
    if (!existing) {
      const password = 'Admin@12345';
      const password_hash = await bcrypt.hash(password, 12);
      const { publicKey, privateKey } = await generateRSAKeyPair();
      const encryptedPrivateKey = encryptPrivateKey(privateKey);

      await User.create({
        username: 'admin',
        email: 'admin@pmrse.local',
        password_hash,
        role: 'admin',
        public_key: publicKey,
        private_key: encryptedPrivateKey,
        is_active: true,
        otp_enabled: false,
      });
      console.log('🌱 Admin user seeded: admin@pmrse.local / Admin@12345');
    }
  } catch (err) {
    console.error('Seed error:', err.message);
  }
};

module.exports = connectDB;
