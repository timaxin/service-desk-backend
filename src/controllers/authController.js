/**
 * Контроллер аутентификации
 * 
 * ИСПОЛЬЗУЕТ БЕЗОПАСНУЮ SESSION-BASED АУТЕНТИФИКАЦИЮ
 * НЕ ХРАНИТ ТОКЕНЫ В LOCALSTORAGE
 */

const User = require('../models/User');
const { validationResult } = require('express-validator');

/**
 * Регистрация нового пользователя
 * POST /api/auth/register
 */
const register = async (req, res) => {
  try {
    // Проверка валидации данных
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Ошибка валидации',
        errors: errors.array()
      });
    }

    const { username, email, password, role } = req.body;

    // Проверка существования пользователя
    const existingUser = await User.findOne({
      $or: [{ email }, { username }]
    });

    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'Пользователь с таким email или именем уже существует'
      });
    }

    // Создание нового пользователя
    const user = new User({
      username,
      email,
      password, // Будет захеширован в pre-save middleware
      role: role || 'user'
    });

    await user.save();

    // Сохранение данных в сессию (НЕ В LOCALSTORAGE!)
    req.session.user = {
      id: user._id,
      username: user.username,
      email: user.email,
      role: user.role
    };

    console.log(`✅ Пользователь ${username} зарегистрирован и авторизован через сессию`);

    res.status(201).json({
      success: true,
      message: 'Регистрация успешна',
      user: user.toSafeObject(),
      sessionActive: true
    });

  } catch (error) {
    console.error('Ошибка регистрации:', error);
    res.status(500).json({
      success: false,
      message: 'Ошибка сервера при регистрации'
    });
  }
};

/**
 * Вход пользователя
 * POST /api/auth/login
 */
const login = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Ошибка валидации',
        errors: errors.array()
      });
    }

    const { email, password } = req.body;

    // Поиск пользователя с паролем
    const user = await User.findByEmailWithPassword(email);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Неверный email или пароль'
      });
    }

    // Проверка активности пользователя
    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Аккаунт деактивирован'
      });
    }

    // Проверка пароля
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Неверный email или пароль'
      });
    }

    // Обновление времени последнего входа
    user.lastLogin = new Date();
    await user.save();

    // СОХРАНЕНИЕ ДАННЫХ В СЕССИЮ (БЕЗОПАСНО!)
    req.session.user = {
      id: user._id,
      username: user.username,
      email: user.email,
      role: user.role
    };

    console.log(`✅ Пользователь ${user.username} вошел через сессию`);

    res.json({
      success: true,
      message: 'Вход успешен',
      user: user.toSafeObject(),
      sessionActive: true
    });

  } catch (error) {
    console.error('Ошибка входа:', error);
    res.status(500).json({
      success: false,
      message: 'Ошибка сервера при входе'
    });
  }
};

/**
 * Выход пользователя
 * POST /api/auth/logout
 */
const logout = async (req, res) => {
  try {
    const username = req.session?.user?.username || 'неизвестный';
    
    // Уничтожение сессии
    req.session.destroy((err) => {
      if (err) {
        console.error('Ошибка при уничтожении сессии:', err);
        return res.status(500).json({
          success: false,
          message: 'Ошибка при выходе'
        });
      }

      console.log(`✅ Пользователь ${username} вышел из системы`);
      res.json({
        success: true,
        message: 'Выход выполнен успешно',
        sessionActive: false
      });
    });

  } catch (error) {
    console.error('Ошибка выхода:', error);
    res.status(500).json({
      success: false,
      message: 'Ошибка сервера при выходе'
    });
  }
};

/**
 * Проверка статуса аутентификации
 * GET /api/auth/status
 */
const getStatus = (req, res) => {
  if (req.session && req.session.user) {
    res.json({
      success: true,
      authenticated: true,
      user: req.session.user,
      sessionActive: true
    });
  } else {
    res.json({
      success: true,
      authenticated: false,
      sessionActive: false
    });
  }
};

/**
 * Получение данных текущего пользователя
 * GET /api/auth/me
 */
const getMe = async (req, res) => {
  try {
    if (!req.session || !req.session.user) {
      return res.status(401).json({
        success: false,
        message: 'Не авторизован'
      });
    }

    const user = await User.findById(req.session.user.id);
    if (!user) {
      // Если пользователь не найден, очищаем сессию
      req.session.destroy();
      return res.status(401).json({
        success: false,
        message: 'Пользователь не найден'
      });
    }

    res.json({
      success: true,
      user: user.toSafeObject()
    });

  } catch (error) {
    console.error('Ошибка получения данных пользователя:', error);
    res.status(500).json({
      success: false,
      message: 'Ошибка сервера'
    });
  }
};

module.exports = {
  register,
  login,
  logout,
  getStatus,
  getMe
};
