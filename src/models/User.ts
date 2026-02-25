/**
 * Модель пользователя Service Desk
 */

import mongoose, { Schema, Document } from 'mongoose';
import * as bcrypt from 'bcryptjs';
import { SafeUser, UserRole } from '../types';

// Интерфейс для пользователя
interface IUser extends Document {
  username: string;
  email: string;
  password: string;
  role: UserRole;
  isActive: boolean;
  lastLogin?: Date;
  
  // Методы
  comparePassword(candidatePassword: string): Promise<boolean>;
  toSafeObject(): SafeUser;
}

// Статические методы модели
interface UserModel extends mongoose.Model<IUser> {
  findByEmailWithPassword(email: string): Promise<IUser | null>;
}

// Схема пользователя
const userSchema = new Schema<IUser, UserModel>({
  username: {
    type: String,
    required: [true, 'Имя пользователя обязательно'],
    unique: true,
    trim: true,
    minlength: [3, 'Имя пользователя должно содержать минимум 3 символа'],
    maxlength: [30, 'Имя пользователя не должно превышать 30 символов']
  },
  email: {
    type: String,
    required: [true, 'Email обязателен'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Введите корректный email']
  },
  password: {
    type: String,
    required: [true, 'Пароль обязателен'],
    minlength: [6, 'Пароль должен содержать минимум 6 символов'],
    select: false // Не включать пароль в результаты запросов по умолчанию
  },
  role: {
    type: String,
    enum: ['user', 'support', 'admin'],
    default: 'user'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastLogin: {
    type: Date
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Индексы
userSchema.index({ email: 1 });
userSchema.index({ username: 1 });
userSchema.index({ role: 1 });

// Middleware для хеширования пароля перед сохранением
userSchema.pre('save', async function(next) {
  // Хешировать пароль только если он был изменен
  if (!this.isModified('password')) return next();
  
  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error as Error);
  }
});

// Метод для сравнения паролей
userSchema.methods.comparePassword = async function(candidatePassword: string): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.password);
};

// Метод для безопасного возврата данных пользователя (без пароля)
userSchema.methods.toSafeObject = function(): SafeUser {
  const userObject = this.toObject();
  delete userObject.password;
  return userObject as SafeUser;
};

// Статический метод для поиска пользователя с паролем
userSchema.statics.findByEmailWithPassword = function(email: string) {
  return this.findOne({ email }).select('+password');
};

// Виртуальное поле для полного имени
userSchema.virtual('displayName').get(function() {
  return this.username;
});

// Middleware для обновления lastLogin при входе
userSchema.pre('save', function(next) {
  if (this.isModified('lastLogin') && this.lastLogin) {
    console.log(`Последний вход пользователя ${this.username}: ${this.lastLogin}`);
  }
  next();
});

const User = mongoose.model<IUser, UserModel>('User', userSchema);

export default User;
export type { IUser };
