export const ITEM_STATUSES = ['available', 'low_stock', 'out_of_stock'];

const CREATE_ALLOWED_FIELDS = new Set(['sku', 'name', 'category', 'quantity']);
const UPDATE_ALLOWED_FIELDS = new Set(['name', 'category', 'quantity']);

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function normalizeString(value) {
  return typeof value === 'string' ? value.trim() : value;
}

function validateStringField(value, fieldName, errors, { required }) {
  if (value === undefined) {
    if (required) {
      errors.push(`"${fieldName}" is required.`);
    }
    return undefined;
  }

  if (typeof value !== 'string') {
    errors.push(`"${fieldName}" must be a string.`);
    return undefined;
  }

  const normalized = normalizeString(value);
  if (!normalized) {
    errors.push(`"${fieldName}" cannot be empty.`);
    return undefined;
  }

  return normalized;
}

function validateQuantity(value, errors, { required }) {
  if (value === undefined) {
    if (required) {
      errors.push('"quantity" is required.');
    }
    return undefined;
  }

  if (!Number.isInteger(value)) {
    errors.push('"quantity" must be an integer.');
    return undefined;
  }

  if (value < 0) {
    errors.push('"quantity" must be greater than or equal to 0.');
    return undefined;
  }

  return value;
}

function validateObjectBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return ['Request body must be a JSON object.'];
  }

  return [];
}

function validateAllowedFields(body, allowedFields, reservedFields) {
  const errors = [];

  for (const field of reservedFields) {
    if (hasOwn(body, field)) {
      errors.push(`"${field}" is not allowed.`);
    }
  }

  for (const key of Object.keys(body)) {
    if (!allowedFields.has(key) && !reservedFields.has(key)) {
      errors.push(`"${key}" is not allowed.`);
    }
  }

  return errors;
}

export function deriveStatus(quantity) {
  if (quantity === 0) {
    return 'out_of_stock';
  }

  if (quantity <= 10) {
    return 'low_stock';
  }

  return 'available';
}

export function validateCreateItem(body) {
  const objectErrors = validateObjectBody(body);
  if (objectErrors.length > 0) {
    return { ok: false, errors: objectErrors };
  }

  const reservedFields = new Set(['status', 'created_at', 'createdAt']);
  const errors = validateAllowedFields(body, CREATE_ALLOWED_FIELDS, reservedFields);

  const sku = validateStringField(body.sku, 'sku', errors, { required: true });
  const name = validateStringField(body.name, 'name', errors, { required: true });
  const category = validateStringField(body.category, 'category', errors, { required: true });
  const quantity = validateQuantity(body.quantity, errors, { required: true });

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      sku,
      name,
      category,
      quantity
    }
  };
}

export function validateUpdateItem(body) {
  const objectErrors = validateObjectBody(body);
  if (objectErrors.length > 0) {
    return { ok: false, errors: objectErrors };
  }

  const reservedFields = new Set(['sku', 'status', 'created_at', 'createdAt']);
  const errors = validateAllowedFields(body, UPDATE_ALLOWED_FIELDS, reservedFields);
  const value = {};

  if (hasOwn(body, 'name')) {
    const name = validateStringField(body.name, 'name', errors, { required: false });
    if (name !== undefined) {
      value.name = name;
    }
  }

  if (hasOwn(body, 'category')) {
    const category = validateStringField(body.category, 'category', errors, { required: false });
    if (category !== undefined) {
      value.category = category;
    }
  }

  if (hasOwn(body, 'quantity')) {
    const quantity = validateQuantity(body.quantity, errors, { required: false });
    if (quantity !== undefined) {
      value.quantity = quantity;
    }
  }

  if (Object.keys(value).length === 0) {
    errors.push('At least one of "name", "category", or "quantity" must be provided.');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, value };
}

export function validateStatusFilter(status) {
  if (status === undefined) {
    return { ok: true, value: undefined };
  }

  if (Array.isArray(status) || typeof status !== 'string' || !ITEM_STATUSES.includes(status)) {
    return {
      ok: false,
      errors: [`"status" must be one of: ${ITEM_STATUSES.join(', ')}.`]
    };
  }

  return { ok: true, value: status };
}

