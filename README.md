# Service Desk Backend

Backend API для Service Desk (Express + MongoDB) с аутентификацией через JWT (access + refresh) в httpOnly cookies и refresh token rotation с blacklist в Redis.

## Безопасность

- **JWT access + refresh** - передаются только через httpOnly cookies (не localStorage)
- **Refresh token rotation** - при `POST /api/auth/refresh` старый refresh токен становится недействительным
- **Redis blacklist** - предотвращает повторное использование старого refresh токена
- **httpOnly cookies** - защита от XSS атак
- **CSRF защита** - через `sameSite` cookies
- **Rate limiting** - защита от подбора пароля
- **Хеширование паролей** - bcrypt с 12 раундами
- **Валидация данных** - строгая проверка всех входных данных

## Структура проекта

```
src/
├── app.ts                 # Главный файл приложения
├── config/
│   └── database.ts        # Конфигурация MongoDB
├── controllers/
│   ├── authController.ts  # Контроллер аутентификации
│   ├── requestController.ts # Контроллер запросов
│   └── incidentController.ts # Контроллер инцидентов
├── middleware/
│   └── auth.ts           # Middleware аутентификации
├── models/
│   ├── User.ts           # Модель пользователя
│   ├── Request.ts        # Модель запроса
│   └── Incident.ts       # Модель инцидента
├── routes/
│   ├── auth.ts           # Маршруты аутентификации
│   ├── requests.ts       # Маршруты запросов
│   └── incidents.ts      # Маршруты инцидентов
├── utils/
│   ├── jwtUtils.ts
│   └── refreshTokenBlacklist.ts
└── validators/
    ├── authValidator.ts  # Валидаторы аутентификации
    ├── requestValidator.ts
    └── incidentValidator.ts
```

## Переменные окружения

Проект читает env через `dotenv`.

Смотри `.env.example`.

- **PORT**: порт сервера (default: `3000`)
- **NODE_ENV**: `development | production`
- **MONGODB_URI**: строка подключения MongoDB
- **FRONTEND_URL**: origin для CORS (важно: `credentials: true`)
- **JWT_ACCESS_SECRET**: secret для access токенов
- **JWT_REFRESH_SECRET**: secret для refresh токенов
- **JWT_ACCESS_EXPIRES_IN**: default `15m`
- **JWT_REFRESH_EXPIRES_IN**: default `7d`
- **REDIS_URL**: например `redis://localhost:6379`

## Быстрый старт

### 1. Установка зависимостей
```bash
npm install
```

### 2. Настройка переменных окружения
```bash
cp .env.example .env
# Отредактируйте .env файл
```

### 3. Запуск MongoDB + Redis

- **MongoDB** нужна для данных
- **Redis** используется для blacklist refresh токенов

### 4. Запуск приложения
```bash
# Разработка
npm run dev

# Продакшен
npm start
```

### Запуск в Docker

```bash
docker compose up --build
```

По умолчанию API:

- `http://localhost:3000/api`
- `GET http://localhost:3000/api/health`

## Аутентификация

### Почему не localStorage?

- **XSS уязвимость**: JavaScript может получить доступ к localStorage
- **История в Израиле**: были случаи кражи токенов и фиктивных очередей
- **Session storage**: также небезопасен для токенов

### Как работает наша система

1. **Вход/Регистрация**: сервер выставляет `accessToken` и `refreshToken` в httpOnly cookies
2. **Access token** используется для доступа к защищенным эндпоинтам
3. **Refresh token** используется только для `POST /api/auth/refresh`
4. **Rotation**: при refresh старый refresh токен становится недействительным (jti попадает в Redis blacklist)
5. **Выход**: cookies очищаются, текущий refresh (если валидный) также blacklisted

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

// Refresh
POST /api/auth/refresh

// Проверка статуса
GET /api/auth/status

// Получение данных пользователя
GET /api/auth/me

// Выход
POST /api/auth/logout
```

## Примеры curl (cookies)

Важно: для cookies нужно `-c` (сохранить) и `-b` (отправить).

```bash
BASE=http://localhost:3000

# register
curl -i -c cookies.txt -H 'Content-Type: application/json' \
  -d '{"username":"u1","email":"u1@example.com","password":"Passw0rd!","role":"user"}' \
  $BASE/api/auth/register

# me (protected)
curl -i -b cookies.txt $BASE/api/auth/me

# refresh (rotation)
curl -i -b cookies.txt -c cookies2.txt -X POST $BASE/api/auth/refresh

# old refresh token should be invalid now
curl -i -b cookies.txt -X POST $BASE/api/auth/refresh
```

## Работа с запросами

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

## Работа с инцидентами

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

## Роли пользователей

- **user**: может создавать и редактировать свои запросы
- **support**: может управлять запросами и инцидентами
- **admin**: полные права, включая удаление

## Статистика

### Получение статистики запросов
```javascript
GET /api/requests/stats?period=week
```

### Получение статистики инцидентов
```javascript
GET /api/incidents/stats?period=month
```

## Разработка

### Тестирование
```bash
npm test
```

### Структура middleware

```javascript
// auth.ts - проверка аутентификации
const authenticate = (req, res, next) => {
  // Проверяет accessToken cookie
};

const requireAdmin = (req, res, next) => {
  // Требует права администратора
};

const requireSupport = (req, res, next) => {
  // Требует права поддержки
};
```

## Поиск и фильтрация

### Поиск запросов
```javascript
GET /api/requests?search=принтер&status=new&priority=high&page=1&limit=10
```

### Поиск инцидентов
```javascript
GET /api/incidents?search=почта&severity=high&status=investigating
```

## Валидация

Все входные данные строго валидируются:

- **Email**: проверка формата
- **Пароль**: минимум 6 символов, заглавные, строчные, цифры
- **Текст**: ограничение длины для защиты от атак
- **ID**: проверка формата MongoDB ObjectId

## Обработка ошибок

```javascript
// Стандартный формат ответа об ошибке
{
  "success": false,
  "message": "Описание ошибки",
  "errors": [], // массив ошибок валидации
  "code": "ERROR_CODE" // для программной обработки
}
```

## Безопасность в продакшен

1. **Используйте HTTPS** - cookie `secure: true` включается при `NODE_ENV=production`
2. **Задайте JWT secrets** (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`)
3. **Настройте CORS** (`FRONTEND_URL`) и включите `credentials`
4. **Ограничьте rate limiting** под нагрузку
5. **Используйте reverse proxy** (например nginx)
6. **Настройте логирование**

## Ключевые файлы и их назначение

### `src/models/User.ts`
- Хеширование паролей (bcrypt)
- Методы аутентификации
- Безопасное возвращение данных без пароля

### `src/controllers/authController.ts`
- Выставление `accessToken`/`refreshToken` cookies
- `POST /refresh` rotation + blacklist в Redis

### `src/middleware/auth.ts`
- Проверка `accessToken` cookie
- RBAC: `requireAdmin`, `requireSupport`

### `src/app.ts`
- Cookie parser + CORS (`credentials: true`)
- Роутинг `/api/auth`, `/api/requests`, `/api/incidents`

## Вклад в проект

1. Следуйте существующему стилю кода
2. Добавляйте комментарии для сложной логики
3. Пишите тесты для новых функций
4. Обновляйте документацию

## Поддержка

По вопросам безопасности и архитектуры обращаться к разработчикам.
