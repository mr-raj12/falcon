import fs from 'node:fs';
import path from 'node:path';

function quoteEnvValue(value) {
  return `"${value.replace(/"/g, '\\"')}"`;
}

export function syncPrismaEnvFile(databaseUrl, rootDir = process.cwd()) {
  const envPath = path.join(rootDir, '.env');
  const desiredLine = `DATABASE_URL=${quoteEnvValue(databaseUrl)}`;

  let nextContent = `${desiredLine}\n`;

  if (fs.existsSync(envPath)) {
    const currentContent = fs.readFileSync(envPath, 'utf8');

    if (/^DATABASE_URL=.*$/m.test(currentContent)) {
      nextContent = currentContent.replace(/^DATABASE_URL=.*$/m, desiredLine);
    } else {
      const trimmed = currentContent.trimEnd();
      nextContent = trimmed ? `${trimmed}\n${desiredLine}\n` : `${desiredLine}\n`;
    }
  }

  fs.writeFileSync(envPath, nextContent, 'utf8');
  return envPath;
}

