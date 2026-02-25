/**
 * Контроллер аутентификации
 * 
 * Использует безопасную session-based аутентификацию
 * Не хранит токены в localStorage
 */

import { Response, Request } from 'express';
// Временно импортируем User как any, так как модели еще не переписаны на TypeScript
const UserModel = require('../models/User');
import { handleValidationErrors } from '../utils/validationUtils';
import { sendSuccess, sendCreated, sendUnauthorized, sendServerError, handleError } from '../utils/responseUtils';
import { isAuthenticated } from '../utils/authUtils';
import { SafeUser } from '../types';

/**
 * Регистрация нового пользователя
 * POST /api/auth/register
 */
export const register = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!handleValidationErrors(req, res)) return;

    const { username, email, password, role } = req.body;

    // Проверка существования пользователя
    const existingUserModel = await UserModel.findOne({
      $or: [{ email }, { username }]
    });

    if (existingUserModel) {
      return sendUnauthorized(res, 'Пользователь с таким email или именем уже существует');
    }

    // Создание нового пользователя
    const user = new UserModel({
      username,
      email,
      password, // Будет захеширован в pre-save middleware
      role: role || 'user'
    });

    await user.save();

    // Сохранение данных в сессию
    if (req.session) {
      (req.session as any).user = {
        id: user._id.toString(),
        username: user.username,
        email: user.email,
        role: user.role
      };
    }

    console.log(`Пользователь ${username} зарегистрирован и авторизован через сессию`);

    return sendCreated(res, {
      user: user.toSafeObject() as SafeUser,
      sessionActive: true
    }, 'Регистрация успешна');

  } catch (error) {
    handleError(res, error as Error, 'Ошибка регистрации:', 'Ошибка сервера при регистрации');
  }
};

/**
 * Вход пользователя
 * POST /api/auth/login
 */
export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!handleValidationErrors(req, res)) return;

    const { email, password } = req.body;

    // Поиск пользователя с паролем
    const user = await (UserModel as any).findByEmailWithPassword(email);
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
    if (req.session) {
      (req.session as any).user = {
        id: user._id.toString(),
        username: user.username,
        email: user.email,
        role: user.role
      };
    }

    console.log(`Пользователь ${user.username} вошел через сессию`);

    return sendSuccess(res, {
      user: user.toSafeObject() as SafeUser,
      sessionActive: true
    }, 'Вход успешен');

  } catch (error) {
    handleError(res, error as Error, 'Ошибка входа:', 'Ошибка сервера при входе');
  }
};

/**
 * Выход пользователя
 * POST /api/auth/logout
 */
export const logout = async (req: Request, res: Response): Promise<void> => {
  try {
    const username = (req.session as any)?.user?.username || 'неизвестный';
    
    // Уничтожение сессии
    if (req.session) {
      req.session.destroy((err: any) => {
        if (err) {
          console.error('Ошибка при уничтожении сессии:', err);
          return sendServerError(res, 'Ошибка при выходе');
        }

        console.log(`Пользователь ${username} вышел из системы`);
        return sendSuccess(res, { sessionActive: false }, 'Выход выполнен успешно');
      });
    } else {
      return sendSuccess(res, { sessionActive: false }, 'Выход выполнен успешно');
    }

  } catch (error) {
    handleError(res, error as Error, 'Ошибка выхода:', 'Ошибка сервера при выходе');
  }
};

/**
 * Проверка статуса аутентификации
 * GET /api/auth/status
 */
export const getStatus = (req: Request, res: Response): void => {
  if (isAuthenticated(req)) {
    return sendSuccess(res, {
      authenticated: true,
      user: (req.session as any).user,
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
export const getMe = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!isAuthenticated(req)) {
      return sendUnauthorized(res);
    }

    const user = await UserModel.findById((req.session as any)!.user.id);
    if (!user) {
      // Если пользователь не найден, очищаем сессию
      if (req.session) {
        req.session.destroy(() => undefined);
      }
      return sendUnauthorized(res, 'Пользователь не найден');
    }

    return sendSuccess(res, {
      user: user.toSafeObject() as SafeUser
    });

  } catch (error) {
    handleError(res, error as Error, 'Ошибка получения данных пользователя:', 'Ошибка сервера');
  }
};
