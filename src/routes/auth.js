/**
 * Маршруты аутентификации
 * 
 * ИСПОЛЬЗУЕТ БЕЗОПАСНУЮ SESSION-BASED АУТЕНТИФИКАЦИЮ
 * ВСЕ ДАННЫЕ ХРАНЯТСЯ В СЕССИИ, НЕ В LOCALSTORAGE
 */

const express = require('express');
const router = express.Router();
const { register, login, logout, getStatus, getMe } = require('../controllers/authController');
const { validateRegister, validateLogin } = require('../validators/authValidator');
const { authenticate } = require('../middleware/auth');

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

module.exports = router;
