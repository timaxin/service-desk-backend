/**
 * Middleware для проверки аутентификации
 * 
 * Работает с JWT (access token) в httpOnly cookie
 */

import { Request, Response, NextFunction } from 'express';
import User, { IUser } from '../models/User';
import { verifyAccessToken } from '../utils/jwtUtils';

export interface AuthenticatedRequest extends Request {
  user: IUser;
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
 * Использует access token из httpOnly cookie
 */
const authenticate = async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void | Response> => {
  try {
    const accessToken = (req as any).cookies?.accessToken as string | undefined;
    if (!accessToken) {
      console.log('[AUTH] 401 missing accessToken cookie');
      return res.status(401).json({
        success: false,
        message: 'Требуется авторизация',
        code: 'AUTH_REQUIRED'
      });
    }

    const payload = verifyAccessToken(accessToken);
    const userId = payload.sub;

    // Дополнительная проверка - существует ли пользователь в БД
    const user = await User.findById(userId);
    if (!user || !user.isActive) {
      console.log('[AUTH] 401 user not found or inactive', { userId });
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
    console.log('[AUTH] 401 invalid access token');
    res.status(401).json({
      success: false,
      message: 'Требуется авторизация',
      code: 'AUTH_REQUIRED'
    });
  }
};

/**
 * Опциональная аутентификация - не блокирует запрос если нет сессии
 */
const optionalAuth = async (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
  try {
    const accessToken = (req as any).cookies?.accessToken as string | undefined;
    if (accessToken) {
      const payload = verifyAccessToken(accessToken);
      const user = await User.findById(payload.sub);
      if (user && user.isActive) {
        req.user = user;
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
