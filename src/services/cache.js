export function createRedisCache(redis, logger = console) {
  return {
    async get(key) {
      try {
        return await redis.get(key);
      } catch (error) {
        logger.warn?.(`Redis GET failed for key "${key}": ${error.message}`);
        return null;
      }
    },

    async set(key, value, ttlSeconds) {
      try {
        await redis.set(key, value, 'EX', ttlSeconds);
      } catch (error) {
        logger.warn?.(`Redis SET failed for key "${key}": ${error.message}`);
      }
    },

    async setIfNotExists(key, value, ttlSeconds) {
      try {
        const result = await redis.set(key, value, 'EX', ttlSeconds, 'NX');
        return result === 'OK';
      } catch (error) {
        logger.warn?.(`Redis NX SET failed for key "${key}": ${error.message}`);
        return true;
      }
    },

    async del(key) {
      try {
        await redis.del(key);
      } catch (error) {
        logger.warn?.(`Redis DEL failed for key "${key}": ${error.message}`);
      }
    }
  };
}

export function createMemoryCache() {
  const store = new Map();

  return {
    async get(key) {
      return store.has(key) ? store.get(key) : null;
    },

    async set(key, value) {
      store.set(key, value);
    },

    async setIfNotExists(key, value) {
      if (store.has(key)) {
        return false;
      }

      store.set(key, value);
      return true;
    },

    async del(key) {
      store.delete(key);
    }
  };
}
