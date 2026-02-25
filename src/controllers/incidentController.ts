/**
 * Контроллер для работы с инцидентами Service Desk
 */

import { Response, Request } from 'express';
import { AuthenticatedRequest } from '../middleware/auth';
// Временно импортируем Incident как any, так как модели еще не переписаны на TypeScript
const IncidentModel = require('../models/Incident');
import { handleValidationErrors, validateRequiredField, validateEnum } from '../utils/validationUtils';
import { sendSuccess, sendSuccessWithPagination, sendCreated, sendNotFound, sendForbidden, handleError } from '../utils/responseUtils';
import { buildFilter, addTextSearch, buildSort, buildPaginationOptions, buildPaginationResponse, addPeriodFilter, executePaginatedQuery } from '../utils/queryUtils';
import { isSupportOrAdmin, canDeleteResource } from '../utils/authUtils';

/**
 * Получение списка инцидентов с пагинацией и фильтрацией
 * GET /api/incidents
 */
export const getIncidents = async (req: Request, res: Response): Promise<void> => {
  try {
    const query = req.query;
    
    // Построение фильтров
    const filter = buildFilter(query, ['status', 'severity', 'type', 'assignedTo', 'createdBy']);
    const filterWithSearch = addTextSearch(filter, query['search'] as string, ['title', 'description', 'incidentNumber']);
    const sort = buildSort(query['sortBy'] as string, query['sortOrder'] as 'asc' | 'desc' | undefined);
    const paginationOptions = buildPaginationOptions(query);

    // Выполнение запроса с пагинацией
    const { data: incidents, total } = await executePaginatedQuery(
      IncidentModel,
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
    handleError(res, error as Error, 'Ошибка получения инцидентов:', 'Ошибка при получении инцидентов');
  }
};

/**
 * Получение одного инцидента по ID
 * GET /api/incidents/:id
 */
export const getIncidentById = async (req: Request, res: Response): Promise<void> => {
  try {
    const incident = await IncidentModel.findById(req.params['id'])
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
    handleError(res, error as Error, 'Ошибка получения инцидента:', 'Ошибка при получении инцидента');
  }
};

/**
 * Создание нового инцидента
 * POST /api/incidents
 */
export const createIncident = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!handleValidationErrors(req, res)) return;

    const { title, description, severity, type, affectedServices = [], affectedUsers = { estimated: 0, actual: 0 }, startedAt } = req.body;

    const newIncident = new IncidentModel({
      title,
      description,
      severity,
      type,
      affectedServices: affectedServices || [],
      affectedUsers: affectedUsers || { estimated: 0, actual: 0 },
      startedAt: startedAt || new Date(),
      createdBy: (req as any).user._id
    });

    await newIncident.save();

    // Заполняем данные пользователя для ответа
    await newIncident.populate('createdBy', 'username email');

    console.log(`✅ Создан новый инцидент ${newIncident.incidentNumber} пользователем ${(req as any).user.username}`);

    return sendCreated(res, newIncident, 'Инцидент успешно создан');

  } catch (error) {
    handleError(res, error as Error, 'Ошибка создания инцидента:', 'Ошибка при создании инцидента');
  }
};

/**
 * Обновление инцидента
 * PUT /api/incidents/:id
 */
export const updateIncident = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!handleValidationErrors(req, res)) return;

    const { title, description, severity, type, affectedServices, affectedUsers, assignedTo, responseTeam, rootCause, resolution, preventionPlan, impactCost } = req.body;
    const incident = await IncidentModel.findById(req.params['id']);
    if (!incident) {
      return sendNotFound(res, 'Инцидент');
    }

    // Проверка прав на редактирование
    if (!isSupportOrAdmin((req as any).user)) {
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

    console.log(`✅ Инцидент ${incident.incidentNumber} обновлен пользователем ${(req as any).user.username}`);

    return sendSuccess(res, incident, 'Инцидент успешно обновлен');

  } catch (error) {
    handleError(res, error as Error, 'Ошибка обновления инцидента:', 'Ошибка при обновлении инцидента');
  }
};

/**
 * Изменение статуса инцидента
 * PATCH /api/incidents/:id/status
 */
export const changeIncidentStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const { status, comment } = req.body;

    if (!validateEnum(status, ['new', 'investigating', 'identified', 'monitoring', 'resolved', 'closed'], res, 'статус')) {
      return;
    }

    const incident = await IncidentModel.findById(req.params['id']);
    if (!incident) {
      return sendNotFound(res, 'Инцидент');
    }

    // Проверка прав на изменение статуса
    if (!isSupportOrAdmin((req as any).user)) {
      return sendForbidden(res, 'Недостаточно прав для изменения статуса инцидента');
    }

    const oldStatus = incident.status;
    await incident.changeStatus(status, (req as any).user._id, comment);
    await incident.populate('statusHistory.changedBy', 'username');

    console.log(`✅ Статус инцидента ${incident.incidentNumber} изменен с ${oldStatus} на ${status}`);

    return sendSuccess(res, incident, 'Статус успешно изменен');

  } catch (error) {
    handleError(res, error as Error, 'Ошибка изменения статуса:', 'Ошибка при изменении статуса');
  }
};

/**
 * Добавление обновления к инциденту
 * POST /api/incidents/:id/updates
 */
export const addUpdate = async (req: Request, res: Response): Promise<void> => {
  try {
    const { message, isPublic = true } = req.body;

    if (!validateRequiredField(req.body, 'message', res)) {
      return;
    }

    const incident = await IncidentModel.findById(req.params['id']);
    if (!incident) {
      return sendNotFound(res, 'Инцидент');
    }

    // Проверка прав на добавление обновлений
    if (!isSupportOrAdmin((req as any).user)) {
      return sendForbidden(res, 'Недостаточно прав для добавления обновлений');
    }

    await incident.addUpdate(message, (req as any).user._id, isPublic);
    await incident.populate('updates.author', 'username');

    // Возвращаем только добавленное обновление
    const newUpdate = incident.updates[incident.updates.length - 1];

    console.log(`✅ Добавлено обновление к инциденту ${incident.incidentNumber}`);

    return sendCreated(res, newUpdate, 'Обновление добавлено');

  } catch (error) {
    handleError(res, error as Error, 'Ошибка добавления обновления:', 'Ошибка при добавлении обновления');
  }
};

/**
 * Удаление инцидента (только для администраторов)
 * DELETE /api/incidents/:id
 */
export const deleteIncident = async (req: Request, res: Response): Promise<void> => {
  try {
    const incident = await IncidentModel.findById(req.params['id']);
    if (!incident) {
      return sendNotFound(res, 'Инцидент');
    }

    // Только администратор может удалять инциденты
    if (!canDeleteResource((req as any).user)) {
      return sendForbidden(res, 'Только администратор может удалять инциденты');
    }

    await IncidentModel.findByIdAndDelete(req.params['id']);

    console.log(`✅ Инцидент ${incident.incidentNumber} удален администратором ${(req as any).user.username}`);

    return sendSuccess(res, null, 'Инцидент успешно удален');

  } catch (error) {
    handleError(res, error as Error, 'Ошибка удаления инцидента:', 'Ошибка при удалении инцидента');
  }
};

/**
 * Получение статистики по инцидентам
 * GET /api/incidents/stats
 */
export const getIncidentsStats = async (req: Request, res: Response): Promise<void> => {
  try {
    const { period } = req.query;
    
    // Построение фильтров по периоду
    const filter = addPeriodFilter({}, period as string, 'createdAt');
    const stats = await IncidentModel.getStats(filter);

    return sendSuccess(res, stats);

  } catch (error) {
    handleError(res, error as Error, 'Ошибка получения статистики:', 'Ошибка при получении статистики');
  }
};
