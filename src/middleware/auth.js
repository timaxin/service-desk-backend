/**
 * Middleware для проверки аутентификации
 * 
 * Работает с сессиями, не с токенами в localStorage
 */

const User = require('../models/User');
const mongoose = require('mongoose');

/**
 * Проверка авторизации пользователя
 * Использует сессию вместо JWT токенов
 */
const authenticate = async (req, res, next) => {
  try {
    // Проверяем наличие сессии и пользователя в ней
    if (!req.session || !req.session.user) {
      return res.status(401).json({
        success: false,
        message: 'Требуется авторизация',
        code: 'AUTH_REQUIRED'
      });
    }

    // Валидация ID пользователя
    const userId = req.session.user.id;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      req.session.destroy();
      return res.status(401).json({
        success: false,
        message: 'Неверный ID пользователя',
        code: 'INVALID_USER_ID'
      });
    }

    // Дополнительная проверка - существует ли пользователь в БД
    const user = await User.findById(userId);
    if (!user || !user.isActive) {
      // Если пользователь не найден или деактивирован, очищаем сессию
      req.session.destroy();
      return res.status(401).json({
        success: false,
        message: 'Пользователь не найден или деактивирован',
        code: 'USER_NOT_FOUND'
      });
    }

    // Добавляем пользователя в запрос для дальнейшего использования
    req.user = user;
    next();

  } catch (error) {
    console.error('Ошибка в middleware аутентификации:', error);
    res.status(500).json({
      success: false,
      message: 'Ошибка проверки авторизации'
    });
  }
};

/**
 * Проверка прав администратора
 */
const requireAdmin = (req, res, next) => {
  if (!req.user || !req.user.role || req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Требуются права администратора',
      code: 'ADMIN_REQUIRED'
    });
  }
  next();
};

/**
 * Проверка прав поддержки или администратора
 */
const requireSupport = (req, res, next) => {
  if (!req.user || !req.user.role || !['admin', 'support'].includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: 'Требуются права поддержки или администратора',
      code: 'SUPPORT_REQUIRED'
    });
  }
  next();
};

/**
 * Опциональная аутентификация - не блокирует запрос если нет сессии
 */
const optionalAuth = async (req, res, next) => {
  try {
    if (req.session && req.session.user) {
      const userId = req.session.user.id;
      if (mongoose.Types.ObjectId.isValid(userId)) {
        const user = await User.findById(userId);
        if (user && user.isActive) {
          req.user = user;
        }
      }
    }
    next();
  } catch (error) {
    console.error('Ошибка в optionalAuth middleware:', error);
    next(); // Продолжаем даже если ошибка
  }
};

module.exports = {
  authenticate,
  requireAdmin,
  requireSupport,
  optionalAuth
};
