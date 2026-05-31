import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const projects = await prisma.project.findMany({
    where: {
      name: 'Da Nang Test Project'
    },
    orderBy: {
      createdAt: 'asc'
    }
  });

  console.log(`Found ${projects.length} projects named 'Da Nang Test Project'`);

  if (projects.length <= 1) {
    console.log('No duplicates to delete.');
    return;
  }

  // Keep the first one, delete the rest
  const toDelete = projects.slice(1);
  console.log(`Deleting ${toDelete.length} duplicate projects...`);

  for (const p of toDelete) {
    console.log(`Deleting project: ${p.name} (${p.code}) - ID: ${p.id}`);
    
    // Delete dependent tables manually to avoid foreign key constraint errors
    await prisma.document.deleteMany({ where: { projectId: p.id } });
    await prisma.issue.deleteMany({ where: { projectId: p.id } });
    await prisma.rfi.deleteMany({ where: { projectId: p.id } });
    await prisma.projectMember.deleteMany({ where: { projectId: p.id } });
    await prisma.projectCompany.deleteMany({ where: { projectId: p.id } });
    await prisma.zone.deleteMany({ where: { projectId: p.id } });
    
    await prisma.project.delete({ where: { id: p.id } });
  }

  console.log('All duplicates deleted successfully!');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
