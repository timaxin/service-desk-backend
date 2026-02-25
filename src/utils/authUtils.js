/**
 * Утилиты для проверки прав доступа и аутентификации
 */

/**
 * Проверяет, имеет ли пользователь одну из указанных ролей
 * @param {Object} user - Объект пользователя
 * @param {Array|string} allowedRoles - Допустимые роли
 * @returns {boolean} - true если пользователь имеет доступ
 */
const hasRole = (user, allowedRoles) => {
  if (!user || !user.role) return false;
  
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  return roles.includes(user.role);
};

/**
 * Проверяет, является ли пользователь администратором
 * @param {Object} user - Объект пользователя
 * @returns {boolean} - true если пользователь администратор
 */
const isAdmin = (user) => {
  return hasRole(user, 'admin');
};

/**
 * Проверяет, является ли пользователь сотрудником поддержки или администратором
 * @param {Object} user - Объект пользователя
 * @returns {boolean} - true если пользователь support или admin
 */
const isSupportOrAdmin = (user) => {
  return hasRole(user, ['support', 'admin']);
};

/**
 * Проверяет, может ли пользователь редактировать ресурс
 * @param {Object} user - Объект пользователя
 * @param {string} resourceOwnerId - ID владельца ресурса
 * @returns {boolean} - true если пользователь может редактировать
 */
const canEditResource = (user, resourceOwnerId) => {
  if (!user) return false;
  
  // Администратор может редактировать всё
  if (user.role === 'admin') return true;
  
  // Support может редактировать всё (в зависимости от бизнес-логики)
  if (user.role === 'support') return true;
  
  // Пользователь может редактировать только свои ресурсы
  return user._id.toString() === resourceOwnerId.toString();
};

/**
 * Проверяет, может ли пользователь изменять статус ресурса
 * @param {Object} user - Объект пользователя
 * @param {string} resourceOwnerId - ID владельца ресурса
 * @returns {boolean} - true если пользователь может изменять статус
 */
const canChangeStatus = (user, resourceOwnerId) => {
  if (!user) return false;
  
  // Администратор и support могут изменять любой статус
  if (['admin', 'support'].includes(user.role)) return true;
  
  // Пользователь может изменять статус только своих ресурсов
  return user._id.toString() === resourceOwnerId.toString();
};

/**
 * Проверяет, может ли пользователь добавлять внутренние комментарии
 * @param {Object} user - Объект пользователя
 * @returns {boolean} - true если пользователь может добавлять внутренние комментарии
 */
const canAddInternalComments = (user) => {
  return isSupportOrAdmin(user);
};

/**
 * Проверяет, может ли пользователь удалять ресурс
 * @param {Object} user - Объект пользователя
 * @returns {boolean} - true если пользователь может удалять
 */
const canDeleteResource = (user) => {
  return isAdmin(user);
};

/**
 * Middleware для проверки роли пользователя
 * @param {Array|string} allowedRoles - Допустимые роли
 * @returns {Function} - Express middleware
 */
const requireRole = (allowedRoles) => {
  return (req, res, next) => {
    if (!hasRole(req.user, allowedRoles)) {
      return res.status(403).json({
        success: false,
        message: 'Недостаточно прав для выполнения операции'
      });
    }
    next();
  };
};

/**
 * Middleware для проверки администраторских прав
 * @returns {Function} - Express middleware
 */
const requireAdmin = requireRole('admin');

/**
 * Middleware для проверки прав support или admin
 * @returns {Function} - Express middleware
 */
const requireSupportOrAdmin = requireRole(['support', 'admin']);

/**
 * Проверяет, авторизован ли пользователь
 * @param {Object} req - Express request объект
 * @returns {boolean} - true если пользователь авторизован
 */
const isAuthenticated = (req) => {
  return req.session && req.session.user;
};

/**
 * Получает ID текущего пользователя из сессии
 * @param {Object} req - Express request объект
 * @returns {string|null} - ID пользователя или null
 */
const getCurrentUserId = (req) => {
  return isAuthenticated(req) ? req.session.user.id : null;
};

module.exports = {
  hasRole,
  isAdmin,
  isSupportOrAdmin,
  canEditResource,
  canChangeStatus,
  canAddInternalComments,
  canDeleteResource,
  requireRole,
  requireAdmin,
  requireSupportOrAdmin,
  isAuthenticated,
  getCurrentUserId
};
