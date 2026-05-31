import { setTimeout } from 'timers/promises';

const BASE_URL = 'http://localhost:3001/api';

interface RequestResult {
  status: number;
  json: any;
  text: string;
}

async function request(path: string, method: string, body?: any, token?: string): Promise<RequestResult> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: response.status, json, text };
}

async function main() {
  console.log('🧪 Starting Milestone 1 Verification Test Suite...\n');

  // --- 1. Authenticaton and Tokens ---
  console.log('🔑 Authenticating users...');

  async function loginUser(email: string): Promise<string> {
    const passwords = ['password123', 'Abc@1234'];
    for (const pwd of passwords) {
      const res = await request('/auth/login', 'POST', { email, password: pwd });
      if (res.status === 200 && res.json?.accessToken) {
        return res.json.accessToken;
      }
    }
    throw new Error(`Failed to log in as ${email} with any known password.`);
  }

  const adminToken = await loginUser('admin@abc-design.vn');
  console.log('   ✅ Admin logged in.');

  const bimToken = await loginUser('bim@abc-design.vn');
  console.log('   ✅ BIM Manager logged in.');

  const engineerToken = await loginUser('arc@abc-design.vn');
  console.log('   ✅ Engineer logged in.');

  // Register and login new Viewer (as registration defaults to VIEWER)
  const viewerEmail = `viewer_test_${Date.now()}@example.com`;
  const viewerReg = await request('/auth/register', 'POST', {
    email: viewerEmail,
    password: 'password123',
    name: 'Viewer Test User',
  });
  if (viewerReg.status !== 201) {
    throw new Error(`Failed to register viewer user: ${viewerReg.text}`);
  }
  
  const viewerLogin = await request('/auth/login', 'POST', {
    email: viewerEmail,
    password: 'password123',
  });
  if (viewerLogin.status !== 200) {
    throw new Error(`Failed to log in as viewer: ${viewerLogin.text}`);
  }
  const viewerToken = viewerLogin.json.accessToken;
  console.log('   ✅ Viewer registered and logged in.\n');

  // Get Project ID for tests
  const projectsRes = await request('/projects', 'GET', undefined, adminToken);
  if (projectsRes.status !== 200 || !projectsRes.json || projectsRes.json.length === 0) {
    throw new Error(`Could not fetch projects: ${projectsRes.text}`);
  }
  const project = projectsRes.json.find((p: any) => p.code === 'PRJ01') || projectsRes.json[0];
  const projectId = project.id;
  console.log(`📂 Using Project: ${project.name} (ID: ${projectId}, Code: ${project.code})\n`);

  // Track documents created for testing to clean them up at the end
  const createdDocIds: string[] = [];

  // Helper helper to create a test document in WIP status
  async function createTestDocument(uploaderToken: string): Promise<string> {
    const seq = Math.floor(Math.random() * 8999) + 1000;
    const nameCode = `${project.code}-ZN01-ARC-L01-DR-A-${seq}`;
    const res = await request('/documents', 'POST', {
      projectId,
      nameCode,
      discipline: 'ARC',
      level: 'L01',
      docType: 'DR',
      fileName: `test_doc_${seq}.pdf`,
      fileSize: 1024,
      mimeType: 'application/pdf',
    }, uploaderToken);
    
    if (res.status !== 201) {
      throw new Error(`Failed to create test document: ${res.text}`);
    }
    
    createdDocIds.push(res.json.id);
    return res.json.id;
  }

  // Define verification assertions
  let passedTests = 0;
  let failedTests = 0;

  function assertEqual(actual: any, expected: any, message: string) {
    if (actual === expected) {
      console.log(`   🟢 PASS: ${message}`);
      passedTests++;
    } else {
      console.log(`   🔴 FAIL: ${message} (Expected: ${expected}, Got: ${actual})`);
      failedTests++;
    }
  }

  function assertIncludes(text: string, search: string, message: string) {
    if (text && text.includes(search)) {
      console.log(`   🟢 PASS: ${message}`);
      passedTests++;
    } else {
      console.log(`   🔴 FAIL: ${message} (Expected text to contain: "${search}", Got: "${text}")`);
      failedTests++;
    }
  }

  // =========================================================================
  // TEST SECTION 1: Role-Based Permissions
  // =========================================================================
  console.log('--------------------------------------------------');
  console.log('🛡️  TEST SECTION 1: Role-Based Permissions on Patching Status');
  console.log('--------------------------------------------------');

  // 1.1 Test ENGINEER Permissions
  console.log('\n📝 1.1 Test ENGINEER permissions...');
  {
    // Create a fresh document in WIP
    const docId = await createTestDocument(engineerToken);

    // ENGINEER tries to patch to PENDING (should SUCCEED)
    let res = await request(`/documents/${docId}/status`, 'PATCH', { status: 'PENDING' }, engineerToken);
    assertEqual(res.status, 200, 'ENGINEER should transition status to PENDING');
    assertEqual(res.json?.status, 'PENDING', 'Document status should be PENDING');

    // ENGINEER tries to patch to APPROVED (should FAIL)
    res = await request(`/documents/${docId}/status`, 'PATCH', { status: 'APPROVED' }, engineerToken);
    assertEqual(res.status, 403, 'ENGINEER should NOT transition status to APPROVED (403)');
    assertIncludes(res.json?.error, 'Engineers can only submit documents for review', 'Correct error message for ENGINEER -> APPROVED');

    // ENGINEER tries to patch to REJECTED (should FAIL)
    res = await request(`/documents/${docId}/status`, 'PATCH', { status: 'REJECTED' }, engineerToken);
    assertEqual(res.status, 403, 'ENGINEER should NOT transition status to REJECTED (403)');
    assertIncludes(res.json?.error, 'Engineers can only submit documents for review', 'Correct error message for ENGINEER -> REJECTED');

    // ENGINEER tries to patch to PUBLISHED (should FAIL)
    res = await request(`/documents/${docId}/status`, 'PATCH', { status: 'PUBLISHED' }, engineerToken);
    assertEqual(res.status, 403, 'ENGINEER should NOT transition status to PUBLISHED (403)');
    assertIncludes(res.json?.error, 'Engineers can only submit documents for review', 'Correct error message for ENGINEER -> PUBLISHED');

    // ENGINEER tries to patch to ARCHIVED (should FAIL)
    res = await request(`/documents/${docId}/status`, 'PATCH', { status: 'ARCHIVED' }, engineerToken);
    assertEqual(res.status, 403, 'ENGINEER should NOT transition status to ARCHIVED (403)');
    assertIncludes(res.json?.error, 'Engineers can only submit documents for review', 'Correct error message for ENGINEER -> ARCHIVED');

    // ENGINEER tries to patch to WIP (should FAIL)
    res = await request(`/documents/${docId}/status`, 'PATCH', { status: 'WIP' }, engineerToken);
    assertEqual(res.status, 403, 'ENGINEER should NOT transition status to WIP (403)');
    assertIncludes(res.json?.error, 'Engineers can only submit documents for review', 'Correct error message for ENGINEER -> WIP');
  }

  // 1.2 Test VIEWER Permissions
  console.log('\n📝 1.2 Test VIEWER permissions...');
  {
    // Create a fresh document
    const docId = await createTestDocument(engineerToken);

    // VIEWER tries status transitions -> should all fail with 403
    const statuses = ['PENDING', 'APPROVED', 'REJECTED', 'PUBLISHED', 'ARCHIVED', 'WIP'];
    for (const status of statuses) {
      const res = await request(`/documents/${docId}/status`, 'PATCH', { status }, viewerToken);
      assertEqual(res.status, 403, `VIEWER should NOT transition status to ${status} (403)`);
      assertIncludes(res.json?.error, 'Viewers are not allowed to update status', `Correct error message for VIEWER -> ${status}`);
    }
  }

  // 1.3 Test BIM_MANAGER & ADMIN Permissions
  console.log('\n📝 1.3 Test BIM_MANAGER and ADMIN permissions...');
  {
    // A. Test transitions by BIM Manager
    console.log('   --- Testing BIM Manager transitions ---');
    
    // WIP -> PENDING
    const docId1 = await createTestDocument(engineerToken);
    let res = await request(`/documents/${docId1}/status`, 'PATCH', { status: 'PENDING' }, bimToken);
    assertEqual(res.status, 200, 'BIM Manager submits WIP -> PENDING');

    // PENDING -> APPROVED
    res = await request(`/documents/${docId1}/status`, 'PATCH', { status: 'APPROVED' }, bimToken);
    assertEqual(res.status, 200, 'BIM Manager approves PENDING -> APPROVED');
    assertEqual(res.json?.status, 'APPROVED', 'Doc status is APPROVED');

    // APPROVED -> PUBLISHED
    res = await request(`/documents/${docId1}/status`, 'PATCH', { status: 'PUBLISHED' }, bimToken);
    assertEqual(res.status, 200, 'BIM Manager publishes APPROVED -> PUBLISHED');
    assertEqual(res.json?.status, 'PUBLISHED', 'Doc status is PUBLISHED');

    // PUBLISHED -> ARCHIVED
    res = await request(`/documents/${docId1}/status`, 'PATCH', { status: 'ARCHIVED' }, bimToken);
    assertEqual(res.status, 200, 'BIM Manager archives PUBLISHED -> ARCHIVED');
    assertEqual(res.json?.status, 'ARCHIVED', 'Doc status is ARCHIVED');

    // PENDING -> REJECTED
    const docId2 = await createTestDocument(engineerToken);
    await request(`/documents/${docId2}/status`, 'PATCH', { status: 'PENDING' }, bimToken);
    res = await request(`/documents/${docId2}/status`, 'PATCH', { status: 'REJECTED', reason: 'Unacceptable file formatting' }, bimToken);
    assertEqual(res.status, 200, 'BIM Manager rejects PENDING -> REJECTED');
    assertEqual(res.json?.status, 'REJECTED', 'Doc status is REJECTED');

    // B. Test transitions by Admin
    console.log('   --- Testing Admin transitions ---');

    // WIP -> PENDING
    const docId3 = await createTestDocument(engineerToken);
    res = await request(`/documents/${docId3}/status`, 'PATCH', { status: 'PENDING' }, adminToken);
    assertEqual(res.status, 200, 'Admin submits WIP -> PENDING');

    // PENDING -> APPROVED
    res = await request(`/documents/${docId3}/status`, 'PATCH', { status: 'APPROVED' }, adminToken);
    assertEqual(res.status, 200, 'Admin approves PENDING -> APPROVED');
    assertEqual(res.json?.status, 'APPROVED', 'Doc status is APPROVED');

    // APPROVED -> PUBLISHED
    res = await request(`/documents/${docId3}/status`, 'PATCH', { status: 'PUBLISHED' }, adminToken);
    assertEqual(res.status, 200, 'Admin publishes APPROVED -> PUBLISHED');
    assertEqual(res.json?.status, 'PUBLISHED', 'Doc status is PUBLISHED');

    // PUBLISHED -> ARCHIVED
    res = await request(`/documents/${docId3}/status`, 'PATCH', { status: 'ARCHIVED' }, adminToken);
    assertEqual(res.status, 200, 'Admin archives PUBLISHED -> ARCHIVED');
    assertEqual(res.json?.status, 'ARCHIVED', 'Doc status is ARCHIVED');

    // PENDING -> REJECTED
    const docId4 = await createTestDocument(engineerToken);
    await request(`/documents/${docId4}/status`, 'PATCH', { status: 'PENDING' }, adminToken);
    res = await request(`/documents/${docId4}/status`, 'PATCH', { status: 'REJECTED', reason: 'Admin rejects' }, adminToken);
    assertEqual(res.status, 200, 'Admin rejects PENDING -> REJECTED');
    assertEqual(res.json?.status, 'REJECTED', 'Doc status is REJECTED');
  }

  // =========================================================================
  // TEST SECTION 2: Status Transitions
  // =========================================================================
  console.log('\n--------------------------------------------------');
  console.log('🔄  TEST SECTION 2: Status Transitions');
  console.log('--------------------------------------------------');

  // 2.1 WIP to PENDING
  console.log('\n📝 2.1 WIP to PENDING transition...');
  {
    const docId = await createTestDocument(engineerToken);
    // Initial status is WIP
    const docDetails = await request(`/documents/${docId}`, 'GET', undefined, adminToken);
    assertEqual(docDetails.json?.status, 'WIP', 'Initial status should be WIP');

    // Transition WIP to PENDING
    const res = await request(`/documents/${docId}/status`, 'PATCH', { status: 'PENDING' }, engineerToken);
    assertEqual(res.status, 200, 'WIP -> PENDING transition is successful');
    assertEqual(res.json?.status, 'PENDING', 'Document status updated to PENDING');
  }

  // 2.2 REJECTED to PENDING
  console.log('\n📝 2.2 REJECTED to PENDING transition...');
  {
    // Create, PENDING, REJECT
    const docId = await createTestDocument(engineerToken);
    await request(`/documents/${docId}/status`, 'PATCH', { status: 'PENDING' }, adminToken);
    await request(`/documents/${docId}/status`, 'PATCH', { status: 'REJECTED' }, adminToken);

    // Initial status is REJECTED
    const docDetails = await request(`/documents/${docId}`, 'GET', undefined, adminToken);
    assertEqual(docDetails.json?.status, 'REJECTED', 'Status should be REJECTED');

    // Transition REJECTED to PENDING
    const res = await request(`/documents/${docId}/status`, 'PATCH', { status: 'PENDING' }, engineerToken);
    assertEqual(res.status, 200, 'REJECTED -> PENDING transition is successful');
    assertEqual(res.json?.status, 'PENDING', 'Document status updated to PENDING');
  }

  // 2.3 Other States to PENDING (should FAIL)
  console.log('\n📝 2.3 Other states to PENDING (should FAIL)...');
  {
    // APPROVED to PENDING (fail)
    const docId1 = await createTestDocument(engineerToken);
    await request(`/documents/${docId1}/status`, 'PATCH', { status: 'PENDING' }, adminToken);
    await request(`/documents/${docId1}/status`, 'PATCH', { status: 'APPROVED' }, adminToken);
    
    let res = await request(`/documents/${docId1}/status`, 'PATCH', { status: 'PENDING' }, engineerToken);
    assertEqual(res.status, 400, 'APPROVED -> PENDING transition should fail (400)');
    assertIncludes(res.json?.error, 'Document must be in WIP or REJECTED status', 'Correct transition validation error');

    // PUBLISHED to PENDING (fail)
    const docId2 = await createTestDocument(engineerToken);
    await request(`/documents/${docId2}/status`, 'PATCH', { status: 'PENDING' }, adminToken);
    await request(`/documents/${docId2}/status`, 'PATCH', { status: 'APPROVED' }, adminToken);
    await request(`/documents/${docId2}/status`, 'PATCH', { status: 'PUBLISHED' }, adminToken);

    res = await request(`/documents/${docId2}/status`, 'PATCH', { status: 'PENDING' }, engineerToken);
    assertEqual(res.status, 400, 'PUBLISHED -> PENDING transition should fail (400)');
    assertIncludes(res.json?.error, 'Document must be in WIP or REJECTED status', 'Correct transition validation error');

    // ARCHIVED to PENDING (fail)
    const docId3 = await createTestDocument(engineerToken);
    await request(`/documents/${docId3}/status`, 'PATCH', { status: 'PENDING' }, adminToken);
    await request(`/documents/${docId3}/status`, 'PATCH', { status: 'APPROVED' }, adminToken);
    await request(`/documents/${docId3}/status`, 'PATCH', { status: 'ARCHIVED' }, adminToken);

    res = await request(`/documents/${docId3}/status`, 'PATCH', { status: 'PENDING' }, engineerToken);
    assertEqual(res.status, 400, 'ARCHIVED -> PENDING transition should fail (400)');
    assertIncludes(res.json?.error, 'Document must be in WIP or REJECTED status', 'Correct transition validation error');
  }

  // =========================================================================
  // CLEAN UP
  // =========================================================================
  console.log('\n🧹 Cleaning up test data...');
  for (const docId of createdDocIds) {
    const res = await request(`/documents/${docId}`, 'DELETE', undefined, adminToken);
    if (res.status === 200) {
      console.log(`   🗑️ Deleted document ID ${docId}`);
    } else {
      console.warn(`   ⚠️ Failed to delete document ID ${docId}: ${res.text}`);
    }
  }

  // Clean up registered viewer (direct Prisma DB delete to keep DB pristine)
  // We can just leave it or let DB seed recreate. Since we don't have direct Prisma import in this REST client easily without imports,
  // we can use standard DELETE or just leave it since it's a minor addition, or we can use admin token to delete user if there is an endpoint.
  // There is no DELETE user endpoint shown in routes, so leaving the test user is fine.

  console.log('\n==================================================');
  console.log(`📊 TEST SUMMARY:`);
  console.log(`   Passed: ${passedTests}`);
  console.log(`   Failed: ${failedTests}`);
  console.log('==================================================');

  if (failedTests > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('❌ Test execution error:', err);
  process.exit(1);
});
