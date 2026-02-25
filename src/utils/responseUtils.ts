/**
 * Утилиты для стандартизации ответов API
 */

import { ApiResponse, PaginatedResponse } from '../types';

// Определяем базовый интерфейс для Response
interface Response {
  status(code: number): Response;
  json(data: any): Response;
}

/**
 * Успешный ответ с данными
 * @param res - Express response объект
 * @param data - Данные для ответа
 * @param message - Сообщение об успехе
 * @param statusCode - HTTP статус код (по умолчанию 200)
 */
export const sendSuccess = <T>(
  res: Response, 
  data: T, 
  message: string = 'Операция выполнена успешно', 
  statusCode: number = 200
): void => {
  res.status(statusCode).json({
    success: true,
    message,
    data
  } as ApiResponse<T>);
};

/**
 * Успешный ответ с пагинацией
 * @param res - Express response объект
 * @param data - Массив данных
 * @param pagination - Объект пагинации
 * @param message - Сообщение об успехе
 */
export const sendSuccessWithPagination = <T>(
  res: Response, 
  data: T[], 
  pagination: { current: number; pages: number; total: number; limit: number }, 
  message: string = 'Данные получены'
): void => {
  res.json({
    success: true,
    message,
    data,
    pagination
  } as PaginatedResponse<T>);
};

/**
 * Ответ об успешном создании ресурса
 * @param res - Express response объект
 * @param data - Созданные данные
 * @param message - Сообщение о создании
 */
export const sendCreated = <T>(
  res: Response, 
  data: T, 
  message: string = 'Ресурс успешно создан'
): void => {
  res.status(201).json({
    success: true,
    message,
    data
  } as ApiResponse<T>);
};

/**
 * Ответ об ошибке валидации
 * @param res - Express response объект
 * @param message - Сообщение об ошибке
 * @param errors - Массив ошибок валидации
 */
export const sendValidationError = (
  res: Response, 
  message: string = 'Ошибка валидации', 
  errors: any[] = []
): void => {
  res.status(400).json({
    success: false,
    message,
    errors
  } as ApiResponse);
};

/**
 * Ответ о том, что ресурс не найден
 * @param res - Express response объект
 * @param resourceName - Название ресурса
 */
export const sendNotFound = (res: Response, resourceName: string = 'Ресурс'): void => {
  res.status(404).json({
    success: false,
    message: `${resourceName} не найден`
  } as ApiResponse);
};

/**
 * Ответ о недостатке прав
 * @param res - Express response объект
 * @param message - Сообщение об ошибке
 */
export const sendForbidden = (res: Response, message: string = 'Недостаточно прав для выполнения операции'): void => {
  res.status(403).json({
    success: false,
    message
  } as ApiResponse);
};

/**
 * Ответ о неавторизованном доступе
 * @param res - Express response объект
 * @param message - Сообщение об ошибке
 */
export const sendUnauthorized = (res: Response, message: string = 'Не авторизован'): void => {
  res.status(401).json({
    success: false,
    message
  } as ApiResponse);
};

/**
 * Ответ о внутренней ошибке сервера
 * @param res - Express response объект
 * @param message - Сообщение об ошибке
 */
export const sendServerError = (res: Response, message: string = 'Внутренняя ошибка сервера'): void => {
  res.status(500).json({
    success: false,
    message
  } as ApiResponse);
};

/**
 * Обработчик ошибок для try-catch блоков
 * @param res - Express response объект
 * @param error - Объект ошибки
 * @param contextMessage - Контекстное сообщение для логирования
 * @param userMessage - Сообщение для пользователя
 */
export const handleError = (
  res: Response, 
  error: Error, 
  contextMessage: string, 
  userMessage: string = 'Внутренняя ошибка сервера'
): void => {
  console.error(contextMessage, error);
  sendServerError(res, userMessage);
};
