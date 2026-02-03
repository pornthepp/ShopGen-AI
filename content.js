
// content.js - Shopee Image Scraper
console.log("Shopee Assistant Content Script Loaded");

let hoverContainer = null;
let currentTarget = null;
let hideTimeout = null;

// Create Button UI
function createButton() {
    const container = document.createElement('div');
    container.style.cssText = `
        position: absolute; 
        z-index: 10000; 
        display: none;
        pointer-events: auto;
        font-family: sans-serif;
    `;

    // 1. Main "Select" Button
    const mainBtn = document.createElement('div');
    mainBtn.innerText = "Select Image"; // Changed from "Add to My Product"
    mainBtn.style.cssText = `
        background: #ee4d2d; 
        color: white; 
        padding: 8px 16px; 
        border-radius: 4px; 
        font-size: 13px; 
        font-weight: bold;
        cursor: pointer; 
        box-shadow: 0 4px 6px rgba(0,0,0,0.3);
        white-space: nowrap;
    `;

    // Events
    mainBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        handleSelectClick();
    });

    // Hover container events to keep it alive
    container.addEventListener('mouseenter', () => {
        if (hideTimeout) clearTimeout(hideTimeout);
        if (currentTarget) {
            // Keep dimmed
            if (!currentTarget.style.filter.includes("brightness(0.5)")) {
                currentTarget.dataset.originalFilter = currentTarget.style.filter;
                currentTarget.style.filter = "brightness(0.5)";
                currentTarget.style.transition = "filter 0.2s";
            }
        }
    });

    container.addEventListener('mouseleave', () => {
        if (currentTarget) undimTarget(currentTarget);
        hideButton();
    });

    container.appendChild(mainBtn);
    document.body.appendChild(container);

    // Store refs for easy access
    container.mainBtn = mainBtn;

    return container;
}

hoverContainer = createButton();

document.addEventListener('mouseover', (e) => {
    const target = e.target;

    if (target.tagName === 'IMG') {
        if (target.width > 50 && target.height > 50) {
            showButton(target);
        }
    } else if (target.tagName === 'DIV') {
        const bg = window.getComputedStyle(target).backgroundImage;
        if (bg && bg !== 'none' && bg.startsWith('url')) {
            const rect = target.getBoundingClientRect();
            if (rect.width > 50 && rect.height > 50) {
                showButton(target);
            }
        }
    }
});

document.addEventListener('mouseout', (e) => {
    if (e.target === currentTarget) {
        hideButton();
    }
});

function showButton(target) {
    if (hideTimeout) clearTimeout(hideTimeout);

    // If switching targets, undim previous
    if (currentTarget && currentTarget !== target) {
        undimTarget(currentTarget);
    }
    currentTarget = target;

    // Reset UI
    hoverContainer.style.display = 'block';

    // Position
    const rect = target.getBoundingClientRect();
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const scrollLeft = window.scrollX || document.documentElement.scrollLeft;

    // Center logic
    const centerX = rect.left + scrollLeft + (rect.width / 2);
    const centerY = rect.top + scrollTop + (rect.height / 2);

    hoverContainer.style.top = (centerY - (hoverContainer.offsetHeight / 2)) + 'px';
    hoverContainer.style.left = (centerX - (hoverContainer.offsetWidth / 2)) + 'px';
}

function hideButton() {
    hideTimeout = setTimeout(() => {
        hoverContainer.style.display = 'none';
        if (currentTarget) {
            undimTarget(currentTarget);
            currentTarget = null;
        }
    }, 100);
}

function undimTarget(target) {
    if (target) {
        if (target.style.filter.includes("brightness(0.5)")) {
            target.style.filter = target.dataset.originalFilter || "";
        }
    }
}

function handleSelectClick() {
    if (!currentTarget) return;

    let src = null;
    let isBg = false;
    if (currentTarget.tagName === 'IMG') {
        src = currentTarget.src;
    } else {
        const bg = window.getComputedStyle(currentTarget).backgroundImage;
        const match = bg.match(/url\(["']?([^"']*)["']?\)/);
        if (match) {
            src = match[1];
            isBg = true;
        }
    }

    if (!src) return;

    // Get Name
    const nameEl = document.querySelector('.vR6K3w');
    const name = nameEl ? nameEl.innerText : "Unknown Product";

    // Hide button and Start Crop Mode
    hoverContainer.style.display = 'none';
    startCropMode(currentTarget, src, name, isBg);
}

// ---------------------------------------------------------
// CROP TOOL IMPLEMENTATION
// ---------------------------------------------------------

let cropOverlay = null;
let cropState = {
    active: false,
    startX: 0,
    startY: 0,
    endX: 0,
    endY: 0,
    isDragging: false,
    imgElement: null,
    container: null,
    selection: null,
    actionPanel: null,
    src: '',
    name: '',
    naturalWidth: 0,
    naturalHeight: 0
};

function startCropMode(targetElement, srcURL, name, isBg) {
    // Show Loading
    const loadingToast = document.createElement('div');
    loadingToast.innerText = "Loading Image for Crop...";
    loadingToast.style.cssText = `
        position: fixed; top: 20px; right: 20px;
        background: #333; color: white; padding: 10px 20px;
        border-radius: 4px; z-index: 100000;
    `;
    document.body.appendChild(loadingToast);

    // Fetch Base64 from Background to avoid Tainted Canvas
    chrome.runtime.sendMessage({ action: "fetch_image_base64", url: srcURL }, (response) => {
        if (loadingToast.parentElement) loadingToast.parentElement.removeChild(loadingToast);

        if (response && response.data) {
            initCropUI(response.data, name);
        } else {
            alert("Failed to load image for cropping.");
        }
    });
}

function initCropUI(base64Src, name) {
    // 1. Setup Overlay
    cleanupListeners(); // Ensure clean state
    if (cropOverlay) {
        if (cropOverlay.parentElement) document.body.removeChild(cropOverlay);
        cropOverlay = null;
    }

    cropOverlay = document.createElement('div');
    cropOverlay.style.cssText = `
        position: fixed; top: 0; left: 0; width: 100%; height: 100%;
        background: rgba(0,0,0,0.7); z-index: 999999;
        display: flex; justify-content: center; align-items: center;
        user-select: none; overflow: hidden;
    `;

    // 2. Image Container
    const imgContainer = document.createElement('div');
    imgContainer.style.cssText = `
        position: relative; 
        box-shadow: 0 0 20px rgba(0,0,0,0.5);
        max-width: 90vw; max-height: 90vh;
        cursor: crosshair;
    `;

    // 3. The Image
    const img = document.createElement('img');
    img.src = base64Src;
    img.style.cssText = `
        display: block; 
        max-width: 90vw; max-height: 90vh;
        pointer-events: none;
    `;
    img.ondragstart = () => false;

    img.onload = () => {
        cropState.naturalWidth = img.naturalWidth;
        cropState.naturalHeight = img.naturalHeight;
    };

    // 4. Selection Box
    const selection = document.createElement('div');
    selection.style.cssText = `
        position: absolute;
        border: 2px dashed #fff;
        box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.5);
        display: none;
        pointer-events: none;
    `;

    // 5. Action Buttons (Recrop Removed)
    const actionPanel = document.createElement('div');
    actionPanel.style.cssText = `
        position: absolute;
        display: none;
        gap: 8px;
        z-index: 10;
        margin-top: 10px;
        background: white;
        padding: 8px;
        border-radius: 6px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.2);
    `;

    // Helper to create button
    const createBtn = (text, bg, callback) => {
        const b = document.createElement('button');
        b.innerText = text;
        b.style.cssText = `
            background: ${bg}; color: white; border: none; padding: 6px 10px;
            border-radius: 4px; cursor: pointer; font-weight: bold; font-family: sans-serif; font-size: 12px;
            white-space: nowrap;
        `;
        b.addEventListener('click', (e) => {
            e.stopPropagation();
            callback();
        });
        return b;
    };

    const btnGeneral = createBtn("Save to General", "#4facfe", () => confirmCrop("general", selection));
    const btnFashion = createBtn("Save to Fashion", "#ff6b6b", () => confirmCrop("fashion", selection));



    const btnCancel = createBtn("Cancel", "#d9d9d9", () => closeCropMode());
    // Cancel usually better with dark text if light bg
    btnCancel.style.color = "#333";

    actionPanel.appendChild(btnGeneral);
    actionPanel.appendChild(btnFashion);
    // Recrop Button Removed
    actionPanel.appendChild(btnCancel);

    imgContainer.appendChild(img);
    imgContainer.appendChild(selection);
    imgContainer.appendChild(actionPanel);
    cropOverlay.appendChild(imgContainer);
    document.body.appendChild(cropOverlay);

    // Initial State
    cropState = {
        active: true,
        startX: 0, startY: 0,
        currentX: 0, currentY: 0,
        isDragging: false,
        imgElement: img,
        container: imgContainer, // Set container
        selection: selection,    // Set selection
        actionPanel: actionPanel, // Set panel
        src: base64Src,
        name: name,
        naturalWidth: 0, naturalHeight: 0
    };

    // Events
    imgContainer.addEventListener('mousedown', (e) => {
        if (!cropState.active) return;
        if (e.target.tagName === 'BUTTON' || e.target.closest('div') === actionPanel) return;

        e.preventDefault(); // Prevent default drag behavior

        const rect = imgContainer.getBoundingClientRect();
        // Fallback for click on border vs content?
        // clientX is viewport relative.
        cropState.startX = e.clientX - rect.left;
        cropState.startY = e.clientY - rect.top;
        cropState.isDragging = true;

        selection.style.display = 'block';
        selection.style.width = '0px';
        selection.style.height = '0px';
        selection.style.left = cropState.startX + 'px';
        selection.style.top = cropState.startY + 'px';

        actionPanel.style.display = 'none';
    });

    // Global listeners
    window.addEventListener('mousemove', handleCropMove);
    window.addEventListener('mouseup', handleCropUp);
}

function cleanupListeners() {
    window.removeEventListener('mousemove', handleCropMove);
    window.removeEventListener('mouseup', handleCropUp);
}

function handleCropMove(e) {
    if (!cropState.isDragging || !cropState.active || !cropState.container) return;

    e.preventDefault();

    const rect = cropState.container.getBoundingClientRect();
    let curX = e.clientX - rect.left;
    let curY = e.clientY - rect.top;

    // Clamp
    curX = Math.max(0, Math.min(curX, rect.width));
    curY = Math.max(0, Math.min(curY, rect.height));

    const width = Math.abs(curX - cropState.startX);
    const height = Math.abs(curY - cropState.startY);
    const left = Math.min(curX, cropState.startX);
    const top = Math.min(curY, cropState.startY);

    if (cropState.selection) {
        cropState.selection.style.width = width + 'px';
        cropState.selection.style.height = height + 'px';
        cropState.selection.style.left = left + 'px';
        cropState.selection.style.top = top + 'px';
    }

    cropState.currentX = curX;
    cropState.currentY = curY;
}

function handleCropUp(e) {
    if (!cropState.isDragging) return;
    cropState.isDragging = false;

    if (!cropState.selection) return;

    const width = parseFloat(cropState.selection.style.width);
    const height = parseFloat(cropState.selection.style.height);

    if (width > 10 && height > 10) {
        if (cropState.actionPanel) {
            cropState.actionPanel.style.display = 'flex';
            const rect = cropState.container.getBoundingClientRect();

            const selLeft = parseFloat(cropState.selection.style.left);
            const selTop = parseFloat(cropState.selection.style.top);

            let panelTop = selTop + height + 10;
            // Bound check for panel
            if (panelTop + 50 > rect.height) {
                panelTop = selTop + height - 50;
            }
            if (panelTop < 0) panelTop = 0;

            cropState.actionPanel.style.left = Math.max(0, selLeft) + 'px';
            cropState.actionPanel.style.top = panelTop + 'px';
        }
    } else {
        cropState.selection.style.display = 'none';
    }
}

function closeCropMode() {
    cleanupListeners();
    if (cropOverlay) {
        if (cropOverlay.parentElement) document.body.removeChild(cropOverlay);
        cropOverlay = null;
    }
    cropState.active = false;
    cropState.container = null;
    cropState.selection = null;
    cropState.actionPanel = null;
}

function confirmCrop(category, selectionEl) {
    const x = parseFloat(selectionEl.style.left);
    const y = parseFloat(selectionEl.style.top);
    const w = parseFloat(selectionEl.style.width);
    const h = parseFloat(selectionEl.style.height);

    const img = cropState.imgElement;

    // Scale Logic
    const displayedW = img.width;
    const displayedH = img.height;
    const naturalW = img.naturalWidth || cropState.naturalWidth;
    const naturalH = img.naturalHeight || cropState.naturalHeight;

    const scaleX = naturalW / displayedW;
    const scaleY = naturalH / displayedH;

    const canvas = document.createElement('canvas');
    canvas.width = w * scaleX;
    canvas.height = h * scaleY;
    const ctx = canvas.getContext('2d');

    ctx.drawImage(
        img,
        x * scaleX, y * scaleY, w * scaleX, h * scaleY,
        0, 0, w * scaleX, h * scaleY
    );

    const croppedDataUrl = canvas.toDataURL('image/png');

    // 1. Save to Inventory
    chrome.runtime.sendMessage({
        action: "add_product",
        data: {
            name: cropState.name,
            image: croppedDataUrl
        },
        category: category
    });

    closeCropMode();
    showToast(`Saved to ${category === 'general' ? 'General' : 'Fashion'}!`);
}

function showToast(msg) {
    const toast = document.createElement('div');
    toast.innerText = msg;
    toast.style.cssText = `
        position: fixed; top: 20px; right: 20px;
        background: #52c41a; color: white; padding: 10px 20px;
        border-radius: 4px; z-index: 100000; font-weight: bold;
        box-shadow: 0 2px 10px rgba(0,0,0,0.2);
    `;
    document.body.appendChild(toast);
    setTimeout(() => {
        if (toast.parentElement) toast.parentElement.removeChild(toast);
    }, 3000);
}
