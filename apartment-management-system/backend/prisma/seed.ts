/**
 * Prisma Seed Script for ApartAI
 * Self-healing seeder: connects to existing PostgreSQL server if active,
 * or starts a local embedded instance if server is offline.
 */

import { PrismaClient } from '@prisma/client';
import { seedDatabase } from '../src/utils/seeder';
import EmbeddedPostgres from 'embedded-postgres';
import path from 'path';
import net from 'net';

function checkPort(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(1000);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
    socket.connect(port, '127.0.0.1');
  });
}

const prisma = new PrismaClient();

async function main() {
  let embeddedPg: EmbeddedPostgres | null = null;
  const isRunning = await checkPort(5432);

  if (!isRunning) {
    console.log('🐘 PostgreSQL is not running on port 5432.');
    console.log('🚀 Starting local embedded PostgreSQL instance...');
    const dataDir = path.resolve(__dirname, '../data/db');
    embeddedPg = new EmbeddedPostgres({
      databaseDir: dataDir,
      port: 5432,
      user: 'postgres',
      password: 'postgres',
      persistent: true,
      onLog: () => {},
      onError: (err) => console.error('[PostgreSQL Error]', err),
    });

    try {
      await embeddedPg.initialise();
    } catch (e) {
      // Cluster already initialized
    }

    try {
      await embeddedPg.start();
      console.log('✅ PostgreSQL started for seeding.');
    } catch (err: any) {
      if (!(await checkPort(5432))) {
        throw err;
      }
    }
  }

  try {
    await seedDatabase(prisma);
  } catch (err: any) {
    console.error('❌ SEED DATABASE FAILED WITH:', err);
    throw err;
  } finally {
    await prisma.$disconnect();
    if (embeddedPg) {
      console.log('✅ Dataset saved to database.');
      embeddedPg.stop().catch(() => {});
    }
    process.exit(0);
  }
}

main().catch((e) => {
  console.error('❌ Error during database seeding:', e);
  process.exit(1);
});
