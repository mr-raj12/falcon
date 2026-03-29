import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function toPrismaFileUrl(absolutePath) {
  return `file:${absolutePath.replace(/\\/g, '/')}`;
}

function isAbsoluteFilePath(filePath) {
  return /^[A-Za-z]:[\\/]/.test(filePath) || filePath.startsWith('/');
}

export function getDatabaseUrl() {
  const defaultPath = path.join(os.homedir(), '.inventory-item-api', 'dev.db');
  const configuredUrl = process.env.DATABASE_URL ?? toPrismaFileUrl(defaultPath);

  if (!configuredUrl.startsWith('file:')) {
    return configuredUrl;
  }

  const filePath = configuredUrl.slice('file:'.length);

  if (filePath.startsWith('//') || filePath.startsWith('///') || isAbsoluteFilePath(filePath)) {
    return configuredUrl.replace(/\\/g, '/');
  }

  const resolvedPath = path.resolve(process.cwd(), 'prisma', filePath);
  return toPrismaFileUrl(resolvedPath);
}

export function ensureDatabaseDirectory(databaseUrl) {
  if (!databaseUrl.startsWith('file:')) {
    return;
  }

  const filePath = databaseUrl
    .slice('file:'.length)
    .replace(/^\/\/\//, '/')
    .replace(/^\/([A-Za-z]:\/)/, '$1');

  const normalizedPath = filePath.replace(/\//g, path.sep);
  fs.mkdirSync(path.dirname(normalizedPath), { recursive: true });
}
