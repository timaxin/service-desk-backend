/**
 * Маршруты для работы с инцидентами Service Desk
 */

const express = require('express');
const router = express.Router();
const {
  getIncidents,
  getIncidentById,
  createIncident,
  updateIncident,
  changeIncidentStatus,
  addUpdate,
  deleteIncident,
  getIncidentsStats
} = require('../controllers/incidentController');
const { authenticate, requireSupport } = require('../middleware/auth');
const { validateIncident, validateIncidentStatus, validateUpdate } = require('../validators/incidentValidator');

/**
 * GET /api/incidents
 * Получение списка инцидентов
 * Требуется аутентификация
 */
router.get('/', authenticate, getIncidents);

/**
 * GET /api/incidents/stats
 * Получение статистики по инцидентам
 * Требуются права поддержки или администратора
 */
router.get('/stats', authenticate, requireSupport, getIncidentsStats);

/**
 * GET /api/incidents/:id
 * Получение одного инцидента по ID
 * Требуется аутентификация
 */
router.get('/:id', authenticate, getIncidentById);

/**
 * POST /api/incidents
 * Создание нового инцидента
 * Требуются права поддержки или администратора
 */
router.post('/', authenticate, requireSupport, validateIncident, createIncident);

/**
 * PUT /api/incidents/:id
 * Обновление инцидента
 * Требуются права поддержки или администратора
 */
router.put('/:id', authenticate, requireSupport, validateIncident, updateIncident);

/**
 * PATCH /api/incidents/:id/status
 * Изменение статуса инцидента
 * Требуются права поддержки или администратора
 */
router.patch('/:id/status', authenticate, requireSupport, validateIncidentStatus, changeIncidentStatus);

/**
 * POST /api/incidents/:id/updates
 * Добавление обновления к инциденту
 * Требуются права поддержки или администратора
 */
router.post('/:id/updates', authenticate, requireSupport, validateUpdate, addUpdate);

/**
 * DELETE /api/incidents/:id
 * Удаление инцидента
 * Требуются права администратора
 */
router.delete('/:id', authenticate, requireSupport, deleteIncident);

module.exports = router;
