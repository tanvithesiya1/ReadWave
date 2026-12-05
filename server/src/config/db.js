const mongoose = require('mongoose');

const resolveMongoUri = () => process.env.MONGODB_URI || process.env.MONGO_URI;

const connectDB = async () => {
  const mongoUri = resolveMongoUri();

  if (!mongoUri) {
    throw new Error('Missing MongoDB URI. Set MONGODB_URI (or MONGO_URI) in server/.env');
  }

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 10000
    });
    console.log('MongoDB connected');
  } catch (error) {
    console.error('MongoDB connection failed:', error.message);
    process.exit(1);
  }
};

module.exports = { connectDB, resolveMongoUri };
