/**
 * Конфигурация подключения к базе данных
 */

import mongoose from 'mongoose';

/**
 * Подключение к MongoDB
 */
const connectDB = async () => {
  try {
    const mongoURI = process.env['MONGODB_URI'] || 'mongodb://localhost:27017/service-desk';
    
    const options = {
      maxPoolSize: 10, // Максимум 10 подключений в пуле
      serverSelectionTimeoutMS: 5000, // Таймаут выбора сервера
      socketTimeoutMS: 45000, // Таймаут сокета
    };

    const conn = await mongoose.connect(mongoURI, options);

    console.log(`✅ MongoDB подключена: ${conn.connection.host}`);
    console.log(`📡 База данных: ${conn.connection.name}`);

    // Обработка событий подключения
    mongoose.connection.on('error', (err) => {
      console.error('❌ Ошибка подключения MongoDB:', err);
    });

    mongoose.connection.on('disconnected', () => {
      console.log('⚠️ MongoDB отключена');
    });

    // Graceful shutdown
    process.on('SIGINT', async () => {
      await mongoose.connection.close();
      console.log('🔌 MongoDB подключение закрыто');
      process.exit(0);
    });

    return conn;
  } catch (error: any) {
    console.error('❌ Ошибка подключения к MongoDB:', error.message);
    process.exit(1);
  }
};

export default connectDB;
