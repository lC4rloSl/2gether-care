const { defineConfig, devices } = require('@playwright/test');
module.exports = defineConfig({
 testDir: __dirname,
 testMatch: 'mobile.spec.cjs',
 outputDir: '/tmp/2gether-mobile-preview-test-results',
 reporter: 'list',
 workers: 1,
 use: { ...devices['iPhone 13'], browserName:'webkit', headless:true, baseURL:'http://127.0.0.1:4173' },
 webServer: { command:'node server.cjs', url:'http://127.0.0.1:4173/tools/mobile-preview/fixture.html', reuseExistingServer:true, timeout:15000 }
});
