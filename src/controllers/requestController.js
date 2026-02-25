/**
 * Контроллер для работы с запросами Service Desk
 */

const Request = require('../models/Request');
const { handleValidationErrors, validateRequiredField, validateEnum } = require('../utils/validationUtils');
const { sendSuccess, sendSuccessWithPagination, sendCreated, sendNotFound, sendForbidden, handleError } = require('../utils/responseUtils');
const { buildFilter, addTextSearch, buildSort, buildPaginationOptions, buildPaginationResponse, addPeriodFilter, executePaginatedQuery } = require('../utils/queryUtils');
const { canEditResource, canChangeStatus, canAddInternalComments, canDeleteResource } = require('../utils/authUtils');

/**
 * Получение списка запросов с пагинацией и фильтрацией
 * GET /api/requests
 */
const getRequests = async (req, res) => {
  try {
    const query = req.query;
    
    // Построение фильтров
    const filter = buildFilter(query, ['status', 'priority', 'category', 'assignedTo', 'createdBy']);
    const filterWithSearch = addTextSearch(filter, query.search, ['title', 'description']);
    const sort = buildSort(query.sortBy, query.sortOrder);
    const paginationOptions = buildPaginationOptions(query);

    // Выполнение запроса с пагинацией
    const { data: requests, total } = await executePaginatedQuery(
      Request,
      filterWithSearch,
      sort,
      paginationOptions,
      [
        { path: 'createdBy', select: 'username email' },
        { path: 'assignedTo', select: 'username email' },
        { path: 'comments.author', select: 'username' }
      ]
    );

    const pagination = buildPaginationResponse(total, paginationOptions.page, paginationOptions.limit);

    return sendSuccessWithPagination(res, requests, pagination);

  } catch (error) {
    handleError(res, error, 'Ошибка получения запросов:', 'Ошибка при получении запросов');
  }
};

/**
 * Получение одного запроса по ID
 * GET /api/requests/:id
 */
const getRequestById = async (req, res) => {
  try {
    const request = await Request.findById(req.params.id)
      .populate('createdBy', 'username email')
      .populate('assignedTo', 'username email')
      .populate('comments.author', 'username')
      .populate('statusHistory.changedBy', 'username');

    if (!request) {
      return sendNotFound(res, 'Запрос');
    }

    return sendSuccess(res, request);

  } catch (error) {
    handleError(res, error, 'Ошибка получения запроса:', 'Ошибка при получении запроса');
  }
};

/**
 * Создание нового запроса
 * POST /api/requests
 */
const createRequest = async (req, res) => {
  try {
    if (!handleValidationErrors(req, res)) return;

    const { title, description, category, priority, tags } = req.body;

    const request = new Request({
      title,
      description,
      category,
      priority,
      tags: tags || [],
      createdBy: req.user._id // Из middleware аутентификации
    });

    await request.save();

    // Заполняем данные пользователя для ответа
    await request.populate('createdBy', 'username email');

    console.log(`✅ Создан новый запрос #${request._id} пользователем ${req.user.username}`);

    return sendCreated(res, request, 'Запрос успешно создан');

  } catch (error) {
    handleError(res, error, 'Ошибка создания запроса:', 'Ошибка при создании запроса');
  }
};

/**
 * Обновление запроса
 * PUT /api/requests/:id
 */
const updateRequest = async (req, res) => {
  try {
    if (!handleValidationErrors(req, res)) return;

    const { title, description, category, priority, tags, assignedTo } = req.body;

    const request = await Request.findById(req.params.id);
    if (!request) {
      return sendNotFound(res, 'Запрос');
    }

    // Проверка прав на редактирование
    if (!canEditResource(req.user, request.createdBy)) {
      return sendForbidden(res, 'Недостаточно прав для редактирования запроса');
    }

    // Обновление полей
    if (title) request.title = title;
    if (description) request.description = description;
    if (category) request.category = category;
    if (priority) request.priority = priority;
    if (tags) request.tags = tags;
    if (assignedTo && (req.user.role === 'admin' || req.user.role === 'support')) {
      request.assignedTo = assignedTo;
    }

    await request.save();
    await request.populate('createdBy assignedTo', 'username email');

    console.log(`✅ Запрос #${request._id} обновлен пользователем ${req.user.username}`);

    return sendSuccess(res, request, 'Запрос успешно обновлен');

  } catch (error) {
    handleError(res, error, 'Ошибка обновления запроса:', 'Ошибка при обновлении запроса');
  }
};

/**
 * Изменение статуса запроса
 * PATCH /api/requests/:id/status
 */
const changeRequestStatus = async (req, res) => {
  try {
    const { status, comment } = req.body;

    if (!validateEnum(status, ['new', 'in_progress', 'pending', 'resolved', 'closed'], res, 'статус')) {
      return;
    }

    const request = await Request.findById(req.params.id);
    if (!request) {
      return sendNotFound(res, 'Запрос');
    }

    // Проверка прав на изменение статуса
    if (!canChangeStatus(req.user, request.createdBy)) {
      return sendForbidden(res, 'Недостаточно прав для изменения статуса');
    }

    const oldStatus = request.status;
    await request.changeStatus(status, req.user._id, comment);
    await request.populate('statusHistory.changedBy', 'username');

    console.log(`✅ Статус запроса #${request._id} изменен с ${oldStatus} на ${status}`);

    return sendSuccess(res, request, 'Статус успешно изменен');

  } catch (error) {
    handleError(res, error, 'Ошибка изменения статуса:', 'Ошибка при изменении статуса');
  }
};

/**
 * Добавление комментария к запросу
 * POST /api/requests/:id/comments
 */
const addComment = async (req, res) => {
  try {
    const { text, isInternal = false } = req.body;

    if (!validateRequiredField(req.body, 'text', res)) {
      return;
    }

    const request = await Request.findById(req.params.id);
    if (!request) {
      return sendNotFound(res, 'Запрос');
    }

    // Проверка прав на добавление внутренних комментариев
    if (isInternal && !canAddInternalComments(req.user)) {
      return sendForbidden(res, 'Недостаточно прав для добавления внутренних комментариев');
    }

    await request.addComment(text, req.user._id, isInternal);
    await request.populate('comments.author', 'username');

    // Возвращаем только добавленный комментарий
    const newComment = request.comments[request.comments.length - 1];

    console.log(`✅ Добавлен комментарий к запросу #${request._id}`);

    return sendCreated(res, newComment, 'Комментарий добавлен');

  } catch (error) {
    handleError(res, error, 'Ошибка добавления комментария:', 'Ошибка при добавлении комментария');
  }
};

/**
 * Удаление запроса (только для администраторов)
 * DELETE /api/requests/:id
 */
const deleteRequest = async (req, res) => {
  try {
    const request = await Request.findById(req.params.id);
    if (!request) {
      return sendNotFound(res, 'Запрос');
    }

    // Только администратор может удалять запросы
    if (!canDeleteResource(req.user)) {
      return sendForbidden(res, 'Только администратор может удалять запросы');
    }

    await Request.findByIdAndDelete(req.params.id);

    console.log(`✅ Запрос #${request._id} удален администратором ${req.user.username}`);

    return sendSuccess(res, null, 'Запрос успешно удален');

  } catch (error) {
    handleError(res, error, 'Ошибка удаления запроса:', 'Ошибка при удалении запроса');
  }
};

/**
 * Получение статистики по запросам
 * GET /api/requests/stats
 */
const getRequestsStats = async (req, res) => {
  try {
    const { period } = req.query;
    
    // Построение фильтров по периоду
    const filter = addPeriodFilter({}, period, 'createdAt');
    const stats = await Request.getStats(filter);

    return sendSuccess(res, stats);

  } catch (error) {
    handleError(res, error, 'Ошибка получения статистики:', 'Ошибка при получении статистики');
  }
};

module.exports = {
  getRequests,
  getRequestById,
  createRequest,
  updateRequest,
  changeRequestStatus,
  addComment,
  deleteRequest,
  getRequestsStats
};
