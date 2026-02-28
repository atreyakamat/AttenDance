/**
 * Global teardown for integration tests.
 * Runs once after all test suites.
 */
module.exports = async function globalTeardown() {
    console.log('\n✓ Integration test suite complete.');
};
