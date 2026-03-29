function noop() {}

export function createIdempotencyMiddleware({ cache, logger = console } = {}) {
  return async function idempotency(req, res, next) {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      return next();
    }

    const key = req.headers['idempotency-key'];
    if (!key || !cache) {
      return next();
    }

    const cacheKey = `idempotency:${key}`;
    const cachedResponse = await cache.get(cacheKey);

    if (cachedResponse) {
      if (cachedResponse === 'IN_PROGRESS') {
        return res.status(409).json({ error: 'Request with this Idempotency-Key is already in progress.' });
      }

      try {
        const parsed = JSON.parse(cachedResponse);
        return res.status(parsed.statusCode ?? 200).json(parsed.body);
      } catch (error) {
        logger.warn?.(`Unable to parse cached idempotency response for "${cacheKey}": ${error.message}`);
        await cache.del(cacheKey);
      }
    }

    const reserved = await cache.setIfNotExists(cacheKey, 'IN_PROGRESS', 30);
    if (!reserved) {
      return res.status(409).json({ error: 'Request with this Idempotency-Key is already in progress.' });
    }

    const originalJson = res.json.bind(res);
    res.json = (body) => {
      const payload = JSON.stringify({
        statusCode: res.statusCode,
        body
      });

      Promise.resolve(cache.set(cacheKey, payload, 60 * 60 * 24)).catch(noop);
      return originalJson(body);
    };

    next();
  };
}

