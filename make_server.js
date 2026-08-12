const fs = require('fs');

const serverCode = `const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3080;
const DB_FILE = path.join(__dirname, 'database.json');

let dbData = { users: {}, sessions: {}, dataStores: {} };
if (fs.existsSync(DB_FILE)) {
    try { dbData = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch(e) {}
}
function saveDB() {
    fs.writeFileSync(DB_FILE, JSON.stringify(dbData, null, 2));
}

let sseClients = [];

function broadcastUpdate(project, data) {
    sseClients.forEach(client => {
        if (client.project === project) {
            client.res.write(\`data: \${JSON.stringify(data)}\\n\\n\`);
        }
    });
}

function parseJSONBody(req) {
    return new Promise((resolve) => {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            try { resolve(JSON.parse(body)); } catch(e) { resolve({}); }
        });
    });
}

const server = http.createServer(async (req, res) => {
    const cookies = {};
    const rc = req.headers.cookie;
    rc && rc.split(';').forEach(cookie => {
        const parts = cookie.split('=');
        cookies[parts.shift().trim()] = decodeURI(parts.join('='));
    });
    let sessionToken = cookies.session_token;
    let currentUser = sessionToken ? dbData.sessions[sessionToken] : null;

    if (currentUser && currentUser.name.toLowerCase() === 'pee') {
        currentUser.paid = true;
    }

    if (req.url.startsWith('/api/stream/')) {
        const projName = req.url.split('/')[3];
        res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive'
        });
        res.write('\\n');
        
        const clientObj = { project: projName, res };
        sseClients.push(clientObj);

        req.on('close', () => {
            sseClients = sseClients.filter(c => c !== clientObj);
        });
        return;
    }

    if (req.url === '/api/auth/session') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ authenticated: !!currentUser, user: currentUser }));
        return;
    }

    if (req.url === '/api/auth/signup' && req.method === 'POST') {
        const body = await parseJSONBody(req);
        if (!body.name || !body.password) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: "Name and password required" }));
            return;
        }
        if (dbData.users[body.name]) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: "User already exists. Please login." }));
            return;
        }
        const isPercy = body.name.toLowerCase() === 'pee' || body.name.toLowerCase() === 'percy';
        
        const cleanName = body.name ? body.name.trim().toLowerCase() : 'user';
        const generatedUsername = cleanName.replace(/[^a-z0-9]/g, '_');
        
        const projectSlug = generatedUsername + '_project';

        const newUser = {
            name: body.name,
            username: generatedUsername,
            country: body.country || '',
            password: body.password,
            paid: isPercy ? true : false,
            avatar: body.avatar || '',
            project: projectSlug,
            projects: [projectSlug],
            projectSaved: false,
            apiKey: 'pee_live_' + Math.random().toString(36).substring(2) + Math.random().toString(36).substring(2)
        };
        dbData.users[body.name] = newUser;
        
        const token = Math.random().toString(36).substring(2) + Date.now();
        dbData.sessions[token] = newUser;
        saveDB();

        res.writeHead(200, {
            'Set-Cookie': 'session_token=' + token + '; Path=/',
            'Content-Type': 'application/json'
        });
        res.end(JSON.stringify({ success: true, user: newUser }));
        return;
    }

    if (req.url === '/api/auth/login' && req.method === 'POST') {
        const body = await parseJSONBody(req);
        const user = dbData.users[body.name];
        if (!user || user.password !== body.password) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: "Invalid credentials" }));
            return;
        }
        if (user.name.toLowerCase() === 'pee' || user.name.toLowerCase() === 'percy') {
            user.paid = true;
        }
        const token = Math.random().toString(36).substring(2) + Date.now();
        dbData.sessions[token] = user;
        saveDB();

        res.writeHead(200, {
            'Set-Cookie': 'session_token=' + token + '; Path=/',
            'Content-Type': 'application/json'
        });
        res.end(JSON.stringify({ success: true, user: user }));
        return;
    }

    if (req.url === '/api/auth/logout' && req.method === 'POST') {
        if (sessionToken) delete dbData.sessions[sessionToken];
        saveDB();
        res.writeHead(200, {
            'Set-Cookie': 'session_token=; Path=/; Max-Age=0',
            'Content-Type': 'application/json'
        });
        res.end(JSON.stringify({ success: true }));
        return;
    }

    if (req.url === '/api/auth/pay' && req.method === 'POST' && currentUser) {
        currentUser.paid = true;
        dbData.users[currentUser.name] = currentUser;
        saveDB();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, user: currentUser }));
        return;
    }

    if (req.url === '/api/auth/project' && req.method === 'POST' && currentUser) {
        const body = await parseJSONBody(req);
        if (body.project) {
            const rawProj = body.project.trim();
            const cleanProj = rawProj.toLowerCase().replace(/[^a-z0-9]/g, '_');
            currentUser.project = cleanProj;
            currentUser.projectSaved = true;
            if (!currentUser.projects) currentUser.projects = [currentUser.username + '_project'];
            if (!currentUser.projects.includes(cleanProj)) {
                currentUser.projects.push(cleanProj);
            }
            dbData.users[currentUser.name] = currentUser;
            saveDB();
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, user: currentUser }));
        return;
    }

    if (req.url === '/api/auth/project/delete' && req.method === 'POST' && currentUser) {
        const body = await parseJSONBody(req);
        if (body.project && currentUser.projects) {
            if (currentUser.projects.length <= 1) {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: false, error: "Cannot delete your last remaining project." }));
                return;
            }
            currentUser.projects = currentUser.projects.filter(p => p !== body.project);
            if (currentUser.project === body.project) {
                currentUser.project = currentUser.projects[0];
            }
            dbData.users[currentUser.name] = currentUser;
            saveDB();
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, user: currentUser }));
        return;
    }

    if (req.url === '/api/auth/regenerate-key' && req.method === 'POST' && currentUser) {
        currentUser.apiKey = 'pee_live_' + Math.random().toString(36).substring(2) + Math.random().toString(36).substring(2);
        dbData.users[currentUser.name] = currentUser;
        saveDB();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, user: currentUser }));
        return;
    }

    if (req.url === '/api/auth/update' && req.method === 'POST' && currentUser) {
        const body = await parseJSONBody(req);
        if (body.name) currentUser.name = body.name;
        if (body.avatar !== undefined) currentUser.avatar = body.avatar;
        dbData.users[currentUser.name] = currentUser;
        saveDB();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, user: currentUser }));
        return;
    }

    if (req.url === '/api/auth/delete' && req.method === 'POST' && currentUser) {
        delete dbData.users[currentUser.name];
        if (sessionToken) delete dbData.sessions[sessionToken];
        saveDB();
        res.writeHead(200, {
            'Set-Cookie': 'session_token=; Path=/; Max-Age=0',
            'Content-Type': 'application/json'
        });
        res.end(JSON.stringify({ success: true }));
        return;
    }

    if (req.url.startsWith('/api/v1/')) {
        const projName = req.url.split('/')[3];
        const authHeader = req.headers['authorization'] || '';
        const tokenKey = authHeader.replace('Bearer ', '').trim();

        let valid = currentUser && currentUser.apiKey === tokenKey;
        if (!valid) {
            for (let u in dbData.users) {
                if (dbData.users[u].apiKey === tokenKey) { valid = true; break; }
            }
        }

        if (!projName) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: "Project namespace missing" }));
            return;
        }

        if (!dbData.dataStores[projName]) {
            dbData.dataStores[projName] = [];
        }

        if (req.method === 'GET') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: "success", project: projName, records: dbData.dataStores[projName] }));
            return;
        }

        if (req.method === 'POST') {
            const body = await parseJSONBody(req);
            const newRecord = { id: Date.now(), ...body };
            dbData.dataStores[projName].push(newRecord);
            saveDB();
            
            broadcastUpdate(projName, { status: "success", project: projName, records: dbData.dataStores[projName], latest: newRecord });

            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ status: "success", message: "Record saved successfully", record: newRecord }));
            return;
        }
    }

    const filePath = path.join(__dirname, 'public', req.url === '/' ? 'index.html' : req.url);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath);
        let contentType = 'text/html';
        if (ext === '.js') contentType = 'text/javascript';
        if (ext === '.css') contentType = 'text/css';
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(fs.readFileSync(filePath));
        return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: "Not found" }));
});

server.listen(PORT, '0.0.0.0', () => {
    console.log(\`Pee dev server running at http://localhost:\${PORT}\`);
});`;

fs.writeFileSync("server.js", serverCode);

if (!fs.existsSync("public")) {
    fs.mkdirSync("public");
}

const htmlCode = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Pee dev Studio - Backend Integration</title>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <style>
        :root {
            --bg-color: #030712;
            --card-bg: #111827;
            --border-color: #1e293b;
            --accent-blue: #3b82f6;
            --accent-cyan: #06b6d4;
            --text-main: #f8fafc;
            --text-muted: #94a3b8;
            --danger-color: #ef4444;
            --success-color: #10b981;
        }
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
        body { background: var(--bg-color); color: var(--text-main); height: 100vh; display: flex; flex-direction: column; padding: 12px; overflow: hidden; }
        
        header { width: 100%; display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; border-bottom: 1px solid var(--border-color); padding-bottom: 10px; flex-shrink: 0; background: #0b0f19; z-index: 5000; position: relative; }
        .header-left, .header-right { display: flex; align-items: center; gap: 10px; position: relative; }
        
        .hamburger-btn { background: #1e293b; border: 1px solid var(--border-color); color: var(--text-main); padding: 8px 12px; border-radius: 6px; cursor: pointer; font-size: 14px; }
        .hamburger-btn:hover { border-color: var(--accent-blue); color: var(--accent-blue); }
        .hamburger-btn.locked { opacity: 0.3; cursor: not-allowed; pointer-events: none; }
        
        .logo { font-size: 15px; font-weight: 700; background: linear-gradient(90deg, #60a5fa, #38bdf8); -webkit-background-clip: text; -webkit-text-fill-color: transparent; display: flex; align-items: center; gap: 6px; }
        
        .profile-btn { background: #1e293b; border: 1px solid var(--border-color); color: #60a5fa; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 500; display: none; align-items: center; gap: 6px; cursor: pointer; }
        .profile-avatar-sm { width: 22px; height: 22px; border-radius: 50%; object-fit: cover; background: #0b0f19; display: flex; align-items: center; justify-content: center; font-size: 10px; color: var(--accent-blue); overflow: hidden; }
        
        .profile-dropdown, .dropdown-menu { display: none; position: absolute; top: 45px; background: #0f172a; border: 1px solid var(--border-color); border-radius: 8px; padding: 8px; z-index: 99999; box-shadow: 0 10px 25px rgba(0,0,0,0.9); flex-direction: column; gap: 4px; }
        .profile-dropdown { right: 0; width: 190px; }
        .dropdown-menu { left: 0; width: 270px; max-height: 380px; overflow-y: auto; }
        .profile-dropdown.active, .dropdown-menu.active { display: flex; }
        
        .profile-dropdown-item, .nav-item { display: flex; align-items: center; gap: 8px; padding: 10px; border-radius: 6px; font-size: 12px; color: var(--text-main); cursor: pointer; background: none; border: none; width: 100%; text-align: left; }
        .nav-item { color: var(--text-muted); }
        .profile-dropdown-item:hover, .nav-item:hover, .nav-item.active { background: rgba(59, 130, 246, 0.2); color: #60a5fa; }
        .profile-dropdown-item.danger { color: var(--danger-color); }
        .profile-dropdown-item.danger:hover { background: rgba(239, 68, 68, 0.2); }

        .main-container { flex-grow: 1; display: flex; flex-direction: column; background: var(--card-bg); border: 1px solid var(--border-color); border-radius: 10px; padding: 20px; overflow: hidden; position: relative; box-shadow: 0 10px 30px rgba(0,0,0,0.5); }
        
        .app-view { display: none; flex-direction: column; flex-grow: 1; height: 100%; overflow-y: auto; }
        .app-view.active { display: flex; }

        .welcome-center { max-width: 420px; margin: auto; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 14px; width: 100%; padding: 20px; }
        .welcome-center h1 { font-size: 22px; font-weight: 700; color: var(--text-main); }
        .welcome-center p { font-size: 13px; color: var(--text-muted); line-height: 1.6; }

        .auth-form { display: flex; flex-direction: column; gap: 12px; width: 100%; text-align: left; }
        .form-group { display: flex; flex-direction: column; gap: 6px; width: 100%; }
        .form-label { font-size: 11px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.5px; }
        .form-control { width: 100%; background: #030712; border: 1px solid var(--border-color); padding: 10px 12px; border-radius: 8px; color: var(--text-main); font-size: 13px; outline: none; transition: border-color 0.2s; }
        .form-control:focus { border-color: var(--accent-blue); }
        select.form-control option { background: #030712; color: var(--text-main); }

        .avatar-upload-box { display: flex; flex-direction: column; align-items: center; gap: 8px; margin-bottom: 4px; }
        .avatar-circle { width: 64px; height: 64px; border-radius: 50%; border: 2px dashed var(--accent-blue); background: #030712; display: flex; align-items: center; justify-content: center; color: var(--accent-blue); font-size: 20px; cursor: pointer; overflow: hidden; position: relative; }
        .avatar-circle img { width: 100%; height: 100%; object-fit: cover; }

        .panel-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; border-bottom: 1px solid var(--border-color); padding-bottom: 12px; flex-shrink: 0; }
        .panel-header h2 { font-size: 15px; font-weight: 600; color: var(--text-main); display: flex; align-items: center; gap: 10px; }

        .btn { background: linear-gradient(135deg, var(--accent-blue), var(--accent-cyan)); color: #fff; border: none; padding: 10px 16px; font-size: 13px; font-weight: 600; border-radius: 8px; cursor: pointer; width: 100%; text-align: center; transition: opacity 0.2s; }
        .btn:hover { opacity: 0.9; }
        .btn-secondary { background: transparent; color: var(--text-main); border: 1px solid var(--border-color); }
        .btn-secondary:hover { background: rgba(59, 130, 246, 0.15); border-color: var(--accent-blue); }

        .code-box { background: #030712; border: 1px solid var(--border-color); border-radius: 8px; padding: 12px; font-family: monospace; font-size: 12px; color: #38bdf8; overflow: auto; white-space: pre-wrap; line-height: 1.5; }
        .link-text { color: var(--accent-blue); cursor: pointer; font-size: 12px; text-decoration: underline; background: none; border: none; padding: 0; text-align: center; }
        .link-text:hover { color: var(--accent-cyan); }

        .project-item { display: flex; justify-content: space-between; align-items: center; padding: 8px 10px; background: #0b0f19; border: 1px solid var(--border-color); border-radius: 6px; margin-top: 4px; font-size: 12px; }
        .project-del { background: none; border: none; color: var(--danger-color); cursor: pointer; padding: 4px; }
    </style>
</head>
<body>

    <header>
        <div class="header-left">
            <button id="hamburgerBtn" class="hamburger-btn locked" onclick="toggleDropdown(event)"><i class="fa-solid fa-bars"></i></button>
            <div class="logo"><i class="fa-solid fa-cube" style="color: var(--accent-blue);"></i> Pee dev Studio</div>
            
            <div id="dropdownMenu" class="dropdown-menu" onclick="event.stopPropagation()">
                <div style="font-size:10px; text-transform:uppercase; color:var(--text-muted); padding:4px 8px; font-weight:700;">Navigation</div>
                <div class="nav-item active" onclick="switchAppView('getApi', this)"><i class="fa-solid fa-code"></i> Live REST Endpoint Generator</div>
                <div class="nav-item" onclick="switchAppView('tester', this)"><i class="fa-solid fa-terminal"></i> Live API Playground & Database</div>
                
                <div style="font-size:10px; text-transform:uppercase; color:var(--text-muted); padding:10px 8px 4px 8px; font-weight:700; border-top:1px solid var(--border-color); margin-top:4px;">Saved Projects</div>
                <div id="savedProjectsList" style="display: flex; flex-direction: column; gap: 4px;"></div>
            </div>
        </div>

        <div class="header-right">
            <div class="profile-btn" id="headerProfileBtn" onclick="toggleProfileDropdown(event)">
                <div class="profile-avatar-sm" id="headerAvatarContainer"><i class="fa-solid fa-user"></i></div>
                <span id="headerProjLabel">user</span>
            </div>

            <div id="profileDropdown" class="profile-dropdown" onclick="event.stopPropagation()">
                <button class="profile-dropdown-item" onclick="openProfileSettings()"><i class="fa-solid fa-user-pen"></i> Edit Profile</button>
                <button class="profile-dropdown-item" onclick="handleSignOut()"><i class="fa-solid fa-right-from-bracket"></i> Sign Out</button>
                <button class="profile-dropdown-item danger" onclick="handleDeleteAccount()"><i class="fa-solid fa-trash-can"></i> Delete Account</button>
            </div>
        </div>
    </header>

    <div class="main-container">
        <!-- 1. WELCOME VIEW -->
        <div id="viewWelcome" class="app-view active">
            <div class="welcome-center">
                <i class="fa-solid fa-network-wired" style="font-size: 38px; color: var(--accent-blue); margin-bottom: 4px;"></i>
                <h1>Welcome to Pee dev Studio</h1>
                <p>Generate real, working REST APIs backed by persistent server-side JSON storage, WebSockets / SSE, and secure authentication workflows.</p>
                <div style="display: flex; flex-direction: column; gap: 10px; width: 100%; margin-top: 10px;">
                    <button class="btn" onclick="showAuthSubView('signup')">Get Started</button>
                    <button class="link-text" onclick="showAuthSubView('login')">Already have an account? Login</button>
                </div>
            </div>
        </div>

        <!-- 2. SIGNUP VIEW -->
        <div id="viewSignup" class="app-view">
            <div class="welcome-center">
                <h1>Create Account</h1>
                <p>Enter your details. Pee dev automatically provisions your server-backed live API endpoint.</p>
                <form class="auth-form" onsubmit="handleSignup(event)">
                    <div class="avatar-upload-box">
                        <label class="avatar-circle" title="Upload profile picture">
                            <i class="fa-solid fa-camera" id="signupCamIcon"></i>
                            <img id="signupImgPrev" style="display:none;" />
                        </label>
                        <input type="file" id="signupFileInput" accept="image/*" style="display: none;" onchange="previewAvatar(event, 'signupImgPrev', 'signupCamIcon')">
                        <span style="font-size: 11px; color: var(--text-muted);">Profile Picture</span>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Your Name</label>
                        <input type="text" id="signupName" class="form-control" placeholder="e.g. Percy" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Country</label>
                        <select id="signupCountry" class="form-control" required><option value="">Select Country...</option></select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Password</label>
                        <input type="password" id="signupPassword" class="form-control" placeholder="Enter secure password" required>
                    </div>
                    <button type="submit" class="btn" style="margin-top: 4px;">Register & Enter</button>
                    <button type="button" class="link-text" onclick="showAuthSubView('welcome')">Back</button>
                </form>
            </div>
        </div>

        <!-- 3. LOGIN VIEW -->
        <div id="viewLogin" class="app-view">
            <div class="welcome-center">
                <h1>Welcome Back</h1>
                <p>Enter your credentials to unlock your server API environment.</p>
                <form class="auth-form" onsubmit="handleLogin(event)">
                    <div class="form-group">
                        <label class="form-label">Name</label>
                        <input type="text" id="loginName" class="form-control" placeholder="Your name" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Password</label>
                        <input type="password" id="loginPassword" class="form-control" placeholder="Your password" required>
                    </div>
                    <button type="submit" class="btn" style="margin-top: 4px;">Login</button>
                    <button type="button" class="link-text" onclick="showAuthSubView('welcome')">Back</button>
                </form>
            </div>
        </div>

        <!-- 4. PAYMENT VIEW -->
        <div id="viewPayment" class="app-view">
            <div class="welcome-center">
                <h1>Lifetime Ownership Required</h1>
                <p>Complete payment for lifetime ownership to access your dashboard, or use alternative verification.</p>
                <div style="display: flex; flex-direction: column; gap: 14px; width: 100%; margin-top: 10px;">
                    <div id="paypal-container-X89PLHKF9E3JN"></div>
                    <div style="border-top: 1px solid var(--border-color); padding-top: 12px; display: flex; flex-direction: column; gap: 8px;">
                        <input type="text" id="ownershipNameInput" class="form-control" placeholder="Enter ownership credentials...">
                        <button class="btn btn-secondary" onclick="verifyOwnershipCode()">Verify Code</button>
                    </div>
                    <button type="button" class="link-text" onclick="handleSignOut()">Cancel / Logout</button>
                </div>
            </div>
        </div>

        <!-- 5. PROFILE SETTINGS VIEW -->
        <div id="viewProfileSettings" class="app-view">
            <div class="welcome-center">
                <h1>Profile Settings</h1>
                <p>Update your credentials or identity configuration.</p>
                <form class="auth-form" onsubmit="handleProfileUpdate(event)">
                    <div class="avatar-upload-box">
                        <label class="avatar-circle">
                            <i class="fa-solid fa-camera" id="editCamIcon" style="display:none;"></i>
                            <img id="editImgPrev" style="display:block;" />
                        </label>
                        <input type="file" id="editFileInput" accept="image/*" style="display: none;" onchange="previewAvatar(event, 'editImgPrev', 'editCamIcon')">
                        <span style="font-size: 11px; color: var(--text-muted);">Change Avatar</span>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Your Name</label>
                        <input type="text" id="editName" class="form-control" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">Pee Dev Username</label>
                        <input type="text" id="editUsername" class="form-control" disabled style="opacity: 0.6; cursor: not-allowed;">
                    </div>
                    <button type="submit" class="btn" style="margin-top: 4px;">Save Changes</button>
                    <button type="button" class="link-text" onclick="switchAppView('getApi', document.querySelectorAll('.nav-item')[0])">Cancel</button>
                </form>
            </div>
        </div>

        <!-- 6. LIVE REST ENDPOINT SETUP VIEW -->
        <div id="viewGetApi" class="app-view">
            <div class="panel-header">
                <h2><i class="fa-solid fa-code" style="color: var(--accent-blue);"></i> Live REST Endpoint Setup</h2>
            </div>
            <div style="max-width: 440px; display: flex; flex-direction: column; gap: 14px; margin-top: 20px;">
                <div class="form-group">
                    <label class="form-label">Workspace Namespace / Project</label>
                    <input type="text" id="quickProjInput" class="form-control" placeholder="Enter workspace namespace..." value="percy">
                </div>
                <button class="btn" onclick="applySimpleProject()">Save Project</button>
                <button class="btn btn-secondary" onclick="switchToViewApi()"><i class="fa-solid fa-arrow-right"></i> Get Live API Key & Execution Scripts</button>
            </div>
        </div>

        <!-- 7. LIVE PRODUCTION ENDPOINT & SCRIPTS VIEW -->
        <div id="viewViewApi" class="app-view">
            <div class="panel-header">
                <h2><i class="fa-solid fa-key" style="color: var(--accent-blue);"></i> Live Production Endpoint & Scripts</h2>
                <button class="btn btn-secondary" style="width: auto; padding: 6px 12px;" onclick="switchAppView('getApi', document.querySelectorAll('.nav-item')[0])"><i class="fa-solid fa-arrow-left"></i> Back</button>
            </div>
            <div style="display: flex; flex-direction: column; gap: 14px; flex-grow: 1; overflow-y: auto; padding-right: 4px;">
                <div class="form-group">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                        <label class="form-label">Live Secure API Key</label>
                        <button class="link-text" onclick="regenerateApiKey()">Regenerate Key</button>
                    </div>
                    <div style="display: flex; gap: 8px;">
                        <input type="text" id="generatedApiKeyInput" class="form-control" readonly style="font-family: monospace; color: #38bdf8;">
                        <button class="btn btn-secondary" style="width: auto;" onclick="copyApiKey()">Copy</button>
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label">Live Endpoint URL</label>
                    <input type="text" id="liveEndpointUrlInput" class="form-control" readonly style="font-family: monospace; color: #10b981;">
                </div>
                <div class="form-group">
                    <label class="form-label">Real Fetch GET Script</label>
                    <div id="getScriptBox" class="code-box" style="max-height: 90px;"></div>
                </div>
                <div class="form-group">
                    <label class="form-label">Real Fetch POST Script</label>
                    <div id="postScriptBox" class="code-box" style="max-height: 90px;"></div>
                </div>
            </div>
        </div>

        <!-- 8. API PLAYGROUND VIEW -->
        <div id="viewTester" class="app-view">
            <div class="panel-header">
                <h2><i class="fa-solid fa-terminal" style="color: var(--accent-blue);"></i> Live API & Database Playground</h2>
                <div style="display: flex; gap: 8px;">
                    <button class="btn" style="width: auto; padding: 6px 12px;" onclick="executeLiveTest()"><i class="fa-solid fa-play"></i> Send Live Request</button>
                </div>
            </div>
            <div style="display: flex; flex-direction: column; gap: 12px; flex-grow: 1; overflow-y: auto;">
                <div style="display: flex; gap: 8px;">
                    <select id="testMethodSelect" class="form-control" style="width: 110px;"><option value="GET">GET</option><option value="POST">POST</option></select>
                    <input type="text" id="testPayloadInput" class="form-control" value='{"item": "Sample Record", "value": 100}'>
                </div>
                <div class="form-group" style="flex-grow: 1; display: flex; flex-direction: column;">
                    <label class="form-label">Server Response Output Console (Live SSE Stream Active)</label>
                    <div id="testOutputBox" class="code-box" style="flex-grow: 1; min-height: 180px;">// Ready for server API request testing... Click "Send Live Request" above.</div>
                </div>
            </div>
        </div>
    </div>

    <!-- PayPal SDK Script -->
    <script src="https://www.paypal.com/sdk/js?client-id=BAAqHELdBpTopZAqAENijboETBuRbt3tl2FaFVMIGm0Uy3e0KX6fYgPjnBpbc1pe7c20pHipia4r7-atkM&components=hosted-buttons&disable-funding=venmo&currency=USD"></script>

    <script>
        let currentUser = null;
        let currentProject = 'percy';
        let tempAvatarBase64 = '';
        let eventSource = null;
        const countriesList = [
            "Afghanistan", "Cameroon", "Canada", "France", "Germany", "Ghana", "India", "Nigeria", "South Africa", "United Kingdom", "United States"
        ];

        window.addEventListener('DOMContentLoaded', async () => {
            const select = document.getElementById('signupCountry');
            countriesList.forEach(c => {
                const opt = document.createElement('option');
                opt.value = c;
                opt.textContent = c;
                select.appendChild(opt);
            });

            document.querySelector('.avatar-circle').addEventListener('click', () => document.getElementById('signupFileInput').click());
            document.querySelectorAll('.avatar-circle')[1].addEventListener('click', () => document.getElementById('editFileInput').click());

            window.addEventListener('click', () => {
                document.getElementById('dropdownMenu').classList.remove('active');
                document.getElementById('profileDropdown').classList.remove('active');
            });

            await checkServerSession();

            if (typeof paypal !== 'undefined' && document.getElementById("paypal-container-X89PLHKF9E3JN")) {
                try {
                    paypal.HostedButtons({
                        hostedButtonId: "X89PLHKF9E3JN",
                        onApprove: function(data, actions) {
                            handlePaymentSuccess();
                        }
                    }).render("#paypal-container-X89PLHKF9E3JN");
                } catch(e) { console.error('PayPal error:', e); }
            }
        });

        async function checkServerSession() {
            try {
                const res = await fetch('/api/auth/session');
                const data = await res.json();
                if (data.authenticated && data.user) {
                    currentUser = data.user;
                    currentProject = currentUser.project || 'percy';
                    setupSSE(currentProject);
                    loadUserDataUI();
                } else {
                    currentUser = null;
                    loadUserDataUI();
                }
            } catch(e) {
                console.error('Session check failed:', e);
            }
        }

        function setupSSE(projectName) {
            if (eventSource) eventSource.close();
            eventSource = new EventSource('/api/stream/' + projectName);
            eventSource.onmessage = function(event) {
                try {
                    const data = JSON.parse(event.data);
                    const consoleBox = document.getElementById('testOutputBox');
                    consoleBox.innerText = '[Real-time SSE Broadcast Update Received]\\n' + JSON.stringify(data, null, 2);
                } catch(e) {}
            };
        }

        function loadUserDataUI() {
            const profileBtn = document.getElementById('headerProfileBtn');
            const hamburgerBtn = document.getElementById('hamburgerBtn');

            if (currentUser) {
                currentProject = currentUser.project || 'percy';
                if (!currentUser.paid) {
                    showAppView('viewPayment');
                    profileBtn.style.display = 'none';
                    hamburgerBtn.classList.add('locked');
                    hamburgerBtn.setAttribute('disabled', 'true');
                    return;
                }

                document.getElementById('headerProjLabel').innerText = currentUser.username || currentUser.name;
                document.getElementById('quickProjInput').value = currentProject;
                if (currentUser.avatar) {
                    document.getElementById('headerAvatarContainer').innerHTML = '<img src="' + currentUser.avatar + '" style="width:100%; height:100%; object-fit:cover; border-radius:50%;" />';
                }
                profileBtn.style.display = 'flex';
                hamburgerBtn.classList.remove('locked');
                hamburgerBtn.removeAttribute('disabled');
                renderSavedProjectsList();
                updateScripts();
                switchAppView('getApi', document.querySelectorAll('.nav-item')[0]);
            } else {
                profileBtn.style.display = 'none';
                hamburgerBtn.classList.add('locked');
                hamburgerBtn.setAttribute('disabled', 'true');
                showAppView('viewWelcome');
            }
        }

        function renderSavedProjectsList() {
            const container = document.getElementById('savedProjectsList');
            container.innerHTML = '';
            if (!currentUser || !currentUser.projects) return;

            currentUser.projects.forEach(proj => {
                const item = document.createElement('div');
                item.className = 'project-item';
                item.innerHTML = '<span style="cursor:pointer; flex-grow:1; color:' + (proj === currentProject ? '#60a5fa' : 'var(--text-main)') + ';"><i class="fa-solid fa-folder" style="margin-right:4px;"></i> ' + proj + '</span><button class="project-del" onclick="deleteProject(\'' + proj + '\')"><i class="fa-solid fa-trash"></i></button>';
                item.firstChild.onclick = async () => {
                    currentProject = proj;
                    await fetch('/api/auth/project', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ project: currentProject })
                    });
                    document.getElementById('quickProjInput').value = currentProject;
                    setupSSE(currentProject);
                    updateScripts();
                    switchAppView('getApi', document.querySelectorAll('.nav-item')[0]);
                };
                container.appendChild(item);
            });
        }

        async function deleteProject(projName) {
            if (currentUser.projects.length <= 1) {
                alert('You must keep at least one project.');
                return;
            }
            if (confirm('Delete project "' + projName + '"?')) {
                const res = await fetch('/api/auth/project/delete', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ project: projName })
                });
                const data = await res.json();
                if (data.success) {
                    currentUser = data.user;
                    currentProject = currentUser.project;
                    setupSSE(currentProject);
                    updateScripts();
                    renderSavedProjectsList();
                } else {
                    alert(data.error);
                }
            }
        }

        function previewAvatar(event, imgId, iconId) {
            const file = event.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = e => {
                    tempAvatarBase64 = e.target.result;
                    const imgEl = document.getElementById(imgId);
                    imgEl.src = tempAvatarBase64;
                    imgEl.style.display = 'block';
                    document.getElementById(iconId).style.display = 'none';
                };
                reader.readAsDataURL(file);
            }
        }

        async function handleSignup(e) {
            e.preventDefault();
            const name = document.getElementById('signupName').value.trim();
            const password = document.getElementById('signupPassword').value.trim();
            const country = document.getElementById('signupCountry').value;

            const res = await fetch('/api/auth/signup', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, password, country, avatar: tempAvatarBase64 })
            });
            const data = await res.json();
            if (data.success) {
                currentUser = data.user;
                setupSSE(currentUser.project);
                loadUserDataUI();
            } else {
                alert(data.error);
            }
        }

        async function handleLogin(e) {
            e.preventDefault();
            const name = document.getElementById('loginName').value.trim();
            const password = document.getElementById('loginPassword').value.trim();

            const res = await fetch('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, password })
            });
            const data = await res.json();
            if (data.success) {
                currentUser = data.user;
                setupSSE(currentUser.project);
                loadUserDataUI();
            } else {
                alert(data.error);
            }
        }

        async function handleProfileUpdate(e) {
            e.preventDefault();
            const name = document.getElementById('editName').value.trim();
            const res = await fetch('/api/auth/update', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, avatar: tempAvatarBase64 || currentUser.avatar })
            });
            const data = await res.json();
            if (data.success) {
                currentUser = data.user;
                loadUserDataUI();
                alert('Profile updated successfully!');
                switchAppView('getApi', document.querySelectorAll('.nav-item')[0]);
            }
        }

        async function verifyOwnershipCode() {
            if (document.getElementById('ownershipNameInput').value.trim() === "Percy-Edwin") {
                const res = await fetch('/api/auth/pay', { method: 'POST' });
                const data = await res.json();
                if (data.success) {
                    currentUser = data.user;
                    loadUserDataUI();
                    switchAppView('getApi', document.querySelectorAll('.nav-item')[0]);
                }
            } else {
                alert('Invalid credentials.');
            }
        }

        async function handlePaymentSuccess() {
            const res = await fetch('/api/auth/pay', { method: 'POST' });
            const data = await res.json();
            if (data.success) {
                currentUser = data.user;
                loadUserDataUI();
                switchAppView('getApi', document.querySelectorAll('.nav-item')[0]);
                alert('Payment successful! Lifetime ownership unlocked.');
            }
        }

        async function handleSignOut() {
            await fetch('/api/auth/logout', { method: 'POST' });
            currentUser = null;
            if (eventSource) eventSource.close();
            loadUserDataUI();
            showAppView('viewWelcome');
        }

        async function handleDeleteAccount() {
            if (confirm('Delete your Pee dev account? This action cannot be undone.')) {
                await fetch('/api/auth/delete', { method: 'POST' });
                currentUser = null;
                if (eventSource) eventSource.close();
                loadUserDataUI();
                showAppView('viewWelcome');
            }
        }

        function openProfileSettings() {
            document.getElementById('editName').value = currentUser.name || '';
            document.getElementById('editUsername').value = currentUser.username || '';
            if (currentUser.avatar) {
                document.getElementById('editImgPrev').src = currentUser.avatar;
                document.getElementById('editImgPrev').style.display = 'block';
                document.getElementById('editCamIcon').style.display = 'none';
            }
            showAppView('viewProfileSettings');
        }

        function switchToViewApi() {
            applySimpleProject();
            switchAppView('viewApi', null);
        }

        async function applySimpleProject() {
            const val = document.getElementById('quickProjInput').value.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
            if (val) {
                currentProject = val;
                const res = await fetch('/api/auth/project', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ project: currentProject })
                });
                const data = await res.json();
                if (data.success) {
                    currentUser = data.user;
                    setupSSE(currentProject);
                    renderSavedProjectsList();
                    updateScripts();
                }
            }
        }

        function updateScripts() {
            const key = currentUser ? currentUser.apiKey : 'demo_key';
            const url = window.location.origin + '/api/v1/' + currentProject;
            document.getElementById('generatedApiKeyInput').value = key;
            document.getElementById('liveEndpointUrlInput').value = url;
            document.getElementById('getScriptBox').innerText = 'fetch("' + url + '", {\n    headers: { "Authorization": "Bearer ' + key + '" }\n}).then(r => r.json()).then(console.log);';
            document.getElementById('postScriptBox').innerText = 'fetch("' + url + '", {\n    method: "POST",\n    headers: {\n        "Content-Type": "application/json",\n        "Authorization": "Bearer ' + key + '"\n    },\n    body: JSON.stringify({ data: "test" })\n}).then(r => r.json()).then(console.log);';
        }

        async function executeLiveTest() {
            const method = document.getElementById('testMethodSelect').value;
            const endpoint = window.location.origin + '/api/v1/' + currentProject;
            document.getElementById('testOutputBox').innerText = '[Executing server ' + method + ' request...]';
            try {
                const res = await fetch(endpoint, {
                    method,
                    headers: { 'Authorization': 'Bearer ' + (currentUser ? currentUser.apiKey : ''), 'Content-Type': 'application/json' },
                    body: method === 'POST' ? document.getElementById('testPayloadInput').value : undefined
                });
                const json = await res.json();
                document.getElementById('testOutputBox').innerText = '[Response Status ' + res.status + ']\n' + JSON.stringify(json, null, 2);
            } catch(e) {
                document.getElementById('testOutputBox').innerText = '[Error]: ' + e.message;
            }
        }

        async function regenerateApiKey() {
            const res = await fetch('/api/auth/regenerate-key', { method: 'POST' });
            const data = await res.json();
            if (data.success) {
                currentUser = data.user;
                updateScripts();
                alert('API key regenerated successfully on server!');
            }
        }

        function copyApiKey() {
            navigator.clipboard.writeText(document.getElementById('generatedApiKeyInput').value);
            alert('API key copied to clipboard!');
        }

        function switchAppView(viewName, navEl) {
            if (currentUser && !currentUser.paid && viewName !== 'payment') {
                showAppView('viewPayment');
                return;
            }

            const viewMap = {
                'welcome': 'viewWelcome',
                'signup': 'viewSignup',
                'login': 'viewLogin',
                'payment': 'viewPayment',
                'profileSettings': 'viewProfileSettings',
                'getApi': 'viewGetApi',
                'viewApi': 'viewViewApi',
                'tester': 'viewTester'
            };

            document.querySelectorAll('.app-view').forEach(el => el.classList.remove('active'));
            document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));

            const targetId = viewMap[viewName];
            if (targetId) {
                document.getElementById(targetId).classList.add('active');
            }
            if (navEl) {
                navEl.classList.add('active');
            }

            document.getElementById('dropdownMenu').classList.remove('active');
            document.getElementById('profileDropdown').classList.remove('active');
        }

        function showAppView(viewId) {
            document.querySelectorAll('.app-view').forEach(el => el.classList.remove('active'));
            document.getElementById(viewId).classList.add('active');
        }

        function showAuthSubView(type) {
            if (type === 'signup') showAppView('viewSignup');
            else if (type === 'login') showAppView('viewLogin');
            else showAppView('viewWelcome');
        }

        function toggleDropdown(e) {
            e.stopPropagation();
            document.getElementById('profileDropdown').classList.remove('active');
            document.getElementById('dropdownMenu').classList.toggle('active');
        }

        function toggleProfileDropdown(e) {
            e.stopPropagation();
            document.getElementById('dropdownMenu').classList.remove('active');
            document.getElementById('profileDropdown').classList.toggle('active');
        }
    </script>
</body>
</html>`;

fs.writeFileSync("public/index.html", htmlCode);
console.log("Successfully generated Pee dev server and UI files with full backend integration!");
