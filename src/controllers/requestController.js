/**
 * Контроллер для работы с запросами Service Desk
 */

const Request = require('../models/Request');
const { validationResult } = require('express-validator');

/**
 * Получение списка запросов с пагинацией и фильтрацией
 * GET /api/requests
 */
const getRequests = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      status,
      priority,
      category,
      assignedTo,
      createdBy,
      search,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    // Построение фильтров
    const filter = {};
    
    if (status) filter.status = status;
    if (priority) filter.priority = priority;
    if (category) filter.category = category;
    if (assignedTo) filter.assignedTo = assignedTo;
    if (createdBy) filter.createdBy = createdBy;
    
    // Поиск по тексту
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    // Построение сортировки
    const sort = {};
    sort[sortBy] = sortOrder === 'desc' ? -1 : 1;

    // Выполнение запроса с пагинацией
    const requests = await Request.find(filter)
      .populate('createdBy', 'username email')
      .populate('assignedTo', 'username email')
      .populate('comments.author', 'username')
      .sort(sort)
      .limit(limit * 1)
      .skip((page - 1) * limit);

    // Получение общего количества для пагинации
    const total = await Request.countDocuments(filter);

    res.json({
      success: true,
      data: requests,
      pagination: {
        current: parseInt(page),
        pages: Math.ceil(total / limit),
        total,
        limit: parseInt(limit)
      }
    });

  } catch (error) {
    console.error('Ошибка получения запросов:', error);
    res.status(500).json({
      success: false,
      message: 'Ошибка при получении запросов'
    });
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
      return res.status(404).json({
        success: false,
        message: 'Запрос не найден'
      });
    }

    res.json({
      success: true,
      data: request
    });

  } catch (error) {
    console.error('Ошибка получения запроса:', error);
    res.status(500).json({
      success: false,
      message: 'Ошибка при получении запроса'
    });
  }
};

/**
 * Создание нового запроса
 * POST /api/requests
 */
const createRequest = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Ошибка валидации',
        errors: errors.array()
      });
    }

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

    res.status(201).json({
      success: true,
      message: 'Запрос успешно создан',
      data: request
    });

  } catch (error) {
    console.error('Ошибка создания запроса:', error);
    res.status(500).json({
      success: false,
      message: 'Ошибка при создании запроса'
    });
  }
};

/**
 * Обновление запроса
 * PUT /api/requests/:id
 */
const updateRequest = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Ошибка валидации',
        errors: errors.array()
      });
    }

    const { title, description, category, priority, tags, assignedTo } = req.body;

    const request = await Request.findById(req.params.id);
    if (!request) {
      return res.status(404).json({
        success: false,
        message: 'Запрос не найден'
      });
    }

    // Проверка прав на редактирование
    if (request.createdBy.toString() !== req.user._id.toString() && 
        req.user.role !== 'admin' && 
        req.user.role !== 'support') {
      return res.status(403).json({
        success: false,
        message: 'Недостаточно прав для редактирования запроса'
      });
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

    res.json({
      success: true,
      message: 'Запрос успешно обновлен',
      data: request
    });

  } catch (error) {
    console.error('Ошибка обновления запроса:', error);
    res.status(500).json({
      success: false,
      message: 'Ошибка при обновлении запроса'
    });
  }
};

/**
 * Изменение статуса запроса
 * PATCH /api/requests/:id/status
 */
const changeRequestStatus = async (req, res) => {
  try {
    const { status, comment } = req.body;

    if (!['new', 'in_progress', 'pending', 'resolved', 'closed'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Неверный статус'
      });
    }

    const request = await Request.findById(req.params.id);
    if (!request) {
      return res.status(404).json({
        success: false,
        message: 'Запрос не найден'
      });
    }

    // Проверка прав на изменение статуса
    if (req.user.role === 'user' && request.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Недостаточно прав для изменения статуса'
      });
    }

    const oldStatus = request.status;
    await request.changeStatus(status, req.user._id, comment);
    await request.populate('statusHistory.changedBy', 'username');

    console.log(`✅ Статус запроса #${request._id} изменен с ${oldStatus} на ${status}`);

    res.json({
      success: true,
      message: 'Статус успешно изменен',
      data: request
    });

  } catch (error) {
    console.error('Ошибка изменения статуса:', error);
    res.status(500).json({
      success: false,
      message: 'Ошибка при изменении статуса'
    });
  }
};

/**
 * Добавление комментария к запросу
 * POST /api/requests/:id/comments
 */
const addComment = async (req, res) => {
  try {
    const { text, isInternal = false } = req.body;

    if (!text || text.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Текст комментария обязателен'
      });
    }

    const request = await Request.findById(req.params.id);
    if (!request) {
      return res.status(404).json({
        success: false,
        message: 'Запрос не найден'
      });
    }

    // Проверка прав на добавление внутренних комментариев
    if (isInternal && !['admin', 'support'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Недостаточно прав для добавления внутренних комментариев'
      });
    }

    await request.addComment(text, req.user._id, isInternal);
    await request.populate('comments.author', 'username');

    // Возвращаем только добавленный комментарий
    const newComment = request.comments[request.comments.length - 1];

    console.log(`✅ Добавлен комментарий к запросу #${request._id}`);

    res.status(201).json({
      success: true,
      message: 'Комментарий добавлен',
      data: newComment
    });

  } catch (error) {
    console.error('Ошибка добавления комментария:', error);
    res.status(500).json({
      success: false,
      message: 'Ошибка при добавлении комментария'
    });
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
      return res.status(404).json({
        success: false,
        message: 'Запрос не найден'
      });
    }

    // Только администратор может удалять запросы
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Только администратор может удалять запросы'
      });
    }

    await Request.findByIdAndDelete(req.params.id);

    console.log(`✅ Запрос #${request._id} удален администратором ${req.user.username}`);

    res.json({
      success: true,
      message: 'Запрос успешно удален'
    });

  } catch (error) {
    console.error('Ошибка удаления запроса:', error);
    res.status(500).json({
      success: false,
      message: 'Ошибка при удалении запроса'
    });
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
    const filters = {};
    if (period) {
      const now = new Date();
      switch (period) {
        case 'day':
          filters.createdAt = { $gte: new Date(now.setHours(0, 0, 0, 0)) };
          break;
        case 'week':
          filters.createdAt = { $gte: new Date(now.setDate(now.getDate() - 7)) };
          break;
        case 'month':
          filters.createdAt = { $gte: new Date(now.setMonth(now.getMonth() - 1)) };
          break;
      }
    }

    const stats = await Request.getStats(filters);

    res.json({
      success: true,
      data: stats
    });

  } catch (error) {
    console.error('Ошибка получения статистики:', error);
    res.status(500).json({
      success: false,
      message: 'Ошибка при получении статистики'
    });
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
