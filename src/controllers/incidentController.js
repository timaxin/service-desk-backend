/**
 * Контроллер для работы с инцидентами Service Desk
 */

const Incident = require('../models/Incident');
const { handleValidationErrors, validateRequiredField, validateEnum } = require('../utils/validationUtils');
const { sendSuccess, sendSuccessWithPagination, sendCreated, sendNotFound, sendForbidden, handleError } = require('../utils/responseUtils');
const { buildFilter, addTextSearch, buildSort, buildPaginationOptions, buildPaginationResponse, addPeriodFilter, executePaginatedQuery } = require('../utils/queryUtils');
const { isSupportOrAdmin, canDeleteResource } = require('../utils/authUtils');

/**
 * Получение списка инцидентов с пагинацией и фильтрацией
 * GET /api/incidents
 */
const getIncidents = async (req, res) => {
  try {
    const query = req.query;
    
    // Построение фильтров
    const filter = buildFilter(query, ['status', 'severity', 'type', 'assignedTo', 'createdBy']);
    const filterWithSearch = addTextSearch(filter, query.search, ['title', 'description', 'incidentNumber']);
    const sort = buildSort(query.sortBy, query.sortOrder);
    const paginationOptions = buildPaginationOptions(query);

    // Выполнение запроса с пагинацией
    const { data: incidents, total } = await executePaginatedQuery(
      Incident,
      filterWithSearch,
      sort,
      paginationOptions,
      [
        { path: 'createdBy', select: 'username email' },
        { path: 'assignedTo', select: 'username email' },
        { path: 'responseTeam', select: 'username email' },
        { path: 'updates.author', select: 'username' }
      ]
    );

    const pagination = buildPaginationResponse(total, paginationOptions.page, paginationOptions.limit);

    return sendSuccessWithPagination(res, incidents, pagination);

  } catch (error) {
    handleError(res, error, 'Ошибка получения инцидентов:', 'Ошибка при получении инцидентов');
  }
};

/**
 * Получение одного инцидента по ID
 * GET /api/incidents/:id
 */
const getIncidentById = async (req, res) => {
  try {
    const incident = await Incident.findById(req.params.id)
      .populate('createdBy', 'username email')
      .populate('assignedTo', 'username email')
      .populate('responseTeam', 'username email')
      .populate('updates.author', 'username')
      .populate('statusHistory.changedBy', 'username')
      .populate('relatedRequests', 'title status');

    if (!incident) {
      return sendNotFound(res, 'Инцидент');
    }

    return sendSuccess(res, incident);

  } catch (error) {
    handleError(res, error, 'Ошибка получения инцидента:', 'Ошибка при получении инцидента');
  }
};

/**
 * Создание нового инцидента
 * POST /api/incidents
 */
const createIncident = async (req, res) => {
  try {
    if (!handleValidationErrors(req, res)) return;

    const {
      title,
      description,
      severity,
      type,
      affectedServices,
      affectedUsers,
      startedAt
    } = req.body;

    const incident = new Incident({
      title,
      description,
      severity,
      type,
      affectedServices: affectedServices || [],
      affectedUsers: affectedUsers || { estimated: 0, actual: 0 },
      startedAt: startedAt || new Date(),
      createdBy: req.user._id
    });

    await incident.save();

    // Заполняем данные пользователя для ответа
    await incident.populate('createdBy', 'username email');

    console.log(`✅ Создан новый инцидент ${incident.incidentNumber} пользователем ${req.user.username}`);

    return sendCreated(res, incident, 'Инцидент успешно создан');

  } catch (error) {
    handleError(res, error, 'Ошибка создания инцидента:', 'Ошибка при создании инцидента');
  }
};

/**
 * Обновление инцидента
 * PUT /api/incidents/:id
 */
const updateIncident = async (req, res) => {
  try {
    if (!handleValidationErrors(req, res)) return;

    const {
      title,
      description,
      severity,
      type,
      affectedServices,
      affectedUsers,
      assignedTo,
      responseTeam,
      rootCause,
      resolution,
      preventionPlan,
      impactCost
    } = req.body;

    const incident = await Incident.findById(req.params.id);
    if (!incident) {
      return sendNotFound(res, 'Инцидент');
    }

    // Проверка прав на редактирование
    if (!isSupportOrAdmin(req.user)) {
      return sendForbidden(res, 'Недостаточно прав для редактирования инцидента');
    }

    // Обновление полей
    if (title) incident.title = title;
    if (description) incident.description = description;
    if (severity) incident.severity = severity;
    if (type) incident.type = type;
    if (affectedServices) incident.affectedServices = affectedServices;
    if (affectedUsers) incident.affectedUsers = affectedUsers;
    if (assignedTo) incident.assignedTo = assignedTo;
    if (responseTeam) incident.responseTeam = responseTeam;
    if (rootCause) incident.rootCause = rootCause;
    if (resolution) incident.resolution = resolution;
    if (preventionPlan) incident.preventionPlan = preventionPlan;
    if (impactCost) incident.impactCost = impactCost;

    await incident.save();
    await incident.populate('createdBy assignedTo responseTeam', 'username email');

    console.log(`✅ Инцидент ${incident.incidentNumber} обновлен пользователем ${req.user.username}`);

    return sendSuccess(res, incident, 'Инцидент успешно обновлен');

  } catch (error) {
    handleError(res, error, 'Ошибка обновления инцидента:', 'Ошибка при обновлении инцидента');
  }
};

/**
 * Изменение статуса инцидента
 * PATCH /api/incidents/:id/status
 */
const changeIncidentStatus = async (req, res) => {
  try {
    const { status, comment } = req.body;

    if (!validateEnum(status, ['new', 'investigating', 'identified', 'monitoring', 'resolved', 'closed'], res, 'статус')) {
      return;
    }

    const incident = await Incident.findById(req.params.id);
    if (!incident) {
      return sendNotFound(res, 'Инцидент');
    }

    // Проверка прав на изменение статуса
    if (!isSupportOrAdmin(req.user)) {
      return sendForbidden(res, 'Недостаточно прав для изменения статуса инцидента');
    }

    const oldStatus = incident.status;
    await incident.changeStatus(status, req.user._id, comment);
    await incident.populate('statusHistory.changedBy', 'username');

    console.log(`✅ Статус инцидента ${incident.incidentNumber} изменен с ${oldStatus} на ${status}`);

    return sendSuccess(res, incident, 'Статус успешно изменен');

  } catch (error) {
    handleError(res, error, 'Ошибка изменения статуса:', 'Ошибка при изменении статуса');
  }
};

/**
 * Добавление обновления к инциденту
 * POST /api/incidents/:id/updates
 */
const addUpdate = async (req, res) => {
  try {
    const { message, isPublic = true } = req.body;

    if (!validateRequiredField(req.body, 'message', res)) {
      return;
    }

    const incident = await Incident.findById(req.params.id);
    if (!incident) {
      return sendNotFound(res, 'Инцидент');
    }

    // Проверка прав на добавление обновлений
    if (!isSupportOrAdmin(req.user)) {
      return sendForbidden(res, 'Недостаточно прав для добавления обновлений');
    }

    await incident.addUpdate(message, req.user._id, isPublic);
    await incident.populate('updates.author', 'username');

    // Возвращаем только добавленное обновление
    const newUpdate = incident.updates[incident.updates.length - 1];

    console.log(`✅ Добавлено обновление к инциденту ${incident.incidentNumber}`);

    return sendCreated(res, newUpdate, 'Обновление добавлено');

  } catch (error) {
    handleError(res, error, 'Ошибка добавления обновления:', 'Ошибка при добавлении обновления');
  }
};

/**
 * Удаление инцидента (только для администраторов)
 * DELETE /api/incidents/:id
 */
const deleteIncident = async (req, res) => {
  try {
    const incident = await Incident.findById(req.params.id);
    if (!incident) {
      return sendNotFound(res, 'Инцидент');
    }

    // Только администратор может удалять инциденты
    if (!canDeleteResource(req.user)) {
      return sendForbidden(res, 'Только администратор может удалять инциденты');
    }

    await Incident.findByIdAndDelete(req.params.id);

    console.log(`✅ Инцидент ${incident.incidentNumber} удален администратором ${req.user.username}`);

    return sendSuccess(res, null, 'Инцидент успешно удален');

  } catch (error) {
    handleError(res, error, 'Ошибка удаления инцидента:', 'Ошибка при удалении инцидента');
  }
};

/**
 * Получение статистики по инцидентам
 * GET /api/incidents/stats
 */
const getIncidentsStats = async (req, res) => {
  try {
    const { period } = req.query;
    
    // Построение фильтров по периоду
    const filter = addPeriodFilter({}, period, 'detectedAt');
    const stats = await Incident.getStats(filter);

    return sendSuccess(res, stats);

  } catch (error) {
    handleError(res, error, 'Ошибка получения статистики:', 'Ошибка при получении статистики');
  }
};

module.exports = {
  getIncidents,
  getIncidentById,
  createIncident,
  updateIncident,
  changeIncidentStatus,
  addUpdate,
  deleteIncident,
  getIncidentsStats
};
