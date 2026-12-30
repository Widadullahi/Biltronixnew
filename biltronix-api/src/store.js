import { randomUUID } from 'node:crypto';

const memoryTables = new Map();

export const tables = {
  bookings: 'bookings',
  orders: 'orders',
  stockItems: 'stock_items',
  carTips: 'car_tips',
  storeHighlights: 'store_highlights',
  inspectorAccounts: 'inspector_accounts',
  inspectionReports: 'inspection_reports',
  refreshTokens: 'refresh_tokens',
  passwordResetOtps: 'password_reset_otps',
};

export const isInMemoryStorage = () => true;
export const nowIso = () => new Date().toISOString();
export const makeId = () => randomUUID();

function getMemoryTable(tableName) {
  let table = memoryTables.get(tableName);
  if (!table) {
    table = new Map();
    memoryTables.set(tableName, table);
  }
  return table;
}

function matchCondition(item, expression, attributeValues = {}, attributeNames = {}) {
  if (!expression) return true;
  const match = /^\s*([#\w.]+)\s*=\s*(:\w+)\s*$/.exec(String(expression));
  if (!match) return true;
  const rawAttr = match[1];
  const attrName = attributeNames?.[rawAttr] || rawAttr;
  const expected = attributeValues?.[match[2]];
  return item?.[attrName] === expected;
}

export async function listItems(
  tableName,
  { limit = 500, filterExpression, expressionAttributeNames, expressionAttributeValues } = {}
) {
  const all = Array.from(getMemoryTable(tableName).values()).map((item) => ({ ...item }));
  const filtered = filterExpression
    ? all.filter((item) => matchCondition(item, filterExpression, expressionAttributeValues, expressionAttributeNames))
    : all;
  return filtered.slice(0, limit);
}

export async function queryItems(
  tableName,
  _indexName,
  keyConditionExpression,
  expressionAttributeValues,
  expressionAttributeNames = undefined,
  limit = 500
) {
  const all = Array.from(getMemoryTable(tableName).values());
  return all
    .filter((item) => matchCondition(item, keyConditionExpression, expressionAttributeValues, expressionAttributeNames))
    .slice(0, limit)
    .map((item) => ({ ...item }));
}

export async function getItem(tableName, id) {
  const found = getMemoryTable(tableName).get(String(id));
  return found ? { ...found } : null;
}

export async function putItem(tableName, item) {
  const createdAt = item.createdAt || nowIso();
  const next = {
    ...item,
    id: String(item.id || makeId()),
    createdAt,
    updatedAt: item.updatedAt || createdAt,
  };
  getMemoryTable(tableName).set(next.id, { ...next });
  return { ...next };
}

export async function patchItem(tableName, id, updates) {
  const entries = Object.entries({ ...updates, updatedAt: nowIso() }).filter(([, value]) => value !== undefined);
  if (entries.length === 0) return getItem(tableName, id);
  const table = getMemoryTable(tableName);
  const existing = table.get(String(id));
  if (!existing) return null;
  const updated = { ...existing, ...Object.fromEntries(entries) };
  table.set(String(id), updated);
  return { ...updated };
}

export async function deleteItem(tableName, id) {
  getMemoryTable(tableName).delete(String(id));
}

export function sortByCreatedDesc(a, b) {
  return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
}

export function sortByOrderThenCreated(a, b) {
  const orderDiff = Number(a.order ?? 999) - Number(b.order ?? 999);
  if (orderDiff !== 0) return orderDiff;
  return sortByCreatedDesc(a, b);
}
