import express from 'express';
import { createIdempotencyMiddleware } from './middleware/idempotency.js';
import {
  deriveStatus,
  validateCreateItem,
  validateStatusFilter,
  validateUpdateItem
} from './itemModel.js';
import { DuplicateSkuError } from './repositories/itemRepository.js';

function asyncHandler(handler) {
  return function wrappedHandler(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

function itemCacheKey(sku) {
  return `cache:item:${sku}`;
}

function stripPreviousStatus(row) {
  if (!row) {
    return row;
  }

  const { previous_status, ...item } = row;
  return item;
}

export function createApp({ repository, cache, alerts, logger = console }) {
  const app = express();

  app.use(express.json());
  app.use(createIdempotencyMiddleware({ cache, logger }));

  app.get('/health', (req, res) => {
    res.json({ ok: true });
  });

  app.post('/items', asyncHandler(async (req, res) => {
    const parsed = validateCreateItem(req.body);
    if (!parsed.ok) {
      return res.status(422).json({ error: 'Invalid item payload.', details: parsed.errors });
    }

    const itemToCreate = {
      ...parsed.value,
      status: deriveStatus(parsed.value.quantity)
    };

    try {
      const created = await repository.create(itemToCreate);
      await cache?.set(itemCacheKey(created.sku), JSON.stringify(created), 60 * 60);
      return res.status(201).json(created);
    } catch (error) {
      if (error instanceof DuplicateSkuError) {
        return res.status(409).json({ error: error.message });
      }

      throw error;
    }
  }));

  app.get('/items', asyncHandler(async (req, res) => {
    const parsedStatus = validateStatusFilter(req.query.status);
    if (!parsedStatus.ok) {
      return res.status(422).json({ error: 'Invalid query parameters.', details: parsedStatus.errors });
    }

    const items = await repository.list({ status: parsedStatus.value });
    return res.json(items);
  }));

  app.get('/items/:sku', asyncHandler(async (req, res) => {
    const { sku } = req.params;
    const cacheKey = itemCacheKey(sku);
    const cached = await cache?.get(cacheKey);

    if (cached) {
      try {
        return res.json(JSON.parse(cached));
      } catch (error) {
        logger.warn?.(`Unable to parse cached item "${sku}": ${error.message}`);
        await cache?.del(cacheKey);
      }
    }

    const item = await repository.getBySku(sku);
    if (!item) {
      return res.status(404).json({ error: 'Item not found.' });
    }

    await cache?.set(cacheKey, JSON.stringify(item), 60 * 60);
    return res.json(item);
  }));

  app.put('/items/:sku', asyncHandler(async (req, res) => {
    const parsed = validateUpdateItem(req.body);
    if (!parsed.ok) {
      return res.status(422).json({ error: 'Invalid item payload.', details: parsed.errors });
    }

    const updatedRow = await repository.updateBySku(req.params.sku, parsed.value);
    if (!updatedRow) {
      return res.status(404).json({ error: 'Item not found.' });
    }

    const item = stripPreviousStatus(updatedRow);
    await cache?.set(itemCacheKey(item.sku), JSON.stringify(item), 60 * 60);

    if (updatedRow.status === 'out_of_stock' && updatedRow.previous_status !== 'out_of_stock') {
      await alerts?.publishStockDepleted(item);
    }

    return res.json(item);
  }));

  app.delete('/items/:sku', asyncHandler(async (req, res) => {
    const deleted = await repository.deleteBySku(req.params.sku);
    if (!deleted) {
      return res.status(404).json({ error: 'Item not found.' });
    }

    await cache?.del(itemCacheKey(req.params.sku));
    return res.json(deleted);
  }));

  app.use((err, req, res, next) => {
    if (err instanceof SyntaxError && Object.prototype.hasOwnProperty.call(err, 'body')) {
      return res.status(400).json({ error: 'Malformed JSON body.' });
    }

    return next(err);
  });

  app.use((err, req, res, next) => {
    logger.error?.(err);
    res.status(500).json({ error: 'Internal Server Error.' });
  });

  return app;
}

