const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(express.json());

const DATA_FILE = path.join(__dirname, 'data.json');

// Helper to read data safely
function readData() {
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify({ users: [], records: [] }, null, 2));
  }
  const fileData = fs.readFileSync(DATA_FILE, 'utf8');
  return JSON.parse(fileData);
}

// Helper to write data safely
function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// Simple Bearer Token Middleware for Multi-tenancy / Security
const authenticate = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  // Set your default or environment-managed master token here
  const MASTER_TOKEN = process.env.API_KEY || 'peev-secret-token';

  if (!token || token !== MASTER_TOKEN) {
    return res.status(401).json({ error: 'Unauthorized: Invalid or missing Bearer token' });
  }
  next();
};

// Root route
app.get('/', (req, res) => {
  res.json({ status: 'Pee dev BaaS is online and running successfully!' });
});

// Generic CRUD endpoints example
app.get('/api/data', authenticate, (req, res) => {
  const data = readData();
  res.json(data);
});

app.post('/api/data', authenticate, (req, res) => {
  const data = readData();
  const newEntry = req.body;
  
  // Example: pushing to a generic records array
  data.records = data.records || [];
  data.records.push({ id: Date.now(), ...newEntry });
  
  writeData(data);
  res.status(201).json({ message: 'Saved successfully', records: data.records });
});

// Railway requires dynamic port binding via process.env.PORT
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Pee dev backend running on port ${PORT}`);
});

