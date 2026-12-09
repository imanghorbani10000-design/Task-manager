require('dotenv').config();

const express = require('express');
const helmet = require('helmet');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const connectDatabase = require('./config/database');
const { connectRedis, redisClient } = require('./config/redis');
const User = require('./models/User');
const Task = require('./models/Task');
const auth = require('./middleware/auth');
const { cacheTasks, clearTaskCache } = require('./middleware/cache');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet());
app.use(express.json());

app.get('/', (req, res) => {
  res.status(200).json({
    message: 'Task Manager API is running!',
    storage: 'MongoDB',
    cache: 'Redis'
  });
});

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    database: require('mongoose').connection.readyState === 1 ? 'connected' : 'disconnected',
    redis: redisClient.isReady ? 'connected' : 'disconnected'
  });
});

app.post('/api/users/register', async (req, res, next) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }

    const existingUser = await User.findOne({ username });
    if (existingUser) {
      return res.status(409).json({ error: 'Username is already registered.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ username, passwordHash });
    return res.status(201).json({
      message: 'User registered successfully.',
      user: { id: user._id, username: user.username }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: 'Username is already registered.' });
    }
    next(error);
  }
});

app.post('/api/users/login', async (req, res, next) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }

    const user = await User.findOne({ username });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }

    const token = jwt.sign(
      { userId: user._id.toString() },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
    );

    return res.status(200).json({ message: 'Login successful.', token });
  } catch (error) {
    next(error);
  }
});

app.get('/api/users/profile', auth, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId).select('_id username createdAt');
    if (!user) return res.status(404).json({ error: 'User not found.' });
    return res.json({ user });
  } catch (error) {
    next(error);
  }
});

app.get('/api/tasks', auth, cacheTasks, async (req, res, next) => {
  try {
    const tasks = await Task.find({ user: req.userId }).sort({ createdAt: -1 });
    return res.json(tasks);
  } catch (error) {
    next(error);
  }
});

app.post('/api/tasks', auth, async (req, res, next) => {
  try {
    const { title, description = '' } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Task title is required.' });
    }

    const task = await Task.create({
      user: req.userId,
      title: title.trim(),
      description
    });
    await clearTaskCache(req.userId);
    return res.status(201).json(task);
  } catch (error) {
    next(error);
  }
});

app.get('/api/tasks/:id', auth, async (req, res, next) => {
  try {
    const task = await Task.findOne({ _id: req.params.id, user: req.userId });
    if (!task) return res.status(404).json({ error: 'Task not found.' });
    return res.json(task);
  } catch (error) {
    next(error);
  }
});

app.put('/api/tasks/:id', auth, async (req, res, next) => {
  try {
    const allowed = {};
    for (const field of ['title', 'description', 'completed']) {
      if (req.body[field] !== undefined) allowed[field] = req.body[field];
    }

    const task = await Task.findOneAndUpdate(
      { _id: req.params.id, user: req.userId },
      { $set: allowed },
      { new: true, runValidators: true }
    );
    if (!task) return res.status(404).json({ error: 'Task not found.' });

    await clearTaskCache(req.userId);
    return res.json(task);
  } catch (error) {
    next(error);
  }
});

app.delete('/api/tasks/:id', auth, async (req, res, next) => {
  try {
    const task = await Task.findOneAndDelete({ _id: req.params.id, user: req.userId });
    if (!task) return res.status(404).json({ error: 'Task not found.' });

    await clearTaskCache(req.userId);
    return res.json({ message: 'Task deleted successfully.', deletedTask: task });
  } catch (error) {
    next(error);
  }
});

app.use((error, req, res, next) => {
  console.error(error);
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid input.' });
  }
  return res.status(500).json({ error: 'Internal server error.' });
});

async function startServer() {
  try {
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
      throw new Error('JWT_SECRET must be set and contain at least 32 characters.');
    }
    await connectDatabase();
    await connectRedis();
    app.listen(PORT, () => {
      console.log('Task Manager API is running on port ' + PORT);
    });
  } catch (error) {
    console.error('Could not start the application:', error.message);
    process.exit(1);
  }
}

if (require.main === module) startServer();
module.exports = app;
