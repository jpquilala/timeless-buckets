import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'tests/browser',fullyParallel:false,workers:1,use:{baseURL:'http://127.0.0.1:3101',headless:true},webServer:{command:`DEMO_MODE=true DATA_DIR=.test-data/browser-${Date.now()} PORT=3101 node server/index.js`,url:'http://127.0.0.1:3101/api/session',reuseExistingServer:false},timeout:30000});
