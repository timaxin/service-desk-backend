/**
 * Утилиты для стандартизации ответов API
 */

/**
 * Успешный ответ с данными
 * @param {Object} res - Express response объект
 * @param {Object|string} data - Данные для ответа
 * @param {string} message - Сообщение об успехе
 * @param {number} statusCode - HTTP статус код (по умолчанию 200)
 */
const sendSuccess = (res, data, message = 'Операция выполнена успешно', statusCode = 200) => {
  res.status(statusCode).json({
    success: true,
    message,
    data
  });
};

/**
 * Успешный ответ с пагинацией
 * @param {Object} res - Express response объект
 * @param {Array} data - Массив данных
 * @param {Object} pagination - Объект пагинации
 * @param {string} message - Сообщение об успехе
 */
const sendSuccessWithPagination = (res, data, pagination, message = 'Данные получены') => {
  res.json({
    success: true,
    message,
    data,
    pagination
  });
};

/**
 * Ответ об успешном создании ресурса
 * @param {Object} res - Express response объект
 * @param {Object} data - Созданные данные
 * @param {string} message - Сообщение о создании
 */
const sendCreated = (res, data, message = 'Ресурс успешно создан') => {
  res.status(201).json({
    success: true,
    message,
    data
  });
};

/**
 * Ответ об ошибке валидации
 * @param {Object} res - Express response объект
 * @param {string} message - Сообщение об ошибке
 * @param {Array} errors - Массив ошибок валидации
 */
const sendValidationError = (res, message = 'Ошибка валидации', errors = []) => {
  res.status(400).json({
    success: false,
    message,
    errors
  });
};

/**
 * Ответ о том, что ресурс не найден
 * @param {Object} res - Express response объект
 * @param {string} resourceName - Название ресурса
 */
const sendNotFound = (res, resourceName = 'Ресурс') => {
  res.status(404).json({
    success: false,
    message: `${resourceName} не найден`
  });
};

/**
 * Ответ о недостатке прав
 * @param {Object} res - Express response объект
 * @param {string} message - Сообщение об ошибке
 */
const sendForbidden = (res, message = 'Недостаточно прав для выполнения операции') => {
  res.status(403).json({
    success: false,
    message
  });
};

/**
 * Ответ о неавторизованном доступе
 * @param {Object} res - Express response объект
 * @param {string} message - Сообщение об ошибке
 */
const sendUnauthorized = (res, message = 'Не авторизован') => {
  res.status(401).json({
    success: false,
    message
  });
};

/**
 * Ответ о внутренней ошибке сервера
 * @param {Object} res - Express response объект
 * @param {string} message - Сообщение об ошибке
 */
const sendServerError = (res, message = 'Внутренняя ошибка сервера') => {
  res.status(500).json({
    success: false,
    message
  });
};

/**
 * Обработчик ошибок для try-catch блоков
 * @param {Object} res - Express response объект
 * @param {Error} error - Объект ошибки
 * @param {string} contextMessage - Контекстное сообщение для логирования
 * @param {string} userMessage - Сообщение для пользователя
 */
const handleError = (res, error, contextMessage, userMessage = 'Внутренняя ошибка сервера') => {
  console.error(contextMessage, error);
  sendServerError(res, userMessage);
};

module.exports = {
  sendSuccess,
  sendSuccessWithPagination,
  sendCreated,
  sendValidationError,
  sendNotFound,
  sendForbidden,
  sendUnauthorized,
  sendServerError,
  handleError
};
