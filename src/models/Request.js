/**
 * Модель запроса в Service Desk
 * 
 * Запросы - это обращения пользователей за помощью или информацией
 */

const mongoose = require('mongoose');

const requestSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Заголовок запроса обязателен'],
    trim: true,
    maxlength: [200, 'Заголовок не может превышать 200 символов']
  },
  description: {
    type: String,
    required: [true, 'Описание запроса обязательно'],
    trim: true,
    maxlength: [2000, 'Описание не может превышать 2000 символов']
  },
  category: {
    type: String,
    required: [true, 'Категория обязательна'],
    enum: ['hardware', 'software', 'network', 'access', 'other'],
    default: 'other'
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },
  status: {
    type: String,
    enum: ['new', 'in_progress', 'pending', 'resolved', 'closed'],
    default: 'new'
  },
  // Связь с пользователем
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  // Назначенный сотрудник поддержки
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  // Решение запроса
  resolution: {
    type: String,
    maxlength: [1000, 'Решение не может превышать 1000 символов']
  },
  // Метаданные
  tags: [{
    type: String,
    trim: true,
    maxlength: [50, 'Тег не может превышать 50 символов']
  }],
  attachments: [{
    filename: String,
    originalName: String,
    path: String,
    size: Number,
    mimeType: String,
    uploadedAt: {
      type: Date,
      default: Date.now
    }
  }],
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
  // Комментарии к запросу
  comments: [{
    text: {
      type: String,
      required: true,
      maxlength: [500, 'Комментарий не может превышать 500 символов']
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
    isInternal: {
      type: Boolean,
      default: false // Внутренние комментарии видят только сотрудники поддержки
    }
  }],
  // Время решения
  resolvedAt: Date,
  // Оценка пользователем
  satisfactionRating: {
    type: Number,
    min: 1,
    max: 5
  },
  satisfactionComment: {
    type: String,
    maxlength: [500, 'Комментарий не может превышать 500 символов']
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Виртуальное поле для времени решения
requestSchema.virtual('resolutionTime').get(function() {
  if (this.resolvedAt && this.createdAt) {
    return this.resolvedAt - this.createdAt;
  }
  return null;
});

// Индексы для быстрого поиска
requestSchema.index({ createdBy: 1, createdAt: -1 });
requestSchema.index({ status: 1, priority: 1 });
requestSchema.index({ assignedTo: 1, status: 1 });
requestSchema.index({ category: 1 });

// Метод для добавления комментария
requestSchema.methods.addComment = function(text, authorId, isInternal = false) {
  this.comments.push({
    text,
    author: authorId,
    isInternal
  });
  return this.save();
};

// Метод для изменения статуса
requestSchema.methods.changeStatus = function(newStatus, changedById, comment = '') {
  const oldStatus = this.status;
  this.status = newStatus;
  
  // Добавляем в историю изменений
  this.statusHistory.push({
    status: newStatus,
    changedBy: changedById,
    comment
  });
  
  // Если статус resolved, устанавливаем время решения
  if (newStatus === 'resolved' && !this.resolvedAt) {
    this.resolvedAt = new Date();
  }
  
  return this.save();
};

// Статический метод для получения статистики
requestSchema.statics.getStats = async function(filters = {}) {
  const stats = await this.aggregate([
    { $match: filters },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 },
        avgResolutionTime: {
          $avg: {
            $cond: {
              if: { $ne: ['$resolvedAt', null] },
              then: { $subtract: ['$resolvedAt', '$createdAt'] },
              else: null
            }
          }
        }
      }
    }
  ]);
  
  return stats;
};

module.exports = mongoose.model('Request', requestSchema);
