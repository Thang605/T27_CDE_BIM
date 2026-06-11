import { PrismaClient, UserRole, Discipline, DocumentStatus, ProjectStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Create company
  const company = await prisma.company.create({
    data: {
      name: 'Công ty Tư vấn Thiết kế ABC',
      logoUrl: null,
    },
  });
  console.log('✅ Company created:', company.name);

  // Create additional companies
  const ownerCompany = await prisma.company.create({
    data: {
      name: 'Tập đoàn Phát triển Đô thị Sunrise',
      logoUrl: null,
    },
  });
  console.log('✅ Company created:', ownerCompany.name);

  const supervisionCompany = await prisma.company.create({
    data: {
      name: 'Công ty Tư vấn Giám sát Xây dựng Delta',
      logoUrl: null,
    },
  });
  console.log('✅ Company created:', supervisionCompany.name);

  const contractorCompany = await prisma.company.create({
    data: {
      name: 'Tổng Công ty Xây dựng Delta',
      logoUrl: null,
    },
  });
  console.log('✅ Company created:', contractorCompany.name);

  const subContractorCompany = await prisma.company.create({
    data: {
      name: 'Công ty Cơ điện Sigma',
      logoUrl: null,
    },
  });
  console.log('✅ Company created:', subContractorCompany.name);

  // Create users
  const passwordHash = await bcrypt.hash('password123', 12);

  const admin = await prisma.user.create({
    data: {
      email: 'admin@abc-design.vn',
      passwordHash,
      name: 'Admin System',
      role: UserRole.ADMIN,
      companyId: company.id,
    },
  });

  const bimManager = await prisma.user.create({
    data: {
      email: 'bim@abc-design.vn',
      passwordHash,
      name: 'Nguyễn BIM Manager',
      role: UserRole.BIM_MANAGER,
      companyId: company.id,
    },
  });

  const arcEngineer = await prisma.user.create({
    data: {
      email: 'arc@abc-design.vn',
      passwordHash,
      name: 'Trần Kiến Trúc',
      role: UserRole.ENGINEER,
      companyId: company.id,
    },
  });

  const strEngineer = await prisma.user.create({
    data: {
      email: 'str@abc-design.vn',
      passwordHash,
      name: 'Lê Kết Cấu',
      role: UserRole.ENGINEER,
      companyId: company.id,
    },
  });

  const mepEngineer = await prisma.user.create({
    data: {
      email: 'mep@abc-design.vn',
      passwordHash,
      name: 'Phạm Cơ Điện',
      role: UserRole.ENGINEER,
      companyId: company.id,
    },
  });

  const ownerManager = await prisma.user.create({
    data: {
      email: 'pm@sunrise.vn',
      passwordHash,
      name: 'Bùi Ban Quản Lý',
      role: UserRole.BIM_MANAGER,
      companyId: ownerCompany.id,
    },
  });

  const ownerUser = await prisma.user.create({
    data: {
      email: 'owner@sunrise.vn',
      passwordHash,
      name: 'Nguyễn Chủ Đầu Tư',
      role: UserRole.VIEWER,
      companyId: ownerCompany.id,
    },
  });

  const supervisor = await prisma.user.create({
    data: {
      email: 'supervisor@delta-consult.vn',
      passwordHash,
      name: 'Hoàng Giám Sát',
      role: UserRole.VIEWER,
      companyId: supervisionCompany.id,
    },
  });

  const contractorManager = await prisma.user.create({
    data: {
      email: 'site-manager@delta.vn',
      passwordHash,
      name: 'Đặng Chỉ Huy Trưởng',
      role: UserRole.BIM_MANAGER,
      companyId: contractorCompany.id,
    },
  });

  const civilEngineer = await prisma.user.create({
    data: {
      email: 'civil@delta.vn',
      passwordHash,
      name: 'Vũ Hạ Tầng',
      role: UserRole.ENGINEER,
      companyId: contractorCompany.id,
    },
  });

  const subContractorMep = await prisma.user.create({
    data: {
      email: 'mep-sub@sigma.vn',
      passwordHash,
      name: 'Đỗ Cơ Điện Thầu',
      role: UserRole.ENGINEER,
      companyId: subContractorCompany.id,
    },
  });

  console.log('✅ Users created: 11 users');

  // Create project
  const project = await prisma.project.create({
    data: {
      name: 'Khu đô thị Sunrise - Phase 1',
      code: 'PRJ01',
      description: 'Dự án khu đô thị cao cấp 50 tầng với trung tâm thương mại và căn hộ',
      status: ProjectStatus.ACTIVE,
      companyId: company.id,
      latitude: 21.0025,
      longitude: 105.8124,
    },
  });
  console.log('✅ Project created:', project.name);

  // Link companies to project
  await prisma.projectCompany.createMany({
    data: [
      { projectId: project.id, companyId: company.id, role: 'CONSULTANT' },
      { projectId: project.id, companyId: ownerCompany.id, role: 'OWNER' },
      { projectId: project.id, companyId: supervisionCompany.id, role: 'CONSULTANT' },
      { projectId: project.id, companyId: contractorCompany.id, role: 'CONTRACTOR' },
      { projectId: project.id, companyId: subContractorCompany.id, role: 'SUBCONTRACTOR' },
    ],
  });

  const project2 = await prisma.project.create({
    data: {
      name: 'Khu đô thị Sunrise - Phase 2',
      code: 'PRJ02',
      description: 'Dự án khu đô thị cao cấp Phase 2',
      status: ProjectStatus.ACTIVE,
      companyId: company.id,
      latitude: 10.7416,
      longitude: 106.7011,
    },
  });
  console.log('✅ Project created:', project2.name);

  // Create zones
  const zone1 = await prisma.zone.create({
    data: { projectId: project.id, name: 'Phân khu A - Tòa nhà chính', code: 'ZN01' },
  });
  const zone2 = await prisma.zone.create({
    data: { projectId: project.id, name: 'Phân khu B - Trung tâm thương mại', code: 'ZN02' },
  });
  console.log('✅ Zones created: 2 zones');

  // Add project members
  await prisma.projectMember.createMany({
    data: [
      { projectId: project.id, userId: bimManager.id, role: UserRole.BIM_MANAGER },
      { projectId: project.id, userId: arcEngineer.id, role: UserRole.ENGINEER },
      { projectId: project.id, userId: strEngineer.id, role: UserRole.ENGINEER },
      { projectId: project.id, userId: mepEngineer.id, role: UserRole.ENGINEER },
      { projectId: project.id, userId: ownerManager.id, role: UserRole.BIM_MANAGER },
      { projectId: project.id, userId: ownerUser.id, role: UserRole.VIEWER },
      { projectId: project.id, userId: supervisor.id, role: UserRole.VIEWER },
      { projectId: project.id, userId: contractorManager.id, role: UserRole.BIM_MANAGER },
      { projectId: project.id, userId: civilEngineer.id, role: UserRole.ENGINEER },
      { projectId: project.id, userId: subContractorMep.id, role: UserRole.ENGINEER },
      { projectId: project2.id, userId: bimManager.id, role: UserRole.BIM_MANAGER },
    ],
  });

  // Create sample documents
  const docs = [
    { nameCode: 'PRJ01-ZN01-ARC-L01-MO-A-0001', discipline: Discipline.ARC, level: 'L01', docType: 'MO', fileName: 'KienTruc_Tang1.ifc', status: DocumentStatus.APPROVED, revision: 'P01.03', uploaderId: arcEngineer.id, fileSize: 131072000n },
    { nameCode: 'PRJ01-ZN01-STR-L01-MO-S-0001', discipline: Discipline.STR, level: 'L01', docType: 'MO', fileName: 'KetCau_Tang1.ifc', status: DocumentStatus.PENDING, revision: 'P01.02', uploaderId: strEngineer.id, fileSize: 93323264n },
    { nameCode: 'PRJ01-ZN01-MEP-L01-MO-M-0001', discipline: Discipline.MEP, level: 'L01', docType: 'MO', fileName: 'MEP_Tang1.ifc', status: DocumentStatus.WIP, revision: 'P01.01', uploaderId: mepEngineer.id, fileSize: 220200960n },
    { nameCode: 'PRJ01-ZN01-ARC-L02-DR-A-0001', discipline: Discipline.ARC, level: 'L02', docType: 'DR', fileName: 'MatBang_Tang2.pdf', status: DocumentStatus.PUBLISHED, revision: 'P01.05', uploaderId: arcEngineer.id, fileSize: 15728640n },
  ];

  for (const doc of docs) {
    await prisma.document.create({
      data: {
        projectId: project.id,
        zoneId: zone1.id,
        ...doc,
        mimeType: doc.fileName.endsWith('.ifc') ? 'application/x-step' : 'application/pdf',
      },
    });
  }
  console.log('✅ Documents created:', docs.length);

  // Create sample issues
  const issues = [
    { title: 'Va chạm ống HVAC với dầm D1 - Tầng 3', description: 'Ống gió chính HVAC đi xuyên qua dầm D1 tại trục B-3', priority: 'HIGH' as const, assigneeId: mepEngineer.id, cameraX: 12.5, cameraY: 8.3, cameraZ: 15.2 },
    { title: 'Ống nước xuyên qua cột C5', description: 'Ống cấp nước DN100 đi xuyên qua cột C5 tại tầng 2', priority: 'CRITICAL' as const, assigneeId: strEngineer.id, cameraX: -5.1, cameraY: 6.0, cameraZ: 10.8 },
    { title: 'Thiếu khoảng trống bảo trì AHU tầng kỹ thuật', description: 'AHU đặt sát tường, không đủ khoảng trống 600mm để bảo trì', priority: 'MEDIUM' as const, assigneeId: mepEngineer.id },
  ];

  for (const issue of issues) {
    await prisma.issue.create({
      data: {
        projectId: project.id,
        creatorId: bimManager.id,
        ...issue,
      },
    });
  }
  console.log('✅ Issues created:', issues.length);

  console.log('\n🎉 Seed completed successfully!');
  console.log('📧 Demo accounts (password: password123):');
  console.log('   admin@abc-design.vn (ADMIN - Consultant)');
  console.log('   bim@abc-design.vn (BIM_MANAGER - Consultant)');
  console.log('   arc@abc-design.vn (ENGINEER - Consultant Arc)');
  console.log('   str@abc-design.vn (ENGINEER - Consultant Str)');
  console.log('   mep@abc-design.vn (ENGINEER - Consultant Mep)');
  console.log('   pm@sunrise.vn (BIM_MANAGER - Owner PM)');
  console.log('   owner@sunrise.vn (VIEWER - Owner Rep)');
  console.log('   supervisor@delta-consult.vn (VIEWER - Supervision)');
  console.log('   site-manager@delta.vn (BIM_MANAGER - Contractor PM)');
  console.log('   civil@delta.vn (ENGINEER - Contractor Civil)');
  console.log('   mep-sub@sigma.vn (ENGINEER - Subcontractor MEP)');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
