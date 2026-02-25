/**
 * Маршруты аутентификации
 * 
 * JWT (access + refresh) передаются через httpOnly cookies
 */

import express from 'express';
import { register, login, refresh, logout, getStatus, getMe } from '../controllers/authController';
const { validateRegister, validateLogin } = require('../validators/authValidator');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

/**
 * POST /api/auth/register
 * Регистрация нового пользователя
 * 
 * После успешной регистрации пользователь автоматически авторизуется
 * Данные сохраняются в сессию, не в localStorage
 */
router.post('/register', validateRegister, register);

/**
 * POST /api/auth/login
 * Вход пользователя
 * 
 * Создает сессию с httpOnly cookie
 * Защищено от XSS атак
 */
router.post('/login', validateLogin, login);

/**
 * POST /api/auth/refresh
 * Обновление access токена по refresh токену
 */
router.post('/refresh', refresh);

/**
 * POST /api/auth/logout
 * Выход пользователя
 * 
 * Уничтожает сессию на сервере
 * Cookie автоматически удаляется
 */
router.post('/logout', logout);

/**
 * GET /api/auth/status
 * Проверка статуса аутентификации
 * 
 * Возвращает информацию о текущей сессии
 * Полезно для фронтенда при загрузке приложения
 */
router.get('/status', getStatus);

/**
 * GET /api/auth/me
 * Получение данных текущего пользователя
 * 
 * Требует активной сессии
 * Возвращает полную информацию о пользователе
 */
router.get('/me', authenticate, getMe);

export default router;
