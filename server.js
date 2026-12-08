require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { createDatabase } = require('./database/setup');
const issuer = 'task-api-deployment';
const audience = 'task-api-client';
function createApp(database, secret = process.env.JWT_SECRET, expiresIn = process.env.JWT_EXPIRES_IN || '24h') {
  if (!secret || secret.length < 32 || secret.startsWith('replace-')) throw new Error('Set JWT_SECRET to a random secret of at least 32 characters.');
  jwt.sign({}, secret, { expiresIn });
  const { User, Task, sequelize } = database;
  const app = express();
  app.disable('x-powered-by');
  app.use(cors());
  app.use(express.json({ limit: '20kb' }));
  app.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  const fail = (res, code, message) => res.status(code).json({ error: message });
  const text = value => typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 200;
  const emailValid = value => typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  const validId = value => /^[1-9]\d*$/.test(String(value)) && Number.isSafeInteger(Number(value));
  const body = (req, res, next) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) return fail(res, 400, 'Provide a JSON object.');
    next();
  };
  const publicUser = user => ({ id: user.id, name: user.name, email: user.email });
  const tokenFor = user => jwt.sign(publicUser(user), secret, { algorithm: 'HS256', issuer, audience, expiresIn });
  app.get('/', (req, res) => res.json({ name: 'Task Management API', status: 'running', endpoints: ['/api/register', '/api/login', '/api/tasks'] }));
  app.get('/api/health', async (req, res) => {
    await sequelize.authenticate();
    res.json({ status: 'ok', database: 'connected', version: '1.1.0' });
  });
  app.post('/api/register', body, async (req, res) => {
    const name = req.body.name ?? req.body.username;
    const { email, password } = req.body;
    if (!text(name) || !emailValid(email) || typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72) return fail(res, 400, 'Provide a name, valid email, and password of at least 8 characters and at most 72 UTF-8 bytes.');
    if (await User.findOne({ where: { email: email.toLowerCase() } })) return fail(res, 400, 'Email is already registered.');
    const user = await User.create({ name: name.trim(), email: email.toLowerCase(), password: await bcrypt.hash(password, 12) });
    res.status(201).json({ message: 'Account created.', token: tokenFor(user), user: publicUser(user) });
  });
  app.post('/api/login', body, async (req, res) => {
    if (!emailValid(req.body.email) || typeof req.body.password !== 'string' || Buffer.byteLength(req.body.password) > 72) return fail(res, 401, 'Incorrect email or password.');
    const user = await User.findOne({ where: { email: req.body.email.toLowerCase() } });
    if (!user || !await bcrypt.compare(req.body.password, user.password)) return fail(res, 401, 'Incorrect email or password.');
    res.json({ token: tokenFor(user), user: publicUser(user) });
  });
  app.post('/api/logout', (req, res) => res.json({ message: 'Delete your token from the client. Existing tokens remain valid until expiry.' }));
  async function requireAuth(req, res, next) {
    const match = /^Bearer\s+(\S+)$/i.exec(req.get('Authorization') || '');
    if (!match) return fail(res, 401, 'Provide Authorization: Bearer <token>.');
    let decoded;
    try { decoded = jwt.verify(match[1], secret, { algorithms: ['HS256'], issuer, audience }); }
    catch { return fail(res, 401, 'Invalid or expired token.'); }
    if (!decoded || !Number.isInteger(decoded.id)) return fail(res, 401, 'Invalid token payload.');
    const user = await User.findByPk(decoded.id, { attributes: ['id', 'name', 'email'] });
    if (!user) return fail(res, 401, 'Account no longer exists.');
    req.user = user;
    next();
  }
  app.use('/api/tasks', requireAuth);
  app.get('/api/tasks', async (req, res) => res.json(await Task.findAll({ where: { userId: req.user.id }, order: [['id', 'ASC']] })));
  async function ownedTask(req) { return validId(req.params.id) ? Task.findOne({ where: { id: Number(req.params.id), userId: req.user.id } }) : null; }
  function validTask(data) { return text(data.title) && (data.description === undefined || typeof data.description === 'string') && (data.completed === undefined || typeof data.completed === 'boolean'); }
  app.get('/api/tasks/:id', async (req, res) => {
    const task = await ownedTask(req); if (!task) return fail(res, 404, 'Task not found.'); res.json(task);
  });
  app.post('/api/tasks', body, async (req, res) => {
    if (!validTask(req.body)) return fail(res, 400, 'Provide a title, optional description string, and optional completed boolean.');
    res.status(201).json(await Task.create({ title: req.body.title.trim(), description: req.body.description ?? '', completed: req.body.completed ?? false, userId: req.user.id }));
  });
  app.put('/api/tasks/:id', body, async (req, res) => {
    const task = await ownedTask(req); if (!task) return fail(res, 404, 'Task not found.');
    if (!validTask(req.body)) return fail(res, 400, 'Provide a title, optional description string, and optional completed boolean.');
    res.json(await task.update({ title: req.body.title.trim(), description: req.body.description ?? '', completed: req.body.completed ?? false }));
  });
  app.delete('/api/tasks/:id', async (req, res) => {
    const task = await ownedTask(req); if (!task) return fail(res, 404, 'Task not found.'); await task.destroy(); res.json({ message: 'Task deleted.' });
  });
  app.use((req, res) => fail(res, 404, 'Endpoint not found.'));
  app.use((error, req, res, next) => {
    if (error.type === 'entity.parse.failed') return fail(res, 400, 'Provide valid JSON.');
    if (error.type === 'entity.too.large') return fail(res, 413, 'Request body is too large.');
    if (error.name === 'SequelizeUniqueConstraintError') return fail(res, 400, 'Email is already registered.');
    if (error.name === 'SequelizeValidationError') return fail(res, 400, 'Invalid data.');
    console.error('Request failed:', error.message); fail(res, 500, 'Something went wrong. Please try again.');
  });
  return app;
}
if (require.main === module) {
  const database = createDatabase();
  (async () => {
    try {
      const app = createApp(database);
      await database.sequelize.authenticate(); await database.sequelize.sync();
      const PORT = process.env.PORT || 3000;
      const server = app.listen(PORT, '0.0.0.0', () => console.log(`Task API listening on port ${PORT}`));
      for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(async () => { await database.sequelize.close(); process.exit(0); }));
    } catch (error) { console.error('Startup failed:', error.message); await database.sequelize.close(); process.exitCode = 1; }
  })();
}
module.exports = { createApp };
