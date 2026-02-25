/**
 * Главный файл приложения Service Desk Backend
 * 
 * Особенности безопасности:
 * - Использует session-based аутентификацию вместо localStorage
 * - httpOnly cookies для защиты от XSS атак
 * - CSRF защита
 * - Rate limiting для предотвращения атак
 */

const express = require('express');
const session = require('express-session');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

// Импорт маршрутов
const authRoutes = require('./routes/auth');
const requestRoutes = require('./routes/requests');
const incidentRoutes = require('./routes/incidents');

// Импорт конфигурации БД
const connectDB = require('./config/database');

const app = express();
const PORT = process.env.PORT || 3000;

// Безопасные middleware
app.use(helmet()); // Защита от HTTP уязвимостей
app.use(compression()); // Сжатие ответов
app.use(morgan('combined')); // Логирование запросов

// Rate limiting - защита от брутфорс атак
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 минут
  max: 100, // максимум 100 запросов с одного IP
  message: 'Слишком много запросов, попробуйте позже'
});
app.use('/api/', limiter);

// CORS настройка для работы с фронтендом
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true, // Важно для cookies
  optionsSuccessStatus: 200 // Для старых браузеров
}));

// Парсинг JSON
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Настройка сессий - БЕЗОПАСНАЯ АУТЕНТИФИКАЦИЯ
app.use(session({
  secret: process.env.SESSION_SECRET || 'your-secret-key-change-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production', // https только в production
    httpOnly: true, // Защита от XSS - НЕЛЬЗЯ получить через JavaScript
    maxAge: 24 * 60 * 60 * 1000, // 24 часа
    sameSite: 'strict' // CSRF защита
  }
}));

// Подключение к MongoDB
connectDB();

// Маршруты API
app.use('/api/auth', authRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/incidents', incidentRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    session: req.sessionID ? 'active' : 'none'
  });
});

// Обработка ошибок
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ 
    error: 'Внутренняя ошибка сервера',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// 404 обработчик
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Маршрут не найден' });
});

// Запуск сервера
app.listen(PORT, () => {
  console.log(`🚀 Сервер запущен на порту ${PORT}`);
  console.log(`📡 API доступно по адресу: http://localhost:${PORT}/api`);
  console.log(`🔒 Используется безопасная session-based аутентификация`);
});

module.exports = app;
