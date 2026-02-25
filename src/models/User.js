/**
 * Модель пользователя для Service Desk
 * 
 * Особенности безопасности:
 * - Пароли хранятся в виде хеша (bcrypt)
 * - Нет хранения токенов в localStorage
 * - Использует сессии для аутентификации
 */

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: [true, 'Имя пользователя обязательно'],
    unique: true,
    trim: true,
    minlength: [3, 'Минимум 3 символа'],
    maxlength: [50, 'Максимум 50 символов']
  },
  email: {
    type: String,
    required: [true, 'Email обязателен'],
    unique: true,
    lowercase: true,
    match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Неверный формат email']
  },
  password: {
    type: String,
    required: [true, 'Пароль обязателен'],
    minlength: [6, 'Минимум 6 символов'],
    select: false // Не возвращать пароль в запросах по умолчанию
  },
  role: {
    type: String,
    enum: ['user', 'admin', 'support'],
    default: 'user'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastLogin: {
    type: Date
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Мидлвэр для хеширования пароля перед сохранением
userSchema.pre('save', async function(next) {
  // Хешировать пароль только если он изменен
  if (!this.isModified('password')) return next();
  
  try {
    // Генерация соли и хеширование пароля
    const salt = await bcrypt.genSalt(12); // 12 раундов для безопасности
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Метод для проверки пароля
userSchema.methods.comparePassword = async function(candidatePassword) {
  try {
    return await bcrypt.compare(candidatePassword, this.password);
  } catch (error) {
    throw new Error('Ошибка при проверке пароля');
  }
};

// Метод для безопасного возврата данных пользователя (без пароля)
userSchema.methods.toSafeObject = function() {
  const userObject = this.toObject();
  delete userObject.password;
  return userObject;
};

// Статический метод для поиска по email с паролем
userSchema.statics.findByEmailWithPassword = function(email) {
  return this.findOne({ email }).select('+password');
};

module.exports = mongoose.model('User', userSchema);
