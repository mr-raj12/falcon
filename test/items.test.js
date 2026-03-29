import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { deriveStatus } from '../src/itemModel.js';
import { DuplicateSkuError } from '../src/repositories/itemRepository.js';

function createMemoryCache() {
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

function createMemoryAlerts() {
  const jobs = [];

  return {
    jobs,
    async publishStockDepleted(item) {
      jobs.push({ sku: item.sku, name: item.name });
    }
  };
}

function createMemoryRepository() {
  const store = new Map();

  return {
    async create(item) {
      if (store.has(item.sku)) {
        throw new DuplicateSkuError();
      }

      const created = {
        ...item,
        created_at: new Date().toISOString()
      };

      store.set(item.sku, created);
      return created;
    },

    async list({ status } = {}) {
      const items = [...store.values()];
      return status ? items.filter((item) => item.status === status) : items;
    },

    async getBySku(sku) {
      return store.get(sku) ?? null;
    },

    async updateBySku(sku, patch) {
      const current = store.get(sku);
      if (!current) {
        return null;
      }

      const nextQuantity = Object.prototype.hasOwnProperty.call(patch, 'quantity')
        ? patch.quantity
        : current.quantity;

      const updated = {
        ...current,
        ...patch,
        quantity: nextQuantity,
        status: deriveStatus(nextQuantity)
      };

      store.set(sku, updated);

      return {
        previous_status: current.status,
        ...updated
      };
    },

    async deleteBySku(sku) {
      const current = store.get(sku);
      if (!current) {
        return null;
      }

      store.delete(sku);
      return current;
    }
  };
}

function buildApp() {
  const cache = createMemoryCache();
  const alerts = createMemoryAlerts();
  const repository = createMemoryRepository();
  const app = createApp({ repository, cache, alerts, logger: console });

  return { app, alerts };
}

test('POST /items creates an item and derives status', async () => {
  const { app } = buildApp();

  const response = await request(app)
    .post('/items')
    .send({
      sku: 'SKU-1',
      name: 'Item One',
      category: 'widgets',
      quantity: 5
    });

  assert.equal(response.status, 201);
  assert.equal(response.body.sku, 'SKU-1');
  assert.equal(response.body.status, 'low_stock');
  assert.equal(response.body.quantity, 5);
  assert.ok(response.body.created_at);
  assert.equal(response.body.created_at.includes('T'), true);
});

test('POST /items rejects duplicate sku', async () => {
  const { app } = buildApp();

  await request(app)
    .post('/items')
    .send({
      sku: 'SKU-1',
      name: 'Item One',
      category: 'widgets',
      quantity: 12
    });

  const duplicate = await request(app)
    .post('/items')
    .send({
      sku: 'SKU-1',
      name: 'Item Two',
      category: 'widgets',
      quantity: 3
    });

  assert.equal(duplicate.status, 409);
});

test('GET /items filters by status', async () => {
  const { app } = buildApp();

  await request(app).post('/items').send({
    sku: 'SKU-1',
    name: 'Item One',
    category: 'widgets',
    quantity: 12
  });

  await request(app).post('/items').send({
    sku: 'SKU-2',
    name: 'Item Two',
    category: 'widgets',
    quantity: 0
  });

  const response = await request(app).get('/items?status=out_of_stock');

  assert.equal(response.status, 200);
  assert.equal(response.body.length, 1);
  assert.equal(response.body[0].sku, 'SKU-2');
});

test('PUT /items updates quantity and enqueues a depletion alert on transition', async () => {
  const { app, alerts } = buildApp();

  await request(app).post('/items').send({
    sku: 'SKU-1',
    name: 'Item One',
    category: 'widgets',
    quantity: 11
  });

  const response = await request(app)
    .put('/items/SKU-1')
    .send({ quantity: 0 });

  assert.equal(response.status, 200);
  assert.equal(response.body.status, 'out_of_stock');
  assert.deepEqual(alerts.jobs, [{ sku: 'SKU-1', name: 'Item One' }]);
});

test('PUT /items rejects status and sku in the payload', async () => {
  const { app } = buildApp();

  await request(app).post('/items').send({
    sku: 'SKU-1',
    name: 'Item One',
    category: 'widgets',
    quantity: 8
  });

  const response = await request(app)
    .put('/items/SKU-1')
    .send({
      sku: 'SKU-2',
      status: 'available'
    });

  assert.equal(response.status, 422);
  assert.match(response.body.details.join(' '), /"sku" is not allowed/);
  assert.match(response.body.details.join(' '), /"status" is not allowed/);
});

test('DELETE /items removes an item and later reads return 404', async () => {
  const { app } = buildApp();

  await request(app).post('/items').send({
    sku: 'SKU-1',
    name: 'Item One',
    category: 'widgets',
    quantity: 8
  });

  const deleted = await request(app).delete('/items/SKU-1');
  const missing = await request(app).get('/items/SKU-1');

  assert.equal(deleted.status, 200);
  assert.equal(missing.status, 404);
});

test('Idempotency-Key replays the original response for POST', async () => {
  const { app } = buildApp();

  const payload = {
    sku: 'SKU-1',
    name: 'Item One',
    category: 'widgets',
    quantity: 13
  };

  const first = await request(app)
    .post('/items')
    .set('Idempotency-Key', 'create-sku-1')
    .send(payload);

  const second = await request(app)
    .post('/items')
    .set('Idempotency-Key', 'create-sku-1')
    .send(payload);

  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  assert.deepEqual(second.body, first.body);
});
