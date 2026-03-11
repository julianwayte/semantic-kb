#!/usr/bin/env node
// Entry point for npx / global install.
// Delegates to the compiled TypeScript output.
import('../dist/index.js').catch(err => {
  // If dist/ doesn't exist (e.g. running from source), try tsx
  if (err.code === 'ERR_MODULE_NOT_FOUND') {
    const { spawnSync } = require('child_process')
    const result = spawnSync(
      'tsx',
      [new URL('../src/index.ts', import.meta.url).pathname, ...process.argv.slice(2)],
      { stdio: 'inherit' },
    )
    process.exit(result.status ?? 1)
  } else {
    console.error(err)
    process.exit(1)
  }
})
