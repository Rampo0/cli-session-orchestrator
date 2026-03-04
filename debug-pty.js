#!/usr/bin/env node

/**
 * Debug script for pty.spawn posix_spawnp issues
 * Tests various configurations to identify the root cause
 */

const pty = require('node-pty');
const path = require('path');
const fs = require('fs');
const os = require('os');

// Colors for console output
const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function log(color, message) {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function testSpawn(testName, shell, args, options) {
  log('cyan', `\n${'='.repeat(60)}`);
  log('cyan', `Test: ${testName}`);
  log('cyan', '='.repeat(60));

  log('blue', `Shell: ${shell}`);
  log('blue', `Args: ${JSON.stringify(args)}`);
  log('blue', `Options: ${JSON.stringify(options, null, 2)}`);

  try {
    log('yellow', 'Attempting to spawn PTY...');

    const ptyProcess = pty.spawn(shell, args, options);

    log('green', '✓ PTY spawned successfully!');
    log('green', `  PID: ${ptyProcess.pid}`);

    // Set up event handlers
    let outputReceived = false;

    ptyProcess.onData((data) => {
      if (!outputReceived) {
        log('green', '✓ Received output from PTY');
        outputReceived = true;
      }
      // Uncomment to see all output:
      // process.stdout.write(data);
    });

    ptyProcess.onExit(({ exitCode, signal }) => {
      log('yellow', `PTY exited with code ${exitCode}, signal ${signal}`);
    });

    // Clean up after 2 seconds
    setTimeout(() => {
      log('yellow', 'Cleaning up PTY process...');
      ptyProcess.kill();
      log('green', '✓ Test completed successfully');
    }, 2000);

    return true;
  } catch (error) {
    log('red', '✗ Failed to spawn PTY');
    log('red', `Error: ${error.message}`);
    log('red', `Stack: ${error.stack}`);

    // Additional error details
    if (error.code) {
      log('red', `Error code: ${error.code}`);
    }
    if (error.errno) {
      log('red', `Error number: ${error.errno}`);
    }
    if (error.syscall) {
      log('red', `System call: ${error.syscall}`);
    }

    return false;
  }
}

function checkShellExists(shellPath) {
  log('blue', `\nChecking shell: ${shellPath}`);
  try {
    const stats = fs.statSync(shellPath);
    const isExecutable = (stats.mode & fs.constants.X_OK) !== 0;
    log('green', `  ✓ File exists`);
    log('green', `  ${isExecutable ? '✓' : '✗'} ${isExecutable ? 'Executable' : 'Not executable'}`);
    return true;
  } catch (error) {
    log('red', `  ✗ File does not exist or inaccessible: ${error.message}`);
    return false;
  }
}

// Main test suite
async function runTests() {
  log('yellow', '\n' + '='.repeat(60));
  log('yellow', 'PTY Spawn Debug Script');
  log('yellow', '='.repeat(60));

  // System information
  log('blue', '\nSystem Information:');
  log('blue', `  Platform: ${process.platform}`);
  log('blue', `  Architecture: ${process.arch}`);
  log('blue', `  Node version: ${process.version}`);
  log('blue', `  HOME: ${process.env.HOME}`);
  log('blue', `  SHELL: ${process.env.SHELL}`);
  log('blue', `  PATH: ${process.env.PATH?.split(':').slice(0, 3).join(':')}...`);

  // Check common shells
  const shells = [
    '/bin/bash',
    '/bin/zsh',
    '/bin/sh',
    process.env.SHELL,
  ].filter(Boolean);

  log('yellow', '\nChecking available shells:');
  const availableShells = shells.filter(shell => checkShellExists(shell));

  if (availableShells.length === 0) {
    log('red', '\n✗ No shells found! Please check your system configuration.');
    return;
  }

  // Test configurations
  const tests = [
    {
      name: 'Minimal configuration (shell only)',
      shell: availableShells[0],
      args: [],
      options: {},
    },
    {
      name: 'With cwd as HOME',
      shell: availableShells[0],
      args: [],
      options: { cwd: process.env.HOME },
    },
    {
      name: 'With environment variables',
      shell: availableShells[0],
      args: [],
      options: { env: process.env },
    },
    {
      name: 'With full terminal config',
      shell: availableShells[0],
      args: [],
      options: {
        name: 'xterm-256color',
        cols: 80,
        rows: 24,
        cwd: process.env.HOME,
        env: process.env,
      },
    },
    {
      name: 'Explicit env object',
      shell: availableShells[0],
      args: [],
      options: {
        name: 'xterm-256color',
        cols: 80,
        rows: 24,
        cwd: process.env.HOME,
        env: {
          PATH: process.env.PATH,
          HOME: process.env.HOME,
          TERM: 'xterm-256color',
          SHELL: availableShells[0],
        },
      },
    },
    {
      name: 'With login shell flag',
      shell: availableShells[0],
      args: ['--login'],
      options: {
        name: 'xterm-256color',
        cols: 80,
        rows: 24,
        cwd: process.env.HOME,
        env: process.env,
      },
    },
  ];

  // Run each test
  let passCount = 0;
  let failCount = 0;

  for (const test of tests) {
    const success = testSpawn(test.name, test.shell, test.args, test.options);
    if (success) {
      passCount++;
      // Wait a bit between successful tests
      await new Promise(resolve => setTimeout(resolve, 2500));
    } else {
      failCount++;
    }
  }

  // Summary
  log('yellow', '\n' + '='.repeat(60));
  log('yellow', 'Test Summary');
  log('yellow', '='.repeat(60));
  log('green', `✓ Passed: ${passCount}`);
  log('red', `✗ Failed: ${failCount}`);
  log('yellow', `Total: ${tests.length}`);

  if (failCount > 0) {
    log('red', '\n⚠ Some tests failed. Check the error messages above.');
    log('yellow', '\nCommon fixes for posix_spawnp errors:');
    log('yellow', '  1. Rebuild node-pty: npm rebuild node-pty');
    log('yellow', '  2. Check shell permissions: chmod +x /bin/bash');
    log('yellow', '  3. Verify node-pty version compatibility with Node.js');
    log('yellow', '  4. Install Xcode command line tools: xcode-select --install');
    log('yellow', '  5. Check if antivirus/security software is blocking');
  } else {
    log('green', '\n✓ All tests passed! PTY spawn is working correctly.');
  }
}

// Run the tests
runTests().catch(error => {
  log('red', `\nFatal error: ${error.message}`);
  log('red', error.stack);
  process.exit(1);
});
