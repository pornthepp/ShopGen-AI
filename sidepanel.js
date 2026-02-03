
const LINKS = {
    general: "https://gemini.google.com/gem/1Ox8h3NxTnYQVOR-5ArPPgg4MRhsztu0J?usp=sharing",
    fashion: "https://gemini.google.com/gem/1Ve7wZ2KzFllfhu46cSP6jRwp4os_7Vt8?usp=sharing"
};

const TITLES = {
    general: "ImageGen: สร้างภาพสินค้าโฆษณา",
    fashion: "นางแบบเสื้อผ้า"
};

let currentMode = 'general';

document.addEventListener('DOMContentLoaded', () => {
    // ---------------------------------------------------------
    // Tab Switching
    // ---------------------------------------------------------
    const tabs = document.querySelectorAll('.tab');
    const contents = document.querySelectorAll('.content');

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.remove('active'));
            contents.forEach(c => c.classList.remove('active'));

            tab.classList.add('active');
            const targetId = tab.getAttribute('data-target');
            document.getElementById(targetId).classList.add('active');

            if (targetId === 'general' || targetId === 'fashion') {
                currentMode = targetId;
                checkStatus(currentMode);
                loadInventory(); // Reload inventory for the new mode
            }
        });
    });

    // ---------------------------------------------------------
    // Gemini Actions
    // ---------------------------------------------------------
    document.getElementById('btn-general').addEventListener('click', () => chrome.tabs.create({ url: LINKS.general }));
    document.getElementById('btn-fashion').addEventListener('click', () => chrome.tabs.create({ url: LINKS.fashion }));
    document.getElementById('refresh-general').addEventListener('click', () => checkStatus('general'));
    document.getElementById('refresh-fashion').addEventListener('click', () => checkStatus('fashion'));

    // Batch RUN Buttons
    document.getElementById('btn-run-batch-general').addEventListener('click', () => processBatch('general'));
    document.getElementById('btn-run-batch-fashion').addEventListener('click', () => processBatch('fashion'));


    // ---------------------------------------------------------
    // Inventory Logic (General)
    // ---------------------------------------------------------
    document.getElementById('btn-clear-general').addEventListener('click', () => {
        if (confirm(`Clear all items from General inventory?`)) {
            chrome.storage.local.set({ inventory_general: [], batch_selection_general: [] });
        }
    });

    document.getElementById('btn-clear-batch-general').addEventListener('click', () => {
        chrome.storage.local.set({ batch_selection_general: [] });
    });

    // ---------------------------------------------------------
    // Inventory Logic (Fashion)
    // ---------------------------------------------------------
    document.getElementById('btn-clear-fashion').addEventListener('click', () => {
        if (confirm(`Clear all items from Fashion inventory?`)) {
            chrome.storage.local.set({ inventory_fashion: [], batch_selection_fashion: [] });
        }
    });

    document.getElementById('btn-clear-batch-fashion').addEventListener('click', () => {
        chrome.storage.local.set({ batch_selection_fashion: [] });
    });

    loadInventory();

    chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local') {
            const invKey = `inventory_${currentMode}`;
            const batchKey = `batch_selection_${currentMode}`;

            // Only update if relevant to CURRENT mode
            if (changes[invKey] || changes[batchKey]) {
                loadInventory();
            }
        }
    });

    // Initial Status Check
    checkStatus('general');

    // Auto-check
    chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
        if (changeInfo.status === 'complete') {
            chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                if (tabs[0] && tabs[0].id === tabId) {
                    if (currentMode === 'general' || currentMode === 'fashion') checkStatus(currentMode);
                }
            });
        }
    });
    chrome.tabs.onActivated.addListener(() => {
        if (currentMode === 'general' || currentMode === 'fashion') checkStatus(currentMode);
    });
});

// ---------------------------------------------------------
// Logic Functions
// ---------------------------------------------------------

function loadInventory() {
    const invKey = `inventory_${currentMode}`;
    const batchKey = `batch_selection_${currentMode}`;

    chrome.storage.local.get([invKey, batchKey], (res) => {
        renderInventory(res[invKey] || [], res[batchKey] || []);
        updateBatchCount((res[batchKey] || []).length);
    });
}

function removeFromStorage(name) {
    const invKey = `inventory_${currentMode}`;
    const batchKey = `batch_selection_${currentMode}`;

    chrome.storage.local.get([invKey, batchKey], (res) => {
        const products = res[invKey] || [];
        const batch = res[batchKey] || [];

        const newProducts = products.filter(p => p.name !== name);
        const newBatch = batch.filter(n => n !== name);

        chrome.storage.local.set({ [invKey]: newProducts, [batchKey]: newBatch });
    });
}

function toggleBatch(name, isSelected) {
    const batchKey = `batch_selection_${currentMode}`;
    chrome.storage.local.get([batchKey], (res) => {
        let batch = res[batchKey] || [];
        if (isSelected) {
            if (!batch.includes(name)) batch.push(name);
        } else {
            batch = batch.filter(n => n !== name);
        }
        chrome.storage.local.set({ [batchKey]: batch });
    });
}

function updateCheckboxes(batchList) {
    // This function is less critical now as we re-render on change mostly, but for optimization:
    batchList = batchList || [];
    const boxes = document.querySelectorAll(`#inventory-list-${currentMode} .batch-checkbox`);
    boxes.forEach(box => {
        const name = box.getAttribute('data-name');
        box.checked = batchList.includes(name);
    });
    updateBatchCount(batchList.length);
}

function updateBatchCount(count) {
    const el = document.getElementById(`batch-count-${currentMode}`);
    if (el) el.innerText = count;
}

function renderInventory(products, batchList) {
    const container = document.getElementById(`inventory-list-${currentMode}`);
    if (!container) return; // Should not happen

    if (!products || products.length === 0) {
        container.innerHTML = `<div style="text-align:center; padding:20px; color:#999;">No items in ${currentMode} inventory.<br><small>Go to Shopee and add products.</small></div>`;
        return;
    }

    container.innerHTML = '';
    const reversed = [...products].reverse();

    reversed.forEach(p => {
        const card = document.createElement('div');
        card.className = 'product-card';

        // Header
        const header = document.createElement('div');
        header.className = 'product-header';
        header.style.display = 'flex';
        header.style.justifyContent = 'space-between';
        header.style.alignItems = 'center';

        const leftGroup = document.createElement('div');
        leftGroup.style.display = 'flex';
        leftGroup.style.alignItems = 'center';
        leftGroup.style.flex = '1';
        leftGroup.style.overflow = 'hidden';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'batch-checkbox';
        checkbox.setAttribute('data-name', p.name);
        checkbox.checked = batchList.includes(p.name);
        checkbox.style.marginRight = "8px";
        checkbox.title = "Add to Batch";
        checkbox.addEventListener('change', () => toggleBatch(p.name, checkbox.checked));

        const titleContainer = document.createElement('div');
        titleContainer.style.cssText = "overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:13px;";
        titleContainer.innerHTML = `${p.name} <span class="product-count" style="font-size:11px; color:#888;">(${p.images.length})</span>`;

        leftGroup.appendChild(checkbox);
        leftGroup.appendChild(titleContainer);

        const delBtn = document.createElement('button');
        delBtn.innerHTML = "&times;";
        delBtn.title = "Delete Item";
        delBtn.style.cssText = "background:none; border:none; cursor:pointer; color:#ff6b6b; font-size:18px; line-height:1; padding:0 0 0 8px; display:flex; align-items:center;";
        delBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (confirm("Delete this product?")) removeFromStorage(p.name);
        });

        header.appendChild(leftGroup);
        header.appendChild(delBtn);

        const imgsDiv = document.createElement('div');
        imgsDiv.className = 'product-images';
        p.images.forEach(src => {
            const img = document.createElement('img');
            img.src = src;
            img.className = 'product-thumb';
            imgsDiv.appendChild(img);
        });

        card.appendChild(header);
        card.appendChild(imgsDiv);
        container.appendChild(card);
    });
}

// ---------------------------------------------------------
// Batch Processing
// ---------------------------------------------------------

async function processBatch(mode) {
    const btn = document.getElementById(`btn-run-batch-${mode}`);
    const originalText = btn.innerText;

    try {
        // 1. Check if Gemini Tab matches
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tabs[0] || !tabs[0].url.includes("gemini.google.com")) {
            alert("Please open/focus the Gemini tab first!");
            return;
        }

        // 2. Load Data
        const invKey = `inventory_${mode}`;
        const batchKey = `batch_selection_${mode}`;

        const res = await chrome.storage.local.get([invKey, batchKey]);
        const batchNames = res[batchKey] || [];
        const allProducts = res[invKey] || [];

        if (batchNames.length === 0) {
            alert("No items selected in batch!");
            return;
        }

        const itemsToProcess = allProducts.filter(p => batchNames.includes(p.name));

        if (itemsToProcess.length === 0) {
            alert("Selected items found in inventory.");
            return;
        }

        // --- CHECK BATCH SIZE ---
        console.log(`Batch Size: ${itemsToProcess.length} items.`);

        btn.disabled = true;

        // 3. Process Loop (One by One)
        for (let i = 0; i < itemsToProcess.length; i++) {
            const item = itemsToProcess[i];
            const currentStep = i + 1;
            const totalSteps = itemsToProcess.length;

            console.log(`--- Processing Item ${currentStep}/${totalSteps}: ${item.name} ---`);
            btn.innerText = `Sending ${currentStep}/${totalSteps}...`;

            // A. Prepare Images
            const imagesBase64 = [];
            for (const url of item.images) {
                try {
                    const b64 = await urlToBase64(url);
                    imagesBase64.push(b64);
                } catch (e) {
                    console.error("Failed to load image", url, e);
                }
            }

            // B. Send to Gemini and WAIT for Completion
            // This is the critical "One by One" step. 
            // We await the response which only comes after Gemini finishes generation (handled by gemini.js waitForGeneration).
            btn.innerText = `Generating ${currentStep}/${totalSteps}...`;

            const response = await chrome.tabs.sendMessage(tabs[0].id, {
                action: "process_item",
                data: {
                    name: item.name,
                    imagesBase64: imagesBase64
                },
                mode: mode
            });

            if (!response || response.status !== "completed") {
                throw new Error(response ? response.message : "Unknown error from Gemini");
            }

            console.log(`Item ${currentStep} Completed.`);

            // C. Cool down / Safety Delay before next item
            if (i < totalSteps - 1) {
                btn.innerText = `Cooling down (${currentStep}/${totalSteps})...`;
                await new Promise(r => setTimeout(r, 2000));
            }
        }

        btn.innerText = "Batch Done!";
        setTimeout(() => {
            btn.innerText = originalText;
            btn.disabled = false;
        }, 2000);

    } catch (e) {
        console.error(e);
        alert("Batch Stopped: " + e.message);
        btn.innerText = originalText;
        btn.disabled = false;
    }
}

async function urlToBase64(url) {
    const res = await fetch(url);
    const blob = await res.blob();
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
    });
}

// ---------------------------------------------------------
// Status Check
// ---------------------------------------------------------
async function checkStatus(mode) {
    const statusBox = document.getElementById(`status-${mode}`);
    const btn = document.getElementById(`btn-${mode}`);

    if (!statusBox || !btn) return;

    statusBox.textContent = "Checking...";
    statusBox.className = "status-box";
    btn.classList.add('hidden');

    try {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        const tab = tabs[0];
        if (!tab) { statusBox.textContent = "No Active Tab"; return; }

        if (!tab.url.includes("gemini.google.com")) {
            statusBox.textContent = "⚠️ Not on Gemini";
            statusBox.className = "status-box error";
            btn.classList.remove('hidden');
            return;
        }

        const expectedTitle = TITLES[mode];
        const results = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: (str) => {
                const el = document.querySelector('bot-info-card .bot-name-container');
                if (el && el.innerText.includes(str)) return true;
                if (document.title.includes(str)) return true;
                const bodyText = document.body.innerText.substring(0, 5000);
                return bodyText.includes(str);
            },
            args: [expectedTitle]
        });

        const isMatch = results && results[0] && results[0].result;
        if (isMatch) {
            statusBox.textContent = `✅ Ready (${expectedTitle})`;
            statusBox.className = "status-box ok";
        } else {
            statusBox.textContent = `❌ Wrong Web. Need "${expectedTitle}"`;
            statusBox.className = "status-box error";
            btn.classList.remove('hidden');
        }

    } catch (e) {
        console.warn("Check failed", e);
        statusBox.textContent = "Check Failed";
        statusBox.className = "status-box error";
    }
}
