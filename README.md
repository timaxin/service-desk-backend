# Service Desk Backend

Безопасный backend для Service Desk с session-based аутентификацией.

## 🛡️ Особенности безопасности

- **Session-based аутентификация** - НЕ использует localStorage
- **httpOnly cookies** - защита от XSS атак
- **CSRF защита** - через sameSite cookies
- **Rate limiting** - защита от брутфорс атак
- **Хеширование паролей** - bcrypt с 12 раундами
- **Валидация данных** - строгая проверка всех входных данных

## 📁 Структура проекта

```
src/
├── app.js                 # Главный файл приложения
├── config/
│   └── database.js        # Конфигурация MongoDB
├── controllers/
│   ├── authController.js  # Контроллер аутентификации
│   ├── requestController.js # Контроллер запросов
│   └── incidentController.js # Контроллер инцидентов
├── middleware/
│   └── auth.js           # Middleware аутентификации
├── models/
│   ├── User.js           # Модель пользователя
│   ├── Request.js        # Модель запроса
│   └── Incident.js       # Модель инцидента
├── routes/
│   ├── auth.js           # Маршруты аутентификации
│   ├── requests.js       # Маршруты запросов
│   └── incidents.js      # Маршруты инцидентов
├── utils/
└── validators/
    └── authValidator.js  # Валидаторы аутентификации
```

## 🚀 Быстрый старт

### 1. Установка зависимостей
```bash
npm install
```

### 2. Настройка переменных окружения
```bash
cp .env.example .env
# Отредактируйте .env файл
```

### 3. Запуск MongoDB
```bash
# Убедитесь что MongoDB запущена на localhost:27017
# или измените MONGODB_URI в .env
```

### 4. Запуск приложения
```bash
# Разработка
npm run dev

# Продакшен
npm start
```

## 🔐 Аутентификация

### Почему НЕ localStorage?

- **XSS уязвимость**: JavaScript может получить доступ к localStorage
- **История в Израиле**: были случаи кражи токенов и фиктивных очередей
- **Session storage**: также небезопасен для токенов

### Как работает наша система

1. **Вход/Регистрация**: данные сохраняются в серверную сессию
2. **httpOnly cookie**: браузер автоматически отправляет с каждым запросом
3. **Защита**: JavaScript НЕ может получить доступ к сессии
4. **Выход**: сессия уничтожается на сервере

### API эндпоинты аутентификации

```javascript
// Регистрация
POST /api/auth/register
{
  "username": "user123",
  "email": "user@example.com",
  "password": "Password123",
  "role": "user" // optional
}

// Вход
POST /api/auth/login
{
  "email": "user@example.com",
  "password": "Password123"
}

// Проверка статуса
GET /api/auth/status

// Получение данных пользователя
GET /api/auth/me

// Выход
POST /api/auth/logout
```

## 📝 Работа с запросами

### Создание запроса
```javascript
POST /api/requests
{
  "title": "Принтер не работает",
  "description": "Принтер HP не печатает документы, показывает ошибку",
  "category": "hardware",
  "priority": "medium",
  "tags": ["принтер", "hp"]
}
```

### Изменение статуса
```javascript
PATCH /api/requests/:id/status
{
  "status": "in_progress",
  "comment": "Начали диагностику проблемы"
}
```

### Добавление комментария
```javascript
POST /api/requests/:id/comments
{
  "text": "Проверили кабель, все в порядке",
  "isInternal": false // true для внутренних комментариев
}
```

## 🚨 Работа с инцидентами

### Создание инцидента (только поддержка/админ)
```javascript
POST /api/incidents
{
  "title": "Сбой почтового сервера",
  "description": "Пользователи не могут получить почту",
  "severity": "high",
  "type": "system_failure",
  "affectedServices": [
    {
      "name": "Mail Server",
      "impact": "full"
    }
  ],
  "affectedUsers": {
    "estimated": 150
  }
}
```

## 🔧 Роли пользователей

- **user**: может создавать и редактировать свои запросы
- **support**: может управлять запросами и инцидентами
- **admin**: полные права, включая удаление

## 📊 Статистика

### Получение статистики запросов
```javascript
GET /api/requests/stats?period=week
```

### Получение статистики инцидентов
```javascript
GET /api/incidents/stats?period=month
```

## 🛠️ Разработка

### Тестирование
```bash
npm test
```

### Структура middleware

```javascript
// auth.js - проверка аутентификации
const authenticate = (req, res, next) => {
  // Проверяет сессию пользователя
};

const requireAdmin = (req, res, next) => {
  // Требует права администратора
};

const requireSupport = (req, res, next) => {
  // Требует права поддержки
};
```

## 🔍 Поиск и фильтрация

### Поиск запросов
```javascript
GET /api/requests?search=принтер&status=new&priority=high&page=1&limit=10
```

### Поиск инцидентов
```javascript
GET /api/incidents?search=почта&severity=high&status=investigating
```

## 📋 Валидация

Все входные данные строго валидируются:

- **Email**: проверка формата
- **Пароль**: минимум 6 символов, заглавные, строчные, цифры
- **Текст**: ограничение длины для защиты от атак
- **ID**: проверка формата MongoDB ObjectId

## 🚨 Обработка ошибок

```javascript
// Стандартный формат ответа об ошибке
{
  "success": false,
  "message": "Описание ошибки",
  "errors": [], // массив ошибок валидации
  "code": "ERROR_CODE" // для программной обработки
}
```

## 🔒 Безопасность в продакшен

1. **Измените SESSION_SECRET** в .env
2. **Используйте HTTPS** - cookie secure: true
3. **Настройте CORS** для вашего домена
4. **Ограничьте rate limiting**
5. **Используйте reverse proxy** (nginx)
6. **Настройте логирование**

## 📝 Ключевые файлы и их назначение

### `src/models/User.js`
- Хеширование паролей (bcrypt)
- Методы аутентификации
- Безопасное возвращение данных без пароля

### `src/controllers/authController.js`
- **Строка 45**: Сохранение в сессию (НЕ localStorage!)
- **Строка 89**: Уничтожение сессии при выходе
- **Строка 110**: Проверка статуса аутентификации

### `src/middleware/auth.js`
- **Строка 12**: Проверка сессии вместо токена
- **Строка 35**: Проверка прав администратора
- **Строка 48**: Проверка прав поддержки

### `src/app.js`
- **Строка 25**: Настройка сессий с httpOnly cookies
- **Строка 27**: secure: true для HTTPS
- **Строка 29**: sameSite: 'strict' для CSRF защиты

## 🤝 Вклад в проект

1. Follow existing code style
2. Add comments for complex logic
3. Write tests for new features
4. Update documentation

## 📞 Поддержка

По вопросам безопасности и архитектуры обращаться к разработчикам.
