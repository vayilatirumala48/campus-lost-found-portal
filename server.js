const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data', 'database.json');

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

function readDatabase() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ items: [], claims: [] }, null, 2));
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

function writeDatabase(database) {
  const tempFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(database, null, 2));
  fs.renameSync(tempFile, DATA_FILE);
}

function uid(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalize(value) {
  return String(value || '').trim().toLowerCase();
}

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'Campus Lost and Found Portal', timestamp: new Date().toISOString() });
});

app.get('/api/items', (req, res) => {
  const database = readDatabase();
  const { type, category, status, q } = req.query;
  let items = [...database.items];

  if (type) items = items.filter(item => normalize(item.type) === normalize(type));
  if (category) items = items.filter(item => normalize(item.category) === normalize(category));
  if (status) items = items.filter(item => normalize(item.status) === normalize(status));
  if (q) {
    const search = normalize(q);
    items = items.filter(item => [item.title, item.description, item.location, item.category]
      .some(value => normalize(value).includes(search)));
  }

  items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json(items);
});

app.get('/api/items/:id', (req, res) => {
  const database = readDatabase();
  const item = database.items.find(entry => entry.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Item not found' });
  res.json(item);
});

app.post('/api/items', (req, res) => {
  const required = ['title', 'type', 'category', 'location', 'description', 'contact'];
  const missing = required.filter(field => !String(req.body[field] || '').trim());
  if (missing.length) {
    return res.status(400).json({ error: 'Missing required fields', fields: missing });
  }
  if (!['lost', 'found'].includes(normalize(req.body.type))) {
    return res.status(400).json({ error: 'Type must be lost or found' });
  }

  const database = readDatabase();
  const item = {
    id: uid('item'),
    title: req.body.title.trim(),
    type: normalize(req.body.type),
    category: req.body.category.trim(),
    location: req.body.location.trim(),
    description: req.body.description.trim(),
    contact: req.body.contact.trim(),
    date: req.body.date || new Date().toISOString().slice(0, 10),
    imageUrl: String(req.body.imageUrl || '').trim(),
    status: 'open',
    createdAt: new Date().toISOString()
  };
  database.items.unshift(item);
  writeDatabase(database);
  res.status(201).json(item);
});

app.patch('/api/items/:id/status', (req, res) => {
  const { status } = req.body;
  if (!['open', 'claimed', 'resolved'].includes(normalize(status))) {
    return res.status(400).json({ error: 'Status must be open, claimed, or resolved' });
  }
  const database = readDatabase();
  const item = database.items.find(entry => entry.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Item not found' });
  item.status = normalize(status);
  item.updatedAt = new Date().toISOString();
  writeDatabase(database);
  res.json(item);
});

app.post('/api/items/:id/claims', (req, res) => {
  const { name, contact, proof } = req.body;
  if (!String(name || '').trim() || !String(contact || '').trim() || !String(proof || '').trim()) {
    return res.status(400).json({ error: 'Name, contact, and proof are required' });
  }
  const database = readDatabase();
  const item = database.items.find(entry => entry.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Item not found' });

  const claim = {
    id: uid('claim'),
    itemId: item.id,
    name: name.trim(),
    contact: contact.trim(),
    proof: proof.trim(),
    status: 'pending',
    createdAt: new Date().toISOString()
  };
  database.claims.push(claim);
  writeDatabase(database);
  res.status(201).json(claim);
});

app.get('/api/claims', (req, res) => {
  const database = readDatabase();
  res.json(database.claims);
});

app.get('/api/stats', (req, res) => {
  const database = readDatabase();
  res.json({
    total: database.items.length,
    lost: database.items.filter(item => item.type === 'lost').length,
    found: database.items.filter(item => item.type === 'found').length,
    resolved: database.items.filter(item => item.status === 'resolved').length,
    pendingClaims: database.claims.filter(claim => claim.status === 'pending').length
  });
});

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Endpoint not found' });
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

if (require.main === module) {
  app.listen(PORT, () => console.log(`Campus Lost and Found Portal running on port ${PORT}`));
}

module.exports = app;
