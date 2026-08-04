const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname)));

let ordersStore = [];
let apiKeysDB = { "Percy": "peebaz_live_DEMO_KEY" };

app.post('/api/generate-key', (req, res) => {
    const { name } = req.body;
    const key = "peebaz_" + Math.random().toString(36).substring(2, 10) + "_" + Date.now();
    if (name) {
        apiKeysDB[name] = key;
    }
    res.json({ success: true, apiKey: key });
});

app.get('/api/v1/data', (req, res) => {
    res.json({ success: true, orders: ordersStore });
});

app.post('/api/v1/data', (req, res) => {
    const newOrder = {
        id: "ORD-" + Math.floor(1000 + Math.random() * 9000),
        timestamp: new Date().toISOString(),
        data: req.body
    };
    ordersStore.unshift(newOrder);
    res.json({ success: true, received: true, orderId: newOrder.id });
});

app.post('/inject', (req, res) => {
    const { mainHtml, projectName } = req.body;

    if (!mainHtml) {
        return res.status(400).json({ success: false, error: "No HTML source provided." });
    }

    const sanitizedProjectName = (projectName || "default-project").replace(/[^a-zA-Z0-9-_]/g, '_');
    const projectDir = path.join(__dirname, 'projects', sanitizedProjectName);

    if (!fs.existsSync(projectDir)) {
        fs.mkdirSync(projectDir, { recursive: true });
    }

    const targetFilePath = path.join(projectDir, 'index.html');
    fs.writeFileSync(targetFilePath, mainHtml, 'utf8');

    res.json({
        success: true,
        message: "Code successfully split and stored on server.",
        path: `/projects/${sanitizedProjectName}/index.html`,
        timestamp: new Date().toISOString()
    });
});

app.listen(PORT, () => {
    console.log(`Peebaz server running live on port ${PORT}`);
});
