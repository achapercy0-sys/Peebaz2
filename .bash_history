            } else if (view === 'login') {
                document.getElementById("login-screen").style.display = "flex";
            } else if (view === 'forgot') {
                document.getElementById("forgot-screen").style.display = "flex";
            } else if (view === 'auth') {
                document.getElementById("auth-screen").style.display = "flex";
            }
        }

        function previewImage(event) {
            const reader = new FileReader();
            reader.onload = function() {
                const output = document.getElementById('preview-img');
                output.src = reader.result;
                output.style.display = 'block';
                userData.avatar = reader.result;
            };
            if(event.target.files[0]) { reader.readAsDataURL(event.target.files[0]); }
        }

        function updateProfilePicture(event) {
            const reader = new FileReader();
            reader.onload = function() {
                userData.avatar = reader.result;
                localStorage.setItem("peebaz_user_data", JSON.stringify(userData));
                document.getElementById("modal-avatar").src = userData.avatar;
                document.getElementById("header-avatar-img").src = userData.avatar;
            };
            if(event.target.files[0]) { reader.readAsDataURL(event.target.files[0]); }
        }

        function handleSignIn(e) {
            e.preventDefault();
            userData.name = document.getElementById("signin-name").value.trim();
            userData.country = document.getElementById("signin-country").value;
            userData.pin = document.getElementById("signin-pin").value.trim();
            if(!userData.country) { alert("Please select a country."); return; }
            if(!userData.avatar) userData.avatar = "https://via.placeholder.com/150";
            localStorage.setItem("peebaz_user_data", JSON.stringify(userData));
            switchView('auth');
        }

        function handleLogin(e) {
            e.preventDefault();
            const inputPin = document.getElementById("login-pin").value.trim();
            const savedUser = JSON.parse(localStorage.getItem("peebaz_user_data") || "{}");
            if (inputPin === savedUser.pin) {
                userData = savedUser;
                sessionStorage.setItem("peebaz_auth", "active");
                showDashboard();
            } else {
                alert("Incorrect 4-digit password.");
            }
        }

        function handleResetPassword(e) {
            e.preventDefault();
            const resetName = document.getElementById("reset-name").value.trim();
            const resetCountry = document.getElementById("reset-country").value;
            const newPin = document.getElementById("reset-new-pin").value.trim();
            const savedUser = JSON.parse(localStorage.getItem("peebaz_user_data") || "{}");
            if (resetName === savedUser.name && resetCountry === savedUser.country) {
                savedUser.pin = newPin;
                localStorage.setItem("peebaz_user_data", JSON.stringify(savedUser));
                alert("Password successfully reset!");
                switchView('login');
            } else {
                alert("Verification failed: Exact name and country do not match.");
            }
        }

        function ownerBypass() {
            const inputVal = document.getElementById("bypass-name-input").value.trim();
            if (inputVal.toLowerCase() !== OWNER_KEY.toLowerCase()) {
                alert("Access Denied: Invalid owner credentials.");
                return;
            }
            sessionStorage.setItem("peebaz_auth", "active");
            showDashboard();
        }

        function showDashboard() {
            document.getElementById("signin-screen").style.display = "none";
            document.getElementById("login-screen").style.display = "none";
            document.getElementById("forgot-screen").style.display = "none";
            document.getElementById("auth-screen").style.display = "none";
            document.getElementById("injector-page-screen").style.display = "none";
            document.getElementById("dashboard-screen").style.display = "block";
            
            const avatarImg = userData.avatar || "https://via.placeholder.com/150";
            document.getElementById("header-avatar-img").src = avatarImg;
            document.getElementById("profile-trigger").style.display = "block";
        }

        function handleLogout() {
            sessionStorage.clear();
            window.location.reload();
        }

        function toggleDropdown(event) {
            event.stopPropagation();
            const dropdown = document.getElementById("profile-dropdown");
            dropdown.style.display = dropdown.style.display === "block" ? "none" : "block";
        }

        function closeDropdown() {
            document.getElementById("profile-dropdown").style.display = "none";
        }

        function toggleNavDropdown(event) {
            event.stopPropagation();
            const dropdown = document.getElementById("nav-dropdown");
            dropdown.style.display = dropdown.style.display === "block" ? "none" : "block";
        }

        function closeNavDropdown() {
            document.getElementById("nav-dropdown").style.display = "none";
        }

        window.onclick = function(event) {
            if (!event.target.closest('#profile-trigger') && !event.target.closest('#profile-dropdown')) {
                closeDropdown();
            }
            if (!event.target.closest('.menu-trigger-container')) {
                closeNavDropdown();
            }
            if (!event.target.closest('.country-dropdown-container')) {
                closeAllCountryDropdowns();
            }
        };

        function openProfileModal() {
            document.getElementById("modal-avatar").src = userData.avatar || "https://via.placeholder.com/150";
            document.getElementById("modal-name").innerText = userData.name || "User";
            document.getElementById("modal-country").innerText = "Country: " + (userData.country || "Not specified");
            document.getElementById("profile-modal").style.display = "flex";
        }

        function closeProfileModal() { document.getElementById("profile-modal").style.display = "none"; }

        function copySpecificText(elementId, btnElement) {
            const textToCopy = document.getElementById(elementId).innerText || document.getElementById(elementId).value;
            navigator.clipboard.writeText(textToCopy).then(() => {
                const originalText = btnElement.innerText;
                btnElement.innerText = "Copied!";
                btnElement.style.background = "#3b82f6";
                btnElement.style.color = "white";
                setTimeout(() => {
                    btnElement.innerText = originalText;
                    btnElement.style.background = "";
                    btnElement.style.color = "";
                }, 2000);
            });
        }

        function getAllProjectsKeys() {
            return JSON.parse(localStorage.getItem('peebaz_projects_keys') || '{}');
        }

        function saveProjectKey(projectName, apiKey, postScript, getScript) {
            let projects = getAllProjectsKeys();
            projects[projectName] = {
                apiKey: apiKey,
                postScript: postScript,
                getScript: getScript,
                createdAt: new Date().toLocaleString()
            };
            localStorage.setItem('peebaz_projects_keys', JSON.stringify(projects));
            populateProjectDropdowns();
        }

        function deleteProjectKey(projectName) {
            if (confirm(`Are you sure you want to delete project "${projectName}"?`)) {
                let projects = getAllProjectsKeys();
                delete projects[projectName];
                localStorage.setItem('peebaz_projects_keys', JSON.stringify(projects));
                populateProjectDropdowns();
                openSavedKeysModal();
            }
        }

        function populateProjectDropdowns() {
            let projects = getAllProjectsKeys();
            let selectEl = document.getElementById("injector-project-select");
            if (!selectEl) return;
            selectEl.innerHTML = '<option value="">-- Choose Project --</option>';
            for (let proj in projects) {
                let opt = document.createElement('option');
                opt.value = proj;
                opt.innerText = proj;
                selectEl.appendChild(opt);
            }
        }

        function updateActiveProjectToken(projectName) {
            if (!projectName) {
                document.getElementById("injector-api-key").value = "";
                return;
            }
            let projects = getAllProjectsKeys();
            if (projects[projectName]) {
                document.getElementById("injector-api-key").value = projects[projectName].apiKey;
            }
        }

        function openProjectPromptModal() {
            const modal = document.getElementById("action-modal");
            const title = document.getElementById("modal-title");
            const desc = document.getElementById("modal-desc");
            const body = document.getElementById("modal-body");
            
            modal.style.display = "flex";
            title.innerText = "Generate Project API Key";
            desc.innerText = "Enter a unique project name to generate and store its unique API key and integration scripts:";
            
            body.innerHTML = `
                <div class="form-group" style="text-align: left;">
                    <label>Project Name</label>
                    <input type="text" id="prompt-project-name" placeholder="e.g. store-app, delivery-web" style="width: 100%; padding:0.75rem; background:var(--bg-primary); border:1px solid var(--border-color); border-radius:6px; color:white; font-size:0.95rem; margin-bottom:1rem;">
                </div>
                <button class="btn btn-primary" onclick="generateProjectApiKey()">Generate Unique API Key</button>
            `;
        }

        function generateProjectApiKey() {
            let projectName = document.getElementById("prompt-project-name").value.trim();
            if (!projectName) {
                alert("Please enter a valid project name.");
                return;
            }

            let projects = getAllProjectsKeys();
            if (projects[projectName]) {
                alert("A key for this project already exists. You can view it under 'Saved Keys'.");
                renderApiKeyBox(document.getElementById("modal-body"), projectName, projects[projectName].apiKey, projects[projectName].postScript, projects[projectName].getScript);
                return;
            }

            const randomPart1 = Math.random().toString(36).substring(2, 15);
            const randomPart2 = Math.random().toString(36).substring(2, 15);
            const timestampHex = Date.now().toString(16);
            let newApiKey = `peebaz_live_${timestampHex}_${randomPart1}_${randomPart2}_sec`;

            const origin = window.location.origin;
            let postScriptContent = `<script>\n  async function peebazSendUniversal(orderPayload) {\n    const endpoint = '${origin}/api/v1/data';\n    const apiKey = '${newApiKey}';\n    try {\n      const response = await fetch(endpoint, {\n        method: 'POST',\n        headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },\n        body: JSON.stringify(orderPayload)\n      });\n      const result = await response.json();\n      return result;\n    } catch (err) {\n      let queue = JSON.parse(localStorage.getItem('peebaz_offline_queue_${projectName}') || '[]');\n      queue.push(orderPayload);\n      localStorage.setItem('peebaz_offline_queue_${projectName}', JSON.stringify(queue));\n      return { success: false, queued: true };\n    }\n  }\n<\/script>`;

            let getScriptContent = `<script>\n  async function peebazGetUniversal() {\n    const endpoint = '${origin}/api/v1/data';\n    const apiKey = '${newApiKey}';\n    try {\n      const response = await fetch(endpoint, {\n        method: 'GET',\n        headers: { 'x-api-key': apiKey }\n      });\n      return await response.json();\n    } catch (err) {\n      return { success: false, orders: [] };\n    }\n  }\n<\/script>`;

            saveProjectKey(projectName, newApiKey, postScriptContent, getScriptContent);

            const title = document.getElementById("modal-title");
            const desc = document.getElementById("modal-desc");
            const body = document.getElementById("modal-body");

            title.innerText = "Unique API Key Generated Successfully";
            desc.innerText = `Project: ${projectName}`;
            renderApiKeyBox(body, projectName, newApiKey, postScriptContent, getScriptContent);
        }

        function renderApiKeyBox(bodyContainer, projectName, apiKey, postScript, getScript) {
            let uniqueId = Math.random().toString(36).substring(7);
            bodyContainer.innerHTML = `
                <label style="font-size:0.75rem; color:var(--text-muted); text-align: left; display: block;">Project: <strong>${projectName}</strong></label>
                <div class="code-box-wrapper" style="text-align: left;">
                    <div id="box-apikey-${uniqueId}" class="code-box">${apiKey}</div>
                    <button class="copy-btn-inner" onclick="copySpecificText('box-apikey-${uniqueId}', this)">Copy</button>
                </div>
                
                <label style="font-size:0.75rem; color:var(--text-muted); text-align: left; display: block;">1. Universal POST Script (Auto-queues if offline):</label>
                <div class="code-box-wrapper" style="text-align: left;">
                    <div id="box-post-${uniqueId}" class="code-box">${postScript.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>
                    <button class="copy-btn-inner" onclick="copySpecificText('box-post-${uniqueId}', this)">Copy</button>
                </div>

                <label style="font-size:0.75rem; color:var(--text-muted); text-align: left; display: block;">2. Universal GET Script:</label>
                <div class="code-box-wrapper" style="text-align: left;">
                    <div id="box-get-${uniqueId}" class="code-box">${getScript.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>
                    <button class="copy-btn-inner" onclick="copySpecificText('box-get-${uniqueId}', this)">Copy</button>
                </div>
            `;
        }

        function openSavedKeysModal() {
            const modal = document.getElementById("action-modal");
            const title = document.getElementById("modal-title");
            const desc = document.getElementById("modal-desc");
            const body = document.getElementById("modal-body");
            
            modal.style.display = "flex";
            title.innerText = "Saved Keys & Project Scripts";
            desc.innerText = "Here are all your saved project API keys and unique POST/GET integration scripts:";

            let projects = getAllProjectsKeys();
            let keysKeys = Object.keys(projects);

            if (keysKeys.length === 0) {
                body.innerHTML = `<div class="code-box-wrapper"><div class="code-box" style="color: var(--text-muted);">No saved project keys found yet. Create a project key from the dashboard.</div></div>`;
                return;
            }

            let containerHtml = "";
            keysKeys.forEach((projName, idx) => {
                let data = projects[projName];
                let origin = window.location.origin;
                
                let savedGetScript = data.getScript || `<script>\n  async function peebazGetUniversal() {\n    try {\n      const response = await fetch('${origin}/api/v1/data', {\n        method: 'GET',\n        headers: { 'x-api-key': '${data.apiKey}' }\n      });\n      return await response.json();\n    } catch (err) {\n      return { success: false, orders: [] };\n    }\n  }\n<\/script>`;

                let savedPostScript = data.postScript || `<script>\n  async function peebazSendUniversal(orderPayload) {\n    try {\n      const response = await fetch('${origin}/api/v1/data', {\n        method: 'POST',\n        headers: { 'Content-Type': 'application/json', 'x-api-key': '${data.apiKey}' },\n        body: JSON.stringify(orderPayload)\n      });\n      return await response.json();\n    } catch (err) {\n      return { success: false };\n    }\n  }\n<\/script>`;

                containerHtml += `
                    <div style="background: var(--bg-primary); border: 1px solid var(--border-color); padding: 1rem; border-radius: 6px; margin-bottom: 1rem; text-align: left;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem;">
                            <span style="color: #60a5fa; font-weight: bold; font-size: 0.95rem; display: flex; align-items: center; gap: 0.5rem;"><i class="fa-solid fa-folder" style="color: #60a5fa;"></i> ${projName}</span>
                            <div style="display: flex; align-items: center; gap: 0.75rem;">
                                <span style="font-size: 0.75rem; color: var(--text-muted);">${data.createdAt}</span>
                                <button class="btn-danger" onclick="deleteProjectKey('${projName}')">Delete Project</button>
                            </div>
                        </div>
                        <label style="font-size: 0.75rem; color: var(--text-muted);">Unique API Key:</label>
                        <div class="code-box-wrapper" style="margin-bottom: 0.5rem;">
                            <div id="saved-key-${idx}" class="code-box">${data.apiKey}</div>
                            <button class="copy-btn-inner" onclick="copySpecificText('saved-key-${idx}', this)">Copy</button>
                        </div>
                        <label style="font-size: 0.75rem; color: var(--text-muted);">POST Script:</label>
                        <div class="code-box-wrapper" style="margin-bottom: 0.5rem;">
                            <div id="saved-post-${idx}" class="code-box">${savedPostScript.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>
                            <button class="copy-btn-inner" onclick="copySpecificText('saved-post-${idx}', this)">Copy</button>
                        </div>
                        <label style="font-size: 0.75rem; color: var(--text-muted);">GET Script:</label>
                        <div class="code-box-wrapper" style="margin-bottom: 0.5rem;">
                            <div id="saved-get-${idx}" class="code-box">${savedGetScript.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>
                            <button class="copy-btn-inner" onclick="copySpecificText('saved-get-${idx}', this)">Copy</button>
                        </div>
                    </div>
                `;
            });

            body.innerHTML = `<div style="max-height: 320px; overflow-y: auto;">${containerHtml}</div>`;
        }

        async function openLiveOrdersModal() {
            const modal = document.getElementById("action-modal");
            const title = document.getElementById("modal-title");
            const desc = document.getElementById("modal-desc");
            const body = document.getElementById("modal-body");
            
            modal.style.display = "flex";
            title.innerText = "Live Synchronization & Orders";
            desc.innerText = "Listening for incoming orders in real-time across your saved projects...";
            
            let projects = getAllProjectsKeys();
            let keysKeys = Object.keys(projects);
            if (keysKeys.length === 0) {
                body.innerHTML = `<div class="code-box-wrapper"><div class="code-box" style="color: var(--text-muted);">No projects found. Please create a project and API key first.</div></div>`;
                return;
            }

            let activeKey = projects[keysKeys[0]].apiKey;

            async function fetchOrders() {
                try {
                    const response = await fetch('/api/v1/data', {
                        method: 'GET',
                        headers: { 'x-api-key': activeKey }
                    });
                    const resData = await response.json();
                    
                    if (resData.success && resData.orders.length > 0) {
                        let ordersHtml = resData.orders.map(o => `
                            <div style="background: var(--bg-primary); padding: 0.75rem; border-radius: 6px; margin-bottom: 0.5rem; border: 1px solid var(--border-color); text-align: left;">
                                <span style="color: #60a5fa; font-weight: bold;">[${o.id}]</span> <span style="font-size: 0.75rem; color: var(--text-muted);">${o.timestamp}</span>
                                <pre style="margin-top: 0.25rem; font-size: 0.8rem; color: white;">${JSON.stringify(o.data, null, 2)}</pre>
                            </div>
                        `).join('');
                        body.innerHTML = `<div style="max-height: 250px; overflow-y: auto;" id="orders-list-container">${ordersHtml}</div>`;
                    } else {
                        body.innerHTML = `<div class="code-box-wrapper"><div class="code-box" style="color: var(--text-muted);">No orders received yet for project "${keysKeys[0]}". Waiting for incoming data...</div></div>`;
                    }
                } catch (err) {
                    body.innerHTML = `<div class="code-box-wrapper"><div class="code-box" style="color: #ef4444;">Server offline or unreachable. Retrying...</div></div>`;
                }
            }

            body.innerHTML = `<div class="code-box-wrapper"><div class="code-box">Connecting to live stream...</div></div>`;
            await fetchOrders();

            if (liveOrdersInterval) clearInterval(liveOrdersInterval);
            liveOrdersInterval = setInterval(fetchOrders, 3000);
        }

        function closeModal() {
            document.getElementById("action-modal").style.display = "none";
            if (liveOrdersInterval) {
                clearInterval(liveOrdersInterval);
                liveOrdersInterval = null;
            }
        }

        function openInjectorPage() {
            document.getElementById("dashboard-screen").style.display = "none";
            document.getElementById("injector-page-screen").style.display = "flex";
            document.getElementById("injector-result-container").style.display = "none";
            document.getElementById("sender-html-input").value = "";
            document.getElementById("receiver-html-input").value = "";
            populateProjectDropdowns();
        }

        async function processInjection(mode) {
            const rawHtml = mode === 'sender' ? document.getElementById("sender-html-input").value.trim() : document.getElementById("receiver-html-input").value.trim();
            const projectName = document.getElementById("injector-project-select").value.trim() || "peebaz-project";
            const apiKeyInput = document.getElementById("injector-api-key").value.trim();
            const origin = window.location.origin;

            if(!rawHtml) { alert(`Please paste HTML code for the ${mode} first.`); return; }
            if(!apiKeyInput) { alert("Please select a project with a valid API key first."); return; }

            let scriptSnippet = "";
            let projects = getAllProjectsKeys();
            let projData = projects[projectName];

            if (mode === 'sender') {
                document.getElementById("output-label").innerText = "Processed Output Code (Sender / POST Mode):";
                if (projData && projData.postScript) {
                    scriptSnippet = "\n" + projData.postScript;
                } else {
                    scriptSnippet = `\n<script>
    const PEEBAZ_CONFIG = { endpoint: '${origin}/api/v1/data', apiKey: '${apiKeyInput}' };

    async function peebazSendOrder(orderData) {
        try {
            const res = await fetch(PEEBAZ_CONFIG.endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-api-key': PEEBAZ_CONFIG.apiKey },
                body: JSON.stringify(orderData)
            });
            return await res.json();
        } catch (err) {
            let queue = JSON.parse(localStorage.getItem('peebaz_offline_queue_${projectName}') || '[]');
            queue.push(orderData);
            localStorage.setItem('peebaz_offline_queue_${projectName}', JSON.stringify(queue));
            return { innerSuccess: false, queued: true };
        }
    }

    window.addEventListener('online', async () => {
        let queue = JSON.parse(localStorage.getItem('peebaz_offline_queue_${projectName}') || '[]');
        if (queue.length > 0) {
            for (let order of queue) { await peebazSendOrder(order); }
            localStorage.removeItem('peebaz_offline_queue_${projectName}');
        }
    });
<\/script>`;
                }
            } else {
                document.getElementById("output-label").innerText = "Processed Output Code (Receiver / GET Mode):";
                if (projData && projData.getScript) {
                    scriptSnippet = "\n" + projData.getScript;
                } else {
                    scriptSnippet = `\n<script>
    const PEEBAZ_CONFIG = { endpoint: '${origin}/api/v1/data', apiKey: '${apiKeyInput}' };

    async function peebazFetchLiveOrders() {
        try {
            const res = await fetch(PEEBAZ_CONFIG.endpoint, {
                method: 'GET',
                headers: { 'x-api-key': PEEBAZ_CONFIG.apiKey }
            });
            return await res.json();
        } catch (err) {
            console.error("Failed to sync live orders.");
            return { success: false, orders: [] };
        }
    }
<\/script>`;
                }
            }

            let updatedHtml = rawHtml.includes('</body>') ? rawHtml.replace('</body>', scriptSnippet + '\n</body>') : rawHtml + "\n" + scriptSnippet;
            document.getElementById("injected-html-output").value = updatedHtml;
            document.getElementById("injector-result-container").style.display = "block";

            try {
                await fetch('/inject', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ mainHtml: updatedHtml, projectName: projectName })
                });
            } catch (err) {
                console.warn("Could not save to server file system automatically:", err);
            }
        }

        window.onload = checkSession;
    </script>
</body>
</html>
EOF

pm2 restart peebaz-server
pm2 save
