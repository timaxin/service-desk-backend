/**
 * Модель инцидента Service Desk
 */

import mongoose, { Schema, HydratedDocument } from 'mongoose';
import { IIncident, IncidentStatus, IncidentUpdate, StatusChange } from '../types';

// Интерфейс для методов инцидента
interface IIncidentMethods {
  changeStatus(newStatus: IncidentStatus, userId: string, comment?: string): Promise<void>;
  addUpdate(message: string, userId: string, isPublic: boolean): Promise<void>;
}

type IncidentDocument = HydratedDocument<IIncident, IIncidentMethods>;

// Статические методы модели
interface IncidentModel extends mongoose.Model<IIncident, {}, IIncidentMethods> {
  getStats(filters?: any): Promise<any>;
}

// Схема обновления инцидента
const updateSchema = new Schema<IncidentUpdate>({
  message: {
    type: String,
    required: true,
    trim: true,
    maxlength: [1000, 'Сообщение не должно превышать 1000 символов']
  },
  author: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  isPublic: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Схема изменения статуса
const statusChangeSchema = new Schema<StatusChange<IncidentStatus>>({
  fromStatus: {
    type: String,
    enum: ['new', 'investigating', 'identified', 'monitoring', 'resolved', 'closed'],
    required: true
  },
  toStatus: {
    type: String,
    enum: ['new', 'investigating', 'identified', 'monitoring', 'resolved', 'closed'],
    required: true
  },
  changedBy: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  comment: {
    type: String,
    trim: true,
    maxlength: [500, 'Комментарий не должен превышать 500 символов']
  },
  changedAt: {
    type: Date,
    default: Date.now
  }
});

// Основная схема инцидента
const incidentSchema = new Schema<IIncident, IncidentModel, IIncidentMethods>({
  incidentNumber: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  title: {
    type: String,
    required: [true, 'Название инцидента обязательно'],
    trim: true,
    maxlength: [200, 'Название не должно превышать 200 символов']
  },
  description: {
    type: String,
    required: [true, 'Описание инцидента обязательно'],
    trim: true,
    maxlength: [2000, 'Описание не должно превышать 2000 символов']
  },
  status: {
    type: String,
    enum: ['new', 'investigating', 'identified', 'monitoring', 'resolved', 'closed'],
    default: 'new'
  },
  severity: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    required: [true, 'Уровень серьезности обязателен']
  },
  type: {
    type: String,
    enum: ['hardware', 'software', 'network', 'security', 'other'],
    required: [true, 'Тип инцидента обязателен']
  },
  affectedServices: [{
    type: String,
    trim: true
  }],
  affectedUsers: {
    estimated: {
      type: Number,
      default: 0,
      min: 0
    },
    actual: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  startedAt: {
    type: Date,
    default: Date.now
  },
  detectedAt: {
    type: Date,
    default: Date.now
  },
  resolvedAt: {
    type: Date
  },
  createdBy: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  assignedTo: {
    type: Schema.Types.ObjectId,
    ref: 'User'
  },
  responseTeam: [{
    type: Schema.Types.ObjectId,
    ref: 'User'
  }],
  rootCause: {
    type: String,
    trim: true,
    maxlength: [1000, 'Описание причины не должно превышать 1000 символов']
  },
  resolution: {
    type: String,
    trim: true,
    maxlength: [2000, 'Описание решения не должно превышать 2000 символов']
  },
  preventionPlan: {
    type: String,
    trim: true,
    maxlength: [2000, 'План профилактики не должен превышать 2000 символов']
  },
  impactCost: {
    type: Number,
    min: 0
  },
  updates: [updateSchema],
  statusHistory: [statusChangeSchema],
  relatedRequests: [{
    type: Schema.Types.ObjectId,
    ref: 'Request'
  }]
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Индексы
incidentSchema.index({ incidentNumber: 1 });
incidentSchema.index({ status: 1 });
incidentSchema.index({ severity: 1 });
incidentSchema.index({ type: 1 });
incidentSchema.index({ createdBy: 1 });
incidentSchema.index({ assignedTo: 1 });
incidentSchema.index({ detectedAt: -1 });

// Генерация номера инцидента перед сохранением
incidentSchema.pre('save', async function(next) {
  if (this.isNew && !this.incidentNumber) {
    const count = await (this.constructor as mongoose.Model<IIncident>).countDocuments();
    this.incidentNumber = `INC-${String(count + 1).padStart(6, '0')}`;
  }
  next();
});

// Метод для изменения статуса
incidentSchema.methods.changeStatus = async function(this: IncidentDocument, newStatus: IncidentStatus, userId: string, comment?: string): Promise<void> {
  const oldStatus = this.status;
  
  // Добавляем запись в историю изменений
  this.statusHistory.push({
    fromStatus: oldStatus,
    toStatus: newStatus,
    changedBy: userId,
    ...(comment !== undefined ? { comment } : {}),
    changedAt: new Date()
  });
  
  // Обновляем статус
  this.status = newStatus;
  
  // Если статус изменен на resolved или closed, устанавливаем resolvedAt
  if ((newStatus === 'resolved' || newStatus === 'closed') && !this.resolvedAt) {
    this.resolvedAt = new Date();
  }
  
  await this.save();
};

// Метод для добавления обновления
incidentSchema.methods.addUpdate = async function(this: IncidentDocument, message: string, userId: string, isPublic: boolean): Promise<void> {
  this.updates.push({
    message,
    author: userId,
    isPublic,
    createdAt: new Date()
  });
  
  await this.save();
};

// Виртуальное поле для времени решения
incidentSchema.virtual('resolutionTime').get(function(this: IncidentDocument) {
  if (this.detectedAt && this.resolvedAt) {
    return this.resolvedAt.getTime() - this.detectedAt.getTime();
  }
  return null;
});

// Виртуальное поле для возраста инцидента
incidentSchema.virtual('age').get(function(this: IncidentDocument) {
  return Date.now() - this.detectedAt.getTime();
});

// Статический метод для получения статистики
incidentSchema.statics['getStats'] = async function(this: IncidentModel, filters?: any) {
  const matchFilters = filters || {};
  
  const stats = await this.aggregate([
    { $match: matchFilters },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        byStatus: {
          $push: {
            status: '$status',
            count: 1
          }
        },
        bySeverity: {
          $push: {
            severity: '$severity',
            count: 1
          }
        },
        byType: {
          $push: {
            type: '$type',
            count: 1
          }
        },
        avgResolutionTime: {
          $avg: {
            $cond: {
              if: { $and: [{ $ne: ['$detectedAt', null] }, { $ne: ['$resolvedAt', null] }] },
              then: { $subtract: ['$resolvedAt', '$detectedAt'] },
              else: null
            }
          }
        },
        resolvedThisPeriod: {
          $sum: {
            $cond: [
              { $in: ['$status', ['resolved', 'closed']] },
              1,
              0
            ]
          }
        }
      }
    }
  ]);
  
  const result = stats[0] || {
    total: 0,
    byStatus: {},
    bySeverity: {},
    byType: {},
    avgResolutionTime: 0,
    resolvedThisPeriod: 0
  };
  
  // Преобразуем массивы в объекты
  result.byStatus = result.byStatus.reduce((acc: any, item: any) => {
    acc[item.status] = (acc[item.status] || 0) + 1;
    return acc;
  }, {});
  
  result.bySeverity = result.bySeverity.reduce((acc: any, item: any) => {
    acc[item.severity] = (acc[item.severity] || 0) + 1;
    return acc;
  }, {});
  
  result.byType = result.byType.reduce((acc: any, item: any) => {
    acc[item.type] = (acc[item.type] || 0) + 1;
    return acc;
  }, {});
  
  return result;
};

const Incident = mongoose.model<IIncident, IncidentModel>('Incident', incidentSchema);

export default Incident;
