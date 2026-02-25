/**
 * Модель инцидента в Service Desk
 * 
 * Инциденты - это сбои и проблемы в системе, влияющие на пользователей
 */

const mongoose = require('mongoose');

const incidentSchema = new mongoose.Schema({
  // Уникальный номер инцидента
  incidentNumber: {
    type: String,
    required: true,
    unique: true,
    match: [/^INC-\d{6}$/, 'Номер инцидента должен быть в формате INC-XXXXXX']
  },
  title: {
    type: String,
    required: [true, 'Заголовок инцидента обязателен'],
    trim: true,
    maxlength: [200, 'Заголовок не может превышать 200 символов']
  },
  description: {
    type: String,
    required: [true, 'Описание инцидента обязательно'],
    trim: true,
    maxlength: [2000, 'Описание не может превышать 2000 символов']
  },
  // Критичность инцидента
  severity: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    required: true,
    default: 'medium'
  },
  // Статус инцидента
  status: {
    type: String,
    enum: ['new', 'investigating', 'identified', 'monitoring', 'resolved', 'closed'],
    default: 'new'
  },
  // Тип инцидента
  type: {
    type: String,
    enum: ['system_failure', 'performance', 'security', 'data_loss', 'network', 'other'],
    required: true,
    default: 'other'
  },
  // Затронутые системы/сервисы
  affectedServices: [{
    name: {
      type: String,
      required: true,
      maxlength: [100, 'Название сервиса не может превышать 100 символов']
    },
    impact: {
      type: String,
      enum: ['partial', 'full', 'degraded'],
      default: 'partial'
    }
  }],
  // Затронутые пользователи
  affectedUsers: {
    estimated: {
      type: Number,
      min: 0
    },
    actual: {
      type: Number,
      min: 0
    }
  },
  // Временные рамки инцидента
  detectedAt: {
    type: Date,
    required: true,
    default: Date.now
  },
  startedAt: Date,
  resolvedAt: Date,
  // Кто создал инцидент
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  // Назначенный сотрудник
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  // Команда ответа
  responseTeam: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  // Причина инцидента
  rootCause: {
    type: String,
    maxlength: [1000, 'Описание причины не может превышать 1000 символов']
  },
  // Решение инцидента
  resolution: {
    type: String,
    maxlength: [1000, 'Решение не может превышать 1000 символов']
  },
  // План действий по предотвращению
  preventionPlan: {
    type: String,
    maxlength: [2000, 'План не может превышать 2000 символов']
  },
  // История изменений статуса
  statusHistory: [{
    status: String,
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    changedAt: {
      type: Date,
      default: Date.now
    },
    comment: String
  }],
  // Обновления для пользователей
  updates: [{
    message: {
      type: String,
      required: true,
      maxlength: [500, 'Обновление не может превышать 500 символов']
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    createdAt: {
      type: Date,
      default: Date.now
    },
    isPublic: {
      type: Boolean,
      default: true // Публичные обновления видят пользователи
    }
  }],
  // Связанные запросы
  relatedRequests: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Request'
  }],
  // Стоимость инцидента
  impactCost: {
    estimated: Number,
    actual: Number,
    currency: {
      type: String,
      default: 'USD'
    }
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Виртуальные поля
incidentSchema.virtual('duration').get(function() {
  const end = this.resolvedAt || new Date();
  const start = this.startedAt || this.detectedAt;
  return end - start;
});

incidentSchema.virtual('isResolved').get(function() {
  return ['resolved', 'closed'].includes(this.status);
});

// Индексы для быстрого поиска
incidentSchema.index({ incidentNumber: 1 });
incidentSchema.index({ status: 1, severity: 1 });
incidentSchema.index({ createdBy: 1, createdAt: -1 });
incidentSchema.index({ assignedTo: 1, status: 1 });
incidentSchema.index({ detectedAt: -1 });

// Генерация номера инцидента перед сохранением
incidentSchema.pre('save', async function(next) {
  if (this.isNew && !this.incidentNumber) {
    const lastIncident = await this.constructor.findOne({}, {}, { sort: { incidentNumber: -1 } });
    let nextNumber = 1;
    
    if (lastIncident && lastIncident.incidentNumber) {
      const lastNumber = parseInt(lastIncident.incidentNumber.split('-')[1]);
      nextNumber = lastNumber + 1;
    }
    
    this.incidentNumber = `INC-${nextNumber.toString().padStart(6, '0')}`;
  }
  next();
});

// Метод для добавления обновления
incidentSchema.methods.addUpdate = function(message, authorId, isPublic = true) {
  this.updates.push({
    message,
    author: authorId,
    isPublic
  });
  return this.save();
};

// Метод для изменения статуса
incidentSchema.methods.changeStatus = function(newStatus, changedById, comment = '') {
  const oldStatus = this.status;
  this.status = newStatus;
  
  // Добавляем в историю изменений
  this.statusHistory.push({
    status: newStatus,
    changedBy: changedById,
    comment
  });
  
  // Устанавливаем время начала и решения
  if (newStatus === 'investigating' && !this.startedAt) {
    this.startedAt = new Date();
  }
  
  if (['resolved', 'closed'].includes(newStatus) && !this.resolvedAt) {
    this.resolvedAt = new Date();
  }
  
  return this.save();
};

// Статический метод для получения статистики
incidentSchema.statics.getStats = async function(filters = {}) {
  const stats = await this.aggregate([
    { $match: filters },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        avgDuration: {
          $avg: {
            $cond: {
              if: { $ne: ['$resolvedAt', null] },
              then: { $subtract: ['$resolvedAt', '$startedAt'] },
              else: null
            }
          }
        }
      }
    }
  ]);
  
  return stats;
};

module.exports = mongoose.model('Incident', incidentSchema);
