try {
    importScripts('config.js');
} catch (e) {
    console.error("Failed to load config.js", e);
}

// background.js - Shopee Assistant Background
console.log("Shopee Assistant Background Loaded");

// background.js - Minimal setup for Side Panel
chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((error) => console.error(error));

chrome.runtime.onInstalled.addListener(() => {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
});


chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "add_product") {
        const { name, image } = request.data;
        const category = request.category || 'general'; // default to general if missing
        const storageKey = `inventory_${category}`;

        chrome.storage.local.get([storageKey], (res) => {
            let products = res[storageKey] || [];

            // Find existing product by name
            const existing = products.find(p => p.name === name);

            if (existing) {
                // Add image if not exists
                if (!existing.images.includes(image)) {
                    existing.images.push(image);
                }
            } else {
                // Create new product
                products.push({
                    name: name,
                    images: [image]
                });
            }

            chrome.storage.local.set({ [storageKey]: products });
        });

        sendResponse({ success: true });
    }

    if (request.action === "fetch_image_base64") {
        fetch(request.url)
            .then(response => response.blob())
            .then(blob => {
                const reader = new FileReader();
                reader.onloadend = () => sendResponse({ data: reader.result });
                reader.readAsDataURL(blob);
            })
            .catch(error => {
                console.error("Fetch failed", error);
                sendResponse({ error: error.toString() });
            });
        return true; // Keep channel open
    }

});