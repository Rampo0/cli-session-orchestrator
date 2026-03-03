// scripts/health-check.ts
import WebSocket from 'ws';

async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runHealthCheck(): Promise<void> {
  console.log('🔍 Running terminal health checks...\n');

  const tests: { name: string; status: string; error?: string }[] = [];

  // Test 1: HTTP Health Check
  try {
    const response = await fetch('http://localhost:3000/health');
    const data = await response.json();
    if (data.status === 'ok') {
      tests.push({ name: 'HTTP Health Check', status: '✅ PASS' });
    } else {
      tests.push({ name: 'HTTP Health Check', status: '❌ FAIL', error: 'Unexpected status' });
    }
  } catch (error) {
    tests.push({ name: 'HTTP Health Check', status: '❌ FAIL', error: String(error) });
  }

  // Test 2: WebSocket Connection
  try {
    const ws = new WebSocket('ws://localhost:3000');
    await new Promise<void>((resolve, reject) => {
      ws.on('open', () => {
        ws.close();
        resolve();
      });
      ws.on('error', reject);
      setTimeout(() => reject(new Error('Timeout')), 5000);
    });
    tests.push({ name: 'WebSocket Connection', status: '✅ PASS' });
  } catch (error) {
    tests.push({ name: 'WebSocket Connection', status: '❌ FAIL', error: String(error) });
  }

  // Test 3: Create Session
  try {
    const ws = new WebSocket('ws://localhost:3000');
    await new Promise<void>((resolve, reject) => {
      ws.on('open', () => {
        ws.send(JSON.stringify({
          type: 'CREATE_SESSION',
          payload: { shell: '/bin/zsh', cwd: '~' }
        }));

        ws.on('message', (data) => {
          const msg = JSON.parse(data.toString());
          if (msg.type === 'SESSION_CREATED') {
            ws.close();
            resolve();
          }
        });

        setTimeout(() => reject(new Error('Timeout')), 5000);
      });
      ws.on('error', reject);
    });
    tests.push({ name: 'Create Session', status: '✅ PASS' });
  } catch (error) {
    tests.push({ name: 'Create Session', status: '❌ FAIL', error: String(error) });
  }

  // Print results
  console.log('📊 Results:\n');
  tests.forEach(test => {
    console.log(`${test.status} ${test.name}`);
    if (test.error) {
      console.log(`   Error: ${test.error}`);
    }
  });

  const failed = tests.filter(t => t.status.includes('FAIL')).length;
  if (failed === 0) {
    console.log('\n✅ All tests passed!');
    process.exit(0);
  } else {
    console.log(`\n❌ ${failed} test(s) failed`);
    process.exit(1);
  }
}

runHealthCheck();
