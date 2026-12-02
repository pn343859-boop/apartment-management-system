import prisma from '../src/config/prisma';

async function verify() {
  const counts = {
    users: await prisma.user.count(),
    buildings: await prisma.building.count(),
    flats: await prisma.flat.count(),
    charges: await prisma.charge.count(),
    payments: await prisma.payment.count(),
    attendance: await prisma.attendance.count(),
    visitors: await prisma.visitor.count(),
    deliveries: await prisma.delivery.count(),
    notices: await prisma.notice.count(),
    notifications: await prisma.notification.count(),
  };

  console.log('📊 Database Table Verification Counts:');
  console.table(counts);

  await prisma.$disconnect();
}

verify().catch((err) => {
  console.error(err);
  process.exit(1);
});
