import app from './app';
import { config } from './config/environment';
import prisma from './config/prisma';
import { seedDatabase } from './utils/seeder';

async function bootstrap() {
  try {
    // Verify PostgreSQL connection with automatic retry
    let retries = 30;
    while (retries > 0) {
      try {
        await prisma.$connect();
        console.log('✅ PostgreSQL connection established via Prisma.');
        break;
      } catch (err: any) {
        retries--;
        if (retries === 0) throw err;
        console.log(`⏳ Waiting for PostgreSQL to be ready... (${retries} retries remaining)`);
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
    }

    // Auto-seed initial dataset if database is empty
    try {
      const userCount = await prisma.user.count();
      if (userCount === 0) {
        console.log('🌱 Database has 0 records. Auto-populating initial dataset...');
        await seedDatabase(prisma);
      }
    } catch (seedErr: any) {
      console.warn('ℹ️ Notice during auto-seed check:', seedErr.message);
    }

    const server = app.listen(config.port, () => {
      console.log(`===============================================`);
      console.log(`🏢 ApartAI Backend Core Service`);
      console.log(`📡 Server listening on: http://localhost:${config.port}`);
      console.log(`🌍 Environment: ${config.nodeEnv}`);
      console.log(`🔗 Health Check: http://localhost:${config.port}/api/health`);
      console.log(`===============================================`);
    });

    // Graceful Shutdown
    const handleShutdown = async (signal: string) => {
      console.log(`\nReceived ${signal}. Shutting down gracefully...`);
      server.close(async () => {
        await prisma.$disconnect();
        console.log('✅ PostgreSQL connection closed. Process exiting.');
        process.exit(0);
      });
    };

    process.on('SIGINT', () => handleShutdown('SIGINT'));
    process.on('SIGTERM', () => handleShutdown('SIGTERM'));
  } catch (error) {
    console.error('❌ Failed to start ApartAI Backend Service:', error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

bootstrap();
