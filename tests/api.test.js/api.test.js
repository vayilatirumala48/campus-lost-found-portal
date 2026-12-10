const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const app = require('../server');

const databaseFile = path.join(__dirname, '..', 'data', 'database.json');
const backupFile = databaseFile + '.test-backup';
test.before(() => fs.copyFileSync(databaseFile, backupFile));
test.after(() => { fs.copyFileSync(backupFile, databaseFile); fs.unlinkSync(backupFile); });

test('health endpoint is available', async () => {
  const response = await request(app).get('/api/health');
  assert.equal(response.status, 200); assert.equal(response.body.status, 'ok');
});
test('lists items and supports filters', async () => {
  const response = await request(app).get('/api/items?type=lost&category=Accessories');
  assert.equal(response.status, 200); assert.ok(response.body.every(item => item.type === 'lost'));
});
test('creates an item and accepts a claim', async () => {
  const created = await request(app).post('/api/items').send({ title: 'Black Calculator', type: 'lost', category: 'Books', location: 'Exam Hall 3', description: 'Scientific calculator with a blue cover.', contact: 'student@saiuniversity.edu', date: '2026-12-10' });
  assert.equal(created.status, 201);
  const claim = await request(app).post('/api/items/' + created.body.id + '/claims').send({ name: 'Student Test', contact: 'student2@saiuniversity.edu', proof: 'It has a sticker with my initials.' });
  assert.equal(claim.status, 201); assert.equal(claim.body.status, 'pending');
});
test('validates item status updates', async () => {
  const response = await request(app).patch('/api/items/item-sample-1/status').send({ status: 'invalid' });
  assert.equal(response.status, 400);
});
test('returns stats', async () => {
  const response = await request(app).get('/api/stats');
  assert.equal(response.status, 200); assert.ok(Number.isInteger(response.body.total));
});
