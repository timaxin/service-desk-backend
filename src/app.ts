/**
 * Главный файл приложения Service Desk Backend
 * 
 * Использует безопасную session-based аутентификацию вместо localStorage
 * httpOnly cookies защищают от XSS атак
 * Включает CSRF защиту и rate limiting
 */

import express from 'express';
import session from 'express-session';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import { Request, Response, NextFunction } from 'express';

// Загрузка переменных окружения
dotenv.config();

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
app.use(compression()); // Сжатие ответов для ускорения
app.use(morgan('combined')); // Логирование запросов

// Rate limiting - защита от подбора пароля и атак
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 минут
  max: 100, // максимум 100 запросов с одного IP
  message: 'Слишком много запросов, попробуйте позже'
});
app.use('/api/', limiter);

// CORS настройка для работы с фронтендом
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true, // Важно для работы с cookies
  optionsSuccessStatus: 200 // Для совместимости со старыми браузерами
}));

// Парсинг JSON данных
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Настройка сессий для безопасной аутентификации
app.use(session({
  secret: process.env.SESSION_SECRET || 'your-secret-key-change-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production', // https только в production
    httpOnly: true, // JavaScript не может получить доступ к cookie
    maxAge: 24 * 60 * 60 * 1000, // 24 часа
    sameSite: 'strict' // Защита от CSRF атак
  }
}));

// Подключение к MongoDB
connectDB();

// Маршруты API
app.use('/api/auth', authRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/incidents', incidentRoutes);

// Health check endpoint
app.get('/api/health', (req: Request, res: Response) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    session: req.sessionID ? 'active' : 'none'
  });
});

// Обработка ошибок
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  console.error(err.stack);
  res.status(500).json({ 
    error: 'Внутренняя ошибка сервера',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// 404 обработчик
app.use('*', (req: Request, res: Response) => {
  res.status(404).json({ error: 'Маршрут не найден' });
});

// Запуск сервера
app.listen(PORT, () => {
  console.log(`Сервер запущен на порту ${PORT}`);
  console.log(`API доступно по адресу: http://localhost:${PORT}/api`);
  console.log('Используется безопасная аутентификация через сессии');
});

export default app;
