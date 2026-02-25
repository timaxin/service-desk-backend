/**
 * Маршруты для работы с запросами Service Desk
 */

const express = require('express');
const router = express.Router();
const {
  getRequests,
  getRequestById,
  createRequest,
  updateRequest,
  changeRequestStatus,
  addComment,
  deleteRequest,
  getRequestsStats
} = require('../controllers/requestController');
const { authenticate, requireSupport } = require('../middleware/auth');
const { validateRequest, validateStatusChange, validateComment } = require('../validators/requestValidator');

/**
 * GET /api/requests
 * Получение списка запросов
 * Требуется аутентификация
 */
router.get('/', authenticate, getRequests);

/**
 * GET /api/requests/stats
 * Получение статистики по запросам
 * Требуются права поддержки или администратора
 */
router.get('/stats', authenticate, requireSupport, getRequestsStats);

/**
 * GET /api/requests/:id
 * Получение одного запроса по ID
 * Требуется аутентификация
 */
router.get('/:id', authenticate, getRequestById);

/**
 * POST /api/requests
 * Создание нового запроса
 * Требуется аутентификация
 */
router.post('/', authenticate, validateRequest, createRequest);

/**
 * PUT /api/requests/:id
 * Обновление запроса
 * Требуется аутентификация
 */
router.put('/:id', authenticate, validateRequest, updateRequest);

/**
 * PATCH /api/requests/:id/status
 * Изменение статуса запроса
 * Требуется аутентификация
 */
router.patch('/:id/status', authenticate, validateStatusChange, changeRequestStatus);

/**
 * POST /api/requests/:id/comments
 * Добавление комментария к запросу
 * Требуется аутентификация
 */
router.post('/:id/comments', authenticate, validateComment, addComment);

/**
 * DELETE /api/requests/:id
 * Удаление запроса
 * Требуются права администратора
 */
router.delete('/:id', authenticate, requireSupport, deleteRequest);

module.exports = router;
