'use strict';
const { publisher } = require('../package.json');
if (!publisher || publisher === 'local-preview') {
  console.error('Set package.json publisher to your registered Marketplace publisher ID before publishing.');
  process.exit(1);
}
