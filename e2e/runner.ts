import { spawn, execSync } from 'child_process';
import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import { testCases, TestContext } from './specs.js';

const PORT = 3005;
const DB_PATH = path.resolve('server/prisma/e2e-test.db');
const DATABASE_URL = `file:${DB_PATH}`;

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pollHealthEndpoint(url: string, retries = 20, delay = 500): Promise<boolean> {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url);
      if (res.status === 200) {
        const json = await res.json();
        if (json.status === 'UP' || json.database === 'connected') {
          console.log(`[Runner] 🩺 Health check passed! Server is up and database is connected.`);
          return true;
        }
      }
    } catch {}
    await sleep(delay);
  }
  return false;
}

async function main() {
  console.log(`[Runner] 🏁 Starting E2E test harness...`);
  console.log(`[Runner] 📂 Sandboxed database path: ${DB_PATH}`);

  // Clean up any leftover DB files to ensure a fresh, clean environment
  for (const file of [DB_PATH, `${DB_PATH}-journal`]) {
    if (fs.existsSync(file)) {
      try {
        fs.unlinkSync(file);
        console.log(`[Runner] 🗑️ Cleaned up existing file at startup: ${file}`);
      } catch (err: any) {
        console.warn(`[Runner] ⚠️ Could not delete file at startup: ${err.message}`);
      }
    }
  }

  // 1. Database Setup
  console.log(`[Runner] 🛠️  Running database migrations and push...`);
  try {
    execSync(`cmd.exe /c "set DATABASE_URL=${DATABASE_URL}&& npx prisma db push --schema=server/prisma/schema.prisma --accept-data-loss"`, {
      stdio: 'inherit',
    });
    console.log(`[Runner] 🌱 Seeding sandboxed database...`);
    execSync(`cmd.exe /c "set DATABASE_URL=${DATABASE_URL}&& npx tsx server/prisma/seed.ts"`, {
      stdio: 'inherit',
    });
  } catch (err: any) {
    console.error(`[Runner] ❌ Database setup failed:`, err.message);
    process.exit(1);
  }

  // 2. Start the Express server
  console.log(`[Runner] 🚀 Booting Express server on port ${PORT}...`);
  const serverProcess = spawn('cmd.exe', [
    '/c',
    `set DATABASE_URL=${DATABASE_URL}&& set PORT=${PORT}&& set NODE_ENV=test&& npx tsx server/src/index.ts`
  ], {
    stdio: 'inherit',
  });

  let prisma: PrismaClient | null = null;
  let testFailed = false;

  try {
    // 3. Poll health check
    const healthUrl = `http://localhost:${PORT}/api/health`;
    const isUp = await pollHealthEndpoint(healthUrl);
    if (!isUp) {
      throw new Error(`Server failed to start or database did not connect within the timeout limit.`);
    }

    // Initialize prisma client for E2E assertions
    prisma = new PrismaClient({
      datasources: {
        db: { url: DATABASE_URL }
      }
    });

    // 4. Authenticate & acquire tokens for test execution
    console.log(`[Runner] 🔑 Retrieving authorization tokens for E2E test suite...`);
    const baseUrl = `http://localhost:${PORT}/api`;

    // Login function helper
    const login = async (email: string) => {
      const res = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'password123' })
      });
      if (!res.ok) throw new Error(`Login failed for ${email}`);
      const data = await res.json();
      return data.accessToken;
    };

    const adminToken = await login('admin@abc-design.vn');
    const bimToken = await login('bim@abc-design.vn');
    const engineerToken = await login('arc@abc-design.vn');
    const mepToken = await login('mep@abc-design.vn');

    // Register a viewer user dynamically
    console.log(`[Runner] 👤 Registering a VIEWER user dynamically...`);
    const viewerEmail = `viewer_e2e_${Date.now()}@abc-design.vn`;
    const registerRes = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: viewerEmail, password: 'password123', name: 'E2E Viewer' })
    });
    if (!registerRes.ok) throw new Error(`Viewer registration failed`);
    const registerData = await registerRes.json();
    const viewerToken = registerData.accessToken;

    // Retrieve active Project ID
    const project = await prisma.project.findFirst({ where: { code: 'PRJ01' } });
    if (!project) throw new Error(`Seeded project 'PRJ01' not found`);
    
    // Retrieve Company ID
    const company = await prisma.company.findFirst();
    if (!company) throw new Error(`Seeded company not found`);

    const ctx: TestContext = {
      baseUrl,
      prisma,
      tokens: {
        admin: adminToken,
        bimManager: bimToken,
        engineer: engineerToken,
        mepEngineer: mepToken,
        viewer: viewerToken,
      },
      projectId: project.id,
      companyId: company.id
    };

    // 5. Execute exactly 49 test cases
    console.log(`[Runner] 🧪 Starting E2E test execution (Total: ${testCases.length} tests)...`);
    let passed = 0;
    let failed = 0;

    for (const tc of testCases) {
      console.log(`\n------------------------------------------------------------`);
      console.log(`[Test #${tc.id}] [Tier ${tc.tier}] [Feature ${tc.feature}] Running: ${tc.name}...`);
      try {
        await tc.fn(ctx);
        console.log(`[Test #${tc.id}] ✅ PASSED`);
        passed++;
      } catch (err: any) {
        console.error(`[Test #${tc.id}] ❌ FAILED`);
        console.error(err);
        failed++;
        testFailed = true;
      }
    }

    console.log(`\n============================================================`);
    console.log(`[Runner] 📊 E2E Test Execution Summary:`);
    console.log(`   - TOTAL:  ${testCases.length}`);
    console.log(`   - PASSED: ${passed}`);
    console.log(`   - FAILED: ${failed}`);
    console.log(`============================================================`);

    if (failed > 0) {
      throw new Error(`${failed} test cases failed.`);
    }

  } catch (err: any) {
    console.error(`[Runner] 💥 Execution error occurred during testing:`, err.message);
    testFailed = true;
  } finally {
    // 6. Graceful cleanup and process teardown
    console.log(`[Runner] 🛑 Terminating Express server...`);
    if (serverProcess.pid) {
      try {
        execSync(`taskkill /pid ${serverProcess.pid} /T /F`, { stdio: 'ignore' });
        console.log(`[Runner] ✅ Terminated Express server process tree via taskkill.`);
      } catch {
        serverProcess.kill('SIGKILL');
      }
    } else {
      serverProcess.kill('SIGTERM');
    }

    if (prisma) {
      await prisma.$disconnect();
    }

    // Allow some time for processes to fully release files
    await sleep(2000);

    console.log(`[Runner] 🗑️  Cleaning up sandboxed database file...`);
    if (fs.existsSync(DB_PATH)) {
      try {
        fs.unlinkSync(DB_PATH);
        console.log(`[Runner] ✅ Deleted database file.`);
      } catch (err: any) {
        console.warn(`[Runner] ⚠️ Could not delete database file: ${err.message}`);
      }
    }
    const journalPath = `${DB_PATH}-journal`;
    if (fs.existsSync(journalPath)) {
      try {
        fs.unlinkSync(journalPath);
        console.log(`[Runner] ✅ Deleted journal file.`);
      } catch (err: any) {
        console.warn(`[Runner] ⚠️ Could not delete journal file: ${err.message}`);
      }
    }

    if (testFailed) {
      console.log(`[Runner] ❌ E2E test suite failed.`);
      process.exit(1);
    } else {
      console.log(`[Runner] 🎉 All E2E tests passed successfully!`);
      process.exit(0);
    }
  }
}

main();
