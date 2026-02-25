/**
 * Контроллер для работы с инцидентами Service Desk
 */

const Incident = require('../models/Incident');
const { validationResult } = require('express-validator');

/**
 * Получение списка инцидентов с пагинацией и фильтрацией
 * GET /api/incidents
 */
const getIncidents = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      status,
      severity,
      type,
      assignedTo,
      createdBy,
      search,
      sortBy = 'detectedAt',
      sortOrder = 'desc'
    } = req.query;

    // Построение фильтров
    const filter = {};
    
    if (status) filter.status = status;
    if (severity) filter.severity = severity;
    if (type) filter.type = type;
    if (assignedTo) filter.assignedTo = assignedTo;
    if (createdBy) filter.createdBy = createdBy;
    
    // Поиск по тексту
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { incidentNumber: { $regex: search, $options: 'i' } }
      ];
    }

    // Построение сортировки
    const sort = {};
    sort[sortBy] = sortOrder === 'desc' ? -1 : 1;

    // Выполнение запроса с пагинацией
    const incidents = await Incident.find(filter)
      .populate('createdBy', 'username email')
      .populate('assignedTo', 'username email')
      .populate('responseTeam', 'username email')
      .populate('updates.author', 'username')
      .sort(sort)
      .limit(limit * 1)
      .skip((page - 1) * limit);

    // Получение общего количества для пагинации
    const total = await Incident.countDocuments(filter);

    res.json({
      success: true,
      data: incidents,
      pagination: {
        current: parseInt(page),
        pages: Math.ceil(total / limit),
        total,
        limit: parseInt(limit)
      }
    });

  } catch (error) {
    console.error('Ошибка получения инцидентов:', error);
    res.status(500).json({
      success: false,
      message: 'Ошибка при получении инцидентов'
    });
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
      return res.status(404).json({
        success: false,
        message: 'Инцидент не найден'
      });
    }

    res.json({
      success: true,
      data: incident
    });

  } catch (error) {
    console.error('Ошибка получения инцидента:', error);
    res.status(500).json({
      success: false,
      message: 'Ошибка при получении инцидента'
    });
  }
};

/**
 * Создание нового инцидента
 * POST /api/incidents
 */
const createIncident = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Ошибка валидации',
        errors: errors.array()
      });
    }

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

    res.status(201).json({
      success: true,
      message: 'Инцидент успешно создан',
      data: incident
    });

  } catch (error) {
    console.error('Ошибка создания инцидента:', error);
    res.status(500).json({
      success: false,
      message: 'Ошибка при создании инцидента'
    });
  }
};

/**
 * Обновление инцидента
 * PUT /api/incidents/:id
 */
const updateIncident = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Ошибка валидации',
        errors: errors.array()
      });
    }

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
      return res.status(404).json({
        success: false,
        message: 'Инцидент не найден'
      });
    }

    // Проверка прав на редактирование
    if (!['admin', 'support'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Недостаточно прав для редактирования инцидента'
      });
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

    res.json({
      success: true,
      message: 'Инцидент успешно обновлен',
      data: incident
    });

  } catch (error) {
    console.error('Ошибка обновления инцидента:', error);
    res.status(500).json({
      success: false,
      message: 'Ошибка при обновлении инцидента'
    });
  }
};

/**
 * Изменение статуса инцидента
 * PATCH /api/incidents/:id/status
 */
const changeIncidentStatus = async (req, res) => {
  try {
    const { status, comment } = req.body;

    if (!['new', 'investigating', 'identified', 'monitoring', 'resolved', 'closed'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Неверный статус'
      });
    }

    const incident = await Incident.findById(req.params.id);
    if (!incident) {
      return res.status(404).json({
        success: false,
        message: 'Инцидент не найден'
      });
    }

    // Проверка прав на изменение статуса
    if (!['admin', 'support'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Недостаточно прав для изменения статуса инцидента'
      });
    }

    const oldStatus = incident.status;
    await incident.changeStatus(status, req.user._id, comment);
    await incident.populate('statusHistory.changedBy', 'username');

    console.log(`✅ Статус инцидента ${incident.incidentNumber} изменен с ${oldStatus} на ${status}`);

    res.json({
      success: true,
      message: 'Статус успешно изменен',
      data: incident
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
 * Добавление обновления к инциденту
 * POST /api/incidents/:id/updates
 */
const addUpdate = async (req, res) => {
  try {
    const { message, isPublic = true } = req.body;

    if (!message || message.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Текст обновления обязателен'
      });
    }

    const incident = await Incident.findById(req.params.id);
    if (!incident) {
      return res.status(404).json({
        success: false,
        message: 'Инцидент не найден'
      });
    }

    // Проверка прав на добавление обновлений
    if (!['admin', 'support'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Недостаточно прав для добавления обновлений'
      });
    }

    await incident.addUpdate(message, req.user._id, isPublic);
    await incident.populate('updates.author', 'username');

    // Возвращаем только добавленное обновление
    const newUpdate = incident.updates[incident.updates.length - 1];

    console.log(`✅ Добавлено обновление к инциденту ${incident.incidentNumber}`);

    res.status(201).json({
      success: true,
      message: 'Обновление добавлено',
      data: newUpdate
    });

  } catch (error) {
    console.error('Ошибка добавления обновления:', error);
    res.status(500).json({
      success: false,
      message: 'Ошибка при добавлении обновления'
    });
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
      return res.status(404).json({
        success: false,
        message: 'Инцидент не найден'
      });
    }

    // Только администратор может удалять инциденты
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Только администратор может удалять инциденты'
      });
    }

    await Incident.findByIdAndDelete(req.params.id);

    console.log(`✅ Инцидент ${incident.incidentNumber} удален администратором ${req.user.username}`);

    res.json({
      success: true,
      message: 'Инцидент успешно удален'
    });

  } catch (error) {
    console.error('Ошибка удаления инцидента:', error);
    res.status(500).json({
      success: false,
      message: 'Ошибка при удалении инцидента'
    });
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
    const filters = {};
    if (period) {
      const now = new Date();
      switch (period) {
        case 'day':
          filters.detectedAt = { $gte: new Date(now.setHours(0, 0, 0, 0)) };
          break;
        case 'week':
          filters.detectedAt = { $gte: new Date(now.setDate(now.getDate() - 7)) };
          break;
        case 'month':
          filters.detectedAt = { $gte: new Date(now.setMonth(now.getMonth() - 1)) };
          break;
      }
    }

    const stats = await Incident.getStats(filters);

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
  getIncidents,
  getIncidentById,
  createIncident,
  updateIncident,
  changeIncidentStatus,
  addUpdate,
  deleteIncident,
  getIncidentsStats
};
