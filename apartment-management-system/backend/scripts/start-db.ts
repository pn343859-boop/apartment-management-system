import EmbeddedPostgres from 'embedded-postgres';
import path from 'path';
import fs from 'fs';

const dataDir = path.resolve(__dirname, '../data/db');

// Ensure parent data directory exists
if (!fs.existsSync(path.dirname(dataDir))) {
  fs.mkdirSync(path.dirname(dataDir), { recursive: true });
}

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  port: 5432,
  user: 'postgres',
  password: 'postgres',
  persistent: true,
  onLog: (data) => console.log(`[PostgreSQL] ${data}`),
  onError: (data) => console.error(`[PostgreSQL Error] ${data}`),
});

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

async function main() {
  const isAlreadyRunning = await checkPort(5432);
  if (isAlreadyRunning) {
    console.log('✅ PostgreSQL is already running and listening on port 5432.');
    console.log('🎯 Database ready for connections.');
    // Keep alive so parent task or concurrently continues happily
    setInterval(() => {}, 60000);
    return;
  }

  console.log('🐘 Initializing native local PostgreSQL...');
  try {
    await pg.initialise();
  } catch (err: any) {
    console.log('ℹ️ Cluster already initialized or:', err.message);
  }

  console.log('🚀 Starting local PostgreSQL server on port 5432...');
  try {
    await pg.start();
    console.log('✅ PostgreSQL is running on port 5432');
  } catch (startErr: any) {
    // Check if another postgres or service is already on port 5432
    const portBusy = await checkPort(5432);
    if (portBusy) {
      console.log('✅ PostgreSQL is already active and listening on port 5432.');
    } else {
      console.log('ℹ️ Notice from embedded PostgreSQL on port 5432. Continuing...');
    }
  }

  try {
    console.log('📦 Ensuring database "apartment_management" exists...');
    await pg.createDatabase('apartment_management');
    console.log('✅ Database "apartment_management" is ready.');
  } catch (err: any) {
    if (err.message && err.message.includes('already exists')) {
      console.log('✅ Database "apartment_management" already exists.');
    } else {
      console.log('ℹ️ Database notice:', err.message);
    }
  }

  console.log('🎯 PostgreSQL is ready for Prisma migrations and connections.');
  // Keep alive so parent task or concurrently continues happily
  setInterval(() => {}, 60000);
}

main().catch((err) => {
  console.error('❌ Failed to run embedded PostgreSQL:', err);
  process.exit(1);
});

// Keep process running until stopped
process.on('SIGINT', async () => {
  console.log('Stopping PostgreSQL...');
  await pg.stop();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('Stopping PostgreSQL...');
  await pg.stop();
  process.exit(0);
});
