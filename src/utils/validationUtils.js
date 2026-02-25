/**
 * Утилиты для валидации и обработки ошибок
 */

const { validationResult } = require('express-validator');

/**
 * Проверяет результаты валидации и возвращает ошибку 400 если есть проблемы
 * @param {Object} req - Express request объект
 * @param {Object} res - Express response объект
 * @returns {boolean} - true если валидация пройдена, false если есть ошибки
 */
const handleValidationErrors = (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({
      success: false,
      message: 'Ошибка валидации',
      errors: errors.array()
    });
    return false;
  }
  return true;
};

/**
 * Проверяет обязательное поле в теле запроса
 * @param {Object} body - Тело запроса
 * @param {string} fieldName - Имя поля
 * @param {Object} res - Express response объект
 * @returns {boolean} - true если поле присутствует, false если отсутствует
 */
const validateRequiredField = (body, fieldName, res) => {
  if (!body[fieldName] || (typeof body[fieldName] === 'string' && body[fieldName].trim().length === 0)) {
    res.status(400).json({
      success: false,
      message: `Поле ${fieldName} обязательно`
    });
    return false;
  }
  return true;
};

/**
 * Проверяет значение из списка допустимых
 * @param {string} value - Проверяемое значение
 * @param {Array} allowedValues - Массив допустимых значений
 * @param {Object} res - Express response объект
 * @param {string} fieldName - Имя поля для сообщения об ошибке
 * @returns {boolean} - true если значение допустимо, false если нет
 */
const validateEnum = (value, allowedValues, res, fieldName = 'значение') => {
  if (!allowedValues.includes(value)) {
    res.status(400).json({
      success: false,
      message: `Неверный ${fieldName}`
    });
    return false;
  }
  return true;
};

module.exports = {
  handleValidationErrors,
  validateRequiredField,
  validateEnum
};
