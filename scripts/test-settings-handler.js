// Verification suite for Centralized Settings Handler
const fs = require('fs');
const path = require('path');
const babel = require('@babel/core');
const assert = require('assert');

const moduleCache = {};
function requireEsModule(relPath) {
  const fullPath = path.resolve(__dirname, relPath);
  if (moduleCache[fullPath]) return moduleCache[fullPath];

  const code = fs.readFileSync(fullPath, 'utf8');
  const transformed = babel.transformSync(code, {
    presets: ['module:@react-native/babel-preset'],
    filename: fullPath,
  });

  const m = { exports: {} };
  moduleCache[fullPath] = m.exports;

  const fn = new Function('module', 'exports', 'require', '__dirname', '__filename', transformed.code);
  fn(m, m.exports, (modPath) => {
    if (modPath.startsWith('.')) {
      const resolved = path.resolve(path.dirname(fullPath), modPath);
      if (fs.existsSync(resolved + '.js')) return requireEsModule(resolved + '.js');
      if (fs.existsSync(resolved + '.json')) return require(resolved + '.json');
      if (fs.existsSync(resolved)) return requireEsModule(resolved);
    }
    return require(modPath);
  }, path.dirname(fullPath), fullPath);

  moduleCache[fullPath] = m.exports;
  return m.exports;
}

const { MMKVStorage } = requireEsModule('../src/services/mmkvStorage.js');
const settingsModule = requireEsModule('../src/services/settingsHandler.js');
const settingsHandler = settingsModule.default || settingsModule.settingsHandler;
const { DEFAULT_SETTINGS } = settingsModule;

console.log('\n--- Running Settings Handler Verification Tests ---');

function runSettingsTests() {
  MMKVStorage.clearAll();

  // Test 1: Default settings resolve accurately
  const initial = settingsHandler.getAllSettings();
  assert.strictEqual(initial.themeKey, DEFAULT_SETTINGS.themeKey);
  assert.strictEqual(initial.dailyGoalMins, DEFAULT_SETTINGS.dailyGoalMins);
  assert.strictEqual(initial.leftEyeContrast, DEFAULT_SETTINGS.leftEyeContrast);
  console.log('✓ Test 1: Default settings resolve cleanly');

  // Test 2: Updates persist and notify subscribers
  let notifiedSnapshot = null;
  const unsub = settingsHandler.subscribe((snapshot) => {
    notifiedSnapshot = snapshot;
  });

  settingsHandler.setTheme('clinicalCrisp');
  settingsHandler.setUseWebGames(true);
  settingsHandler.setLeftEyeColor('#DC2626');
  assert.strictEqual(settingsHandler.getTheme(), 'clinicalCrisp');
  assert.strictEqual(settingsHandler.getUseWebGames(), true);
  assert.ok(notifiedSnapshot && notifiedSnapshot.leftEyeColor === '#DC2626');
  console.log('✓ Test 2: Setters persist and notify subscribers');

  // Test 3: Bounds clamping for daily goal and contrast calibration
  settingsHandler.setDailyGoal(-10);
  assert.strictEqual(settingsHandler.getDailyGoal(), DEFAULT_SETTINGS.dailyGoalMins);
  settingsHandler.setDailyGoal(999);
  assert.strictEqual(settingsHandler.getDailyGoal(), 240);

  settingsHandler.setContrastCalibration(-20, 400);
  const clamped = settingsHandler.getAllSettings();
  assert.strictEqual(clamped.leftEyeContrast, 0);
  assert.strictEqual(clamped.rightEyeContrast, 255);

  settingsHandler.setContrastCalibration('invalid', 128);
  const fallbackCheck = settingsHandler.getAllSettings();
  assert.strictEqual(fallbackCheck.leftEyeContrast, DEFAULT_SETTINGS.leftEyeContrast);
  assert.strictEqual(fallbackCheck.rightEyeContrast, 128);
  console.log('✓ Test 3: Daily goal and contrast values clamp safely');

  // Test 4: resetToDefaults clears all stored keys back to defaults
  settingsHandler.resetToDefaults();
  const afterReset = settingsHandler.getAllSettings();
  assert.deepStrictEqual(afterReset, DEFAULT_SETTINGS);
  console.log('✓ Test 4: resetToDefaults restores all default settings');

  unsub();
  MMKVStorage.clearAll();
  console.log('\n--- All 4 Settings Handler Verification Tests Passed Successfully ---\n');
}

runSettingsTests();
