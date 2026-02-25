/**
 * Middleware для проверки аутентификации
 * 
 * Работает с сессиями, не с токенами в localStorage
 */

import { Request, Response, NextFunction } from 'express';
import User, { IUser } from '../models/User';
import mongoose from 'mongoose';

export interface AuthenticatedRequest extends Request {
  user: IUser;
  session: any;
}

const requireAdminTyped = (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
  if (!req.user.role || req.user.role !== 'admin') {
    res.status(403).json({
      success: false,
      message: 'Требуются права администратора',
      code: 'ADMIN_REQUIRED'
    });
    return;
  }
  next();
};

const requireSupportTyped = (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
  if (!['admin', 'support'].includes(req.user.role)) {
    res.status(403).json({
      success: false,
      message: 'Требуются права поддержки или администратора',
      code: 'SUPPORT_REQUIRED'
    });
    return;
  }
  next();
};

/**
 * Проверка авторизации пользователя
 * Использует сессию вместо JWT токенов
 */
const authenticate = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void | Response> => {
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
 * Опциональная аутентификация - не блокирует запрос если нет сессии
 */
const optionalAuth = async (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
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

export {
  authenticate,
  requireAdminTyped as requireAdmin,
  requireSupportTyped as requireSupport,
  optionalAuth
};
