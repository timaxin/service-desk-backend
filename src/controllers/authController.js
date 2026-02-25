/**
 * Контроллер аутентификации
 * 
 * Использует безопасную session-based аутентификацию
 * Не хранит токены в localStorage
 */

const User = require('../models/User');
const { handleValidationErrors } = require('../utils/validationUtils');
const { sendSuccess, sendCreated, sendUnauthorized, sendServerError, handleError } = require('../utils/responseUtils');
const { isAuthenticated } = require('../utils/authUtils');

/**
 * Регистрация нового пользователя
 * POST /api/auth/register
 */
const register = async (req, res) => {
  try {
    if (!handleValidationErrors(req, res)) return;

    const { username, email, password, role } = req.body;

    // Проверка существования пользователя
    const existingUser = await User.findOne({
      $or: [{ email }, { username }]
    });

    if (existingUser) {
      return sendUnauthorized(res, 'Пользователь с таким email или именем уже существует');
    }

    // Создание нового пользователя
    const user = new User({
      username,
      email,
      password, // Будет захеширован в pre-save middleware
      role: role || 'user'
    });

    await user.save();

    // Сохранение данных в сессию
    req.session.user = {
      id: user._id,
      username: user.username,
      email: user.email,
      role: user.role
    };

    console.log(`Пользователь ${username} зарегистрирован и авторизован через сессию`);

    return sendCreated(res, {
      user: user.toSafeObject(),
      sessionActive: true
    }, 'Регистрация успешна');

  } catch (error) {
    handleError(res, error, 'Ошибка регистрации:', 'Ошибка сервера при регистрации');
  }
};

/**
 * Вход пользователя
 * POST /api/auth/login
 */
const login = async (req, res) => {
  try {
    if (!handleValidationErrors(req, res)) return;

    const { email, password } = req.body;

    // Поиск пользователя с паролем
    const user = await User.findByEmailWithPassword(email);
    if (!user) {
      return sendUnauthorized(res, 'Неверный email или пароль');
    }

    // Проверка активности пользователя
    if (!user.isActive) {
      return sendUnauthorized(res, 'Аккаунт деактивирован');
    }

    // Проверка пароля
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      return sendUnauthorized(res, 'Неверный email или пароль');
    }

    // Обновление времени последнего входа
    user.lastLogin = new Date();
    await user.save();

    // Сохранение данных в сессию
    req.session.user = {
      id: user._id,
      username: user.username,
      email: user.email,
      role: user.role
    };

    console.log(`Пользователь ${user.username} вошел через сессию`);

    return sendSuccess(res, {
      user: user.toSafeObject(),
      sessionActive: true
    }, 'Вход успешен');

  } catch (error) {
    handleError(res, error, 'Ошибка входа:', 'Ошибка сервера при входе');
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
        return sendServerError(res, 'Ошибка при выходе');
      }

      console.log(`Пользователь ${username} вышел из системы`);
      return sendSuccess(res, { sessionActive: false }, 'Выход выполнен успешно');
    });

  } catch (error) {
    handleError(res, error, 'Ошибка выхода:', 'Ошибка сервера при выходе');
  }
};

/**
 * Проверка статуса аутентификации
 * GET /api/auth/status
 */
const getStatus = (req, res) => {
  if (isAuthenticated(req)) {
    return sendSuccess(res, {
      authenticated: true,
      user: req.session.user,
      sessionActive: true
    });
  } else {
    return sendSuccess(res, {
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
    if (!isAuthenticated(req)) {
      return sendUnauthorized(res);
    }

    const user = await User.findById(req.session.user.id);
    if (!user) {
      req.session.destroy();
      return sendUnauthorized(res, 'Пользователь не найден');
    }

    return sendSuccess(res, {
      user: user.toSafeObject()
    });

  } catch (error) {
    handleError(res, error, 'Ошибка получения данных пользователя:', 'Ошибка сервера');
  }
};

module.exports = {
  register,
  login,
  logout,
  getStatus,
  getMe
};
