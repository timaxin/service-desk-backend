/**
 * Утилиты для построения запросов, фильтрации и пагинации
 */

/**
 * Создает объект фильтра на основе query параметров
 * @param {Object} query - Query параметры запроса
 * @param {Array} allowedFields - Массив допустимых полей для фильтрации
 * @returns {Object} - Объект фильтра для MongoDB
 */
const buildFilter = (query, allowedFields = []) => {
  const filter = {};
  
  allowedFields.forEach(field => {
    if (query[field]) {
      filter[field] = query[field];
    }
  });
  
  return filter;
};

/**
 * Добавляет текстовый поиск в фильтр
 * @param {Object} filter - Существующий фильтр
 * @param {string} searchTerm - Текст для поиска
 * @param {Array} searchFields - Поля для поиска
 * @returns {Object} - Обновленный фильтр
 */
const addTextSearch = (filter, searchTerm, searchFields = ['title', 'description']) => {
  if (!searchTerm) return filter;
  
  const searchConditions = searchFields.map(field => ({
    [field]: { $regex: searchTerm, $options: 'i' }
  }));
  
  return {
    ...filter,
    $or: searchConditions
  };
};

/**
 * Создает объект сортировки
 * @param {string} sortBy - Поле для сортировки
 * @param {string} sortOrder - Порядок сортировки ('asc' или 'desc')
 * @returns {Object} - Объект сортировки для MongoDB
 */
const buildSort = (sortBy = 'createdAt', sortOrder = 'desc') => {
  const sort = {};
  sort[sortBy] = sortOrder === 'desc' ? -1 : 1;
  return sort;
};

/**
 * Создает опции пагинации
 * @param {Object} query - Query параметры
 * @returns {Object} - Объект с опциями пагинации
 */
const buildPaginationOptions = (query) => {
  const page = parseInt(query.page) || 1;
  const limit = parseInt(query.limit) || 10;
  
  return {
    page,
    limit,
    skip: (page - 1) * limit
  };
};

/**
 * Создает объект пагинации для ответа
 * @param {number} total - Общее количество документов
 * @param {number} page - Текущая страница
 * @param {number} limit - Лимит на странице
 * @returns {Object} - Объект пагинации
 */
const buildPaginationResponse = (total, page, limit) => {
  return {
    current: page,
    pages: Math.ceil(total / limit),
    total,
    limit
  };
};

/**
 * Добавляет фильтр по периоду времени
 * @param {Object} filter - Существующий фильтр
 * @param {string} period - Период ('day', 'week', 'month')
 * @param {string} dateField - Поле с датой для фильтрации
 * @returns {Object} - Обновленный фильтр
 */
const addPeriodFilter = (filter, period, dateField = 'createdAt') => {
  if (!period) return filter;
  
  const now = new Date();
  let dateFilter;
  
  switch (period) {
    case 'day':
      dateFilter = { $gte: new Date(now.setHours(0, 0, 0, 0)) };
      break;
    case 'week':
      dateFilter = { $gte: new Date(now.setDate(now.getDate() - 7)) };
      break;
    case 'month':
      dateFilter = { $gte: new Date(now.setMonth(now.getMonth() - 1)) };
      break;
    default:
      return filter;
  }
  
  return {
    ...filter,
    [dateField]: dateFilter
  };
};

/**
 * Выполняет запрос с пагинацией и возвращает результат
 * @param {Object} Model - Модель Mongoose
 * @param {Object} filter - Фильтр
 * @param {Object} sort - Сортировка
 * @param {Object} paginationOptions - Опции пагинации
 * @param {Array|string} populate - Поля для populate
 * @returns {Promise<Object>} - Результат с данными и пагинацией
 */
const executePaginatedQuery = async (Model, filter, sort, paginationOptions, populate = '') => {
  const { limit, skip } = paginationOptions;
  
  const [data, total] = await Promise.all([
    Model.find(filter)
      .populate(populate)
      .sort(sort)
      .limit(limit)
      .skip(skip),
    Model.countDocuments(filter)
  ]);
  
  return {
    data,
    total
  };
};

module.exports = {
  buildFilter,
  addTextSearch,
  buildSort,
  buildPaginationOptions,
  buildPaginationResponse,
  addPeriodFilter,
  executePaginatedQuery
};
