import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

dotenv.config({ path: '../.env' });
dotenv.config();

// Override PORT to 3004 before loading the app to run in isolated test server
process.env.PORT = '3004';
process.env.NODE_ENV = 'development';
process.env.DEMO_MODE = 'true';
delete process.env.DATABASE_URL;

const prisma = new PrismaClient();

interface TestResult {
  name: string;
  payload: any;
  expectedStatus: number;
  actualStatus: number;
  responseBody: any;
  passed: boolean;
  notes?: string;
}

const results: TestResult[] = [];
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function runAdversarialTests() {
  console.log('=== Starting Adversarial Coordinates Validation Tests ===');
  
  console.log('Starting Express server programmatically on port 3004...');
  await import('../index.js');
  await wait(3000); // Wait for express server to start listening

  let adminToken = '';
  let adminUser: any = null;
  let testCompany: any = null;

  try {
    adminUser = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
    if (!adminUser) {
      adminUser = await prisma.user.findFirst();
      if (!adminUser) {
        throw new Error('No user found in database.');
      }
    }
    
    const passwords = ['Abc@1234', 'password123'];
    for (const pwd of passwords) {
      try {
        const res = await fetch('http://localhost:3004/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: adminUser.email, password: pwd })
        });
        if (res.ok) {
          const data = await res.json() as any;
          adminToken = data.accessToken;
          break;
        }
      } catch {}
    }

    if (!adminToken) {
      throw new Error(`Failed to log in as ${adminUser.email}`);
    }
    
    console.log(`Logged in as user: ${adminUser.email}`);

    testCompany = await prisma.company.findFirst();
    if (!testCompany) {
      testCompany = await prisma.company.create({ data: { name: 'Adversarial Test Company' } });
    }
  } catch (err: any) {
    console.error('Setup failed:', err.message);
    process.exit(1);
  }

  // Define our adversarial test cases
  const testCases = [
    {
      name: 'Valid latitude and longitude boundary: 90, 180',
      payload: {
        name: 'Boundary Max Project',
        code: 'BNDMAX',
        companyId: testCompany.id,
        latitude: 90,
        longitude: 180
      },
      expectedStatus: 201,
      notes: 'Exact maximum limit'
    },
    {
      name: 'Valid latitude and longitude boundary: -90, -180',
      payload: {
        name: 'Boundary Min Project',
        code: 'BNDMIN',
        companyId: testCompany.id,
        latitude: -90,
        longitude: -180
      },
      expectedStatus: 201,
      notes: 'Exact minimum limit'
    },
    {
      name: 'Out of bounds latitude: 90.0001',
      payload: {
        name: 'Out Lat High Project',
        code: 'OUTLATH',
        companyId: testCompany.id,
        latitude: 90.0001,
        longitude: 100
      },
      expectedStatus: 400,
      notes: 'Slightly above latitude max limit'
    },
    {
      name: 'Out of bounds latitude: -90.0001',
      payload: {
        name: 'Out Lat Low Project',
        code: 'OUTLATL',
        companyId: testCompany.id,
        latitude: -90.0001,
        longitude: 100
      },
      expectedStatus: 400,
      notes: 'Slightly below latitude min limit'
    },
    {
      name: 'Out of bounds longitude: 180.0001',
      payload: {
        name: 'Out Lng High Project',
        code: 'OUTLNGH',
        companyId: testCompany.id,
        latitude: 10,
        longitude: 180.0001
      },
      expectedStatus: 400,
      notes: 'Slightly above longitude max limit'
    },
    {
      name: 'Out of bounds longitude: -180.0001',
      payload: {
        name: 'Out Lng Low Project',
        code: 'OUTLNGL',
        companyId: testCompany.id,
        latitude: 10,
        longitude: -180.0001
      },
      expectedStatus: 400,
      notes: 'Slightly below longitude min limit'
    },
    {
      name: 'String representations of valid numbers',
      payload: {
        name: 'String Num Project',
        code: 'STRNUM',
        companyId: testCompany.id,
        latitude: '16.0544',
        longitude: '108.2022'
      },
      expectedStatus: 201,
      notes: 'Zod preprocess should parse valid string numbers into floats'
    },
    {
      name: 'String representation of invalid out-of-bounds number',
      payload: {
        name: 'String Invalid Project',
        code: 'STRINV',
        companyId: testCompany.id,
        latitude: '90.5',
        longitude: '100'
      },
      expectedStatus: 400,
      notes: 'Parsed but should fail min/max limit check'
    },
    {
      name: 'Non-numeric string value (abc)',
      payload: {
        name: 'String Abc Project',
        code: 'STRABC',
        companyId: testCompany.id,
        latitude: 'abc',
        longitude: '108.2022'
      },
      expectedStatus: 400,
      notes: 'Preprocessed to NaN, should fail validation'
    },
    {
      name: 'Boolean value (true)',
      payload: {
        name: 'Boolean True Project',
        code: 'BOOLTRUE',
        companyId: testCompany.id,
        latitude: true,
        longitude: 100
      },
      expectedStatus: 400, // We want to see if it allows this or not
      notes: 'Preprocessed using Number(true) which becomes 1. If it returns 201, it is a Zod preprocess quirk.'
    },
    {
      name: 'Boolean value (false)',
      payload: {
        name: 'Boolean False Project',
        code: 'BOOLFALSE',
        companyId: testCompany.id,
        latitude: 10,
        longitude: false
      },
      expectedStatus: 400, // We want to see if it allows this or not
      notes: 'Preprocessed using Number(false) which becomes 0. If it returns 201, it is a Zod preprocess quirk.'
    },
    {
      name: 'Empty array []',
      payload: {
        name: 'Array Empty Project',
        code: 'ARREMPTY',
        companyId: testCompany.id,
        latitude: [],
        longitude: 100
      },
      expectedStatus: 400,
      notes: 'Preprocessed using Number([]) which becomes 0. If it returns 201, it is a Zod preprocess quirk.'
    },
    {
      name: 'Array with number [16.05]',
      payload: {
        name: 'Array Num Project',
        code: 'ARRNUM',
        companyId: testCompany.id,
        latitude: [16.05],
        longitude: 100
      },
      expectedStatus: 400,
      notes: 'Preprocessed using Number([16.05]) which becomes 16.05. If it returns 201, it is a Zod preprocess quirk.'
    }
  ];

  for (const tc of testCases) {
    try {
      const res = await fetch('http://localhost:3004/api/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${adminToken}`
        },
        body: JSON.stringify(tc.payload)
      });

      const actualStatus = res.status;
      let body: any;
      try {
        body = await res.json();
      } catch {
        body = null;
      }

      const passed = actualStatus === tc.expectedStatus;
      results.push({
        name: tc.name,
        payload: tc.payload,
        expectedStatus: tc.expectedStatus,
        actualStatus,
        responseBody: body,
        passed,
        notes: tc.notes
      });
      
      // Clean up if it was created successfully
      if (actualStatus === 201 && body && body.id) {
        try {
          await prisma.projectMember.deleteMany({ where: { projectId: body.id } });
          await prisma.project.delete({ where: { id: body.id } });
        } catch (cleanupErr: any) {
          console.error(`Clean up failed for project ${body.id}:`, cleanupErr.message);
        }
      }
    } catch (e: any) {
      results.push({
        name: tc.name,
        payload: tc.payload,
        expectedStatus: tc.expectedStatus,
        actualStatus: 0,
        responseBody: e.message,
        passed: false,
        notes: tc.notes
      });
    }
  }

  // Print results
  console.log('\n=== Adversarial Coordinates Validation Test Results ===');
  let allPassed = true;
  for (const r of results) {
    const statusStr = r.passed ? 'PASS' : 'FAIL';
    console.log(`[${statusStr}] ${r.name}`);
    console.log(`       Payload: ${JSON.stringify(r.payload)}`);
    console.log(`       Expected HTTP status: ${r.expectedStatus}, Actual: ${r.actualStatus}`);
    console.log(`       Response: ${JSON.stringify(r.responseBody)}`);
    console.log(`       Notes: ${r.notes}`);
    if (!r.passed) {
      allPassed = false;
    }
  }

  await prisma.$disconnect();
  console.log('\n======================================================');
  if (allPassed) {
    console.log('All tests finished matching expectation.');
  } else {
    console.log('Some tests did not match the expected status (Zod preprocess quirks detected).');
  }
  process.exit(0);
}

runAdversarialTests().catch(async (e) => {
  console.error('Fatal error during adversarial tests:', e);
  await prisma.$disconnect();
  process.exit(1);
});
