const chatMessages = document.getElementById('chatMessages');
const messageInput = document.getElementById('messageInput');
const sendBtn = document.getElementById('sendBtn');

let currentTabId = null;
const API_BASE_URL = 'http://127.0.0.1:8000';
const API_TIMEOUT = 60000; // 60 seconds

// Simple hash function for page text
async function hashText(text) {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// Store page hash for a tab
async function storePageHash(tabId, hash) {
  const key = `pageHash_${tabId}`;
  try {
    await chrome.storage.local.set({ [key]: hash });
  } catch (error) {
    console.error('Error storing page hash:', error);
  }
}

// Get stored page hash for a tab
async function getStoredPageHash(tabId) {
  const key = `pageHash_${tabId}`;
  try {
    const result = await chrome.storage.local.get([key]);
    return result[key] || null;
  } catch (error) {
    console.error('Error getting page hash:', error);
    return null;
  }
}


async function requestPageTextWithRetry(maxRetries = 3, delay = 1000) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const [tab] = await chrome.tabs.query({ 
        active: true, 
        currentWindow: true 
      });
      
      if (!tab) {
        console.error('No active tab found');
        return null;
      }
      
      const response = await new Promise((resolve, reject) => {
        chrome.tabs.sendMessage(
          tab.id,
          { type: 'GET_PAGE_TEXT' },
          (response) => {
            if (chrome.runtime.lastError) {
              reject(chrome.runtime.lastError);
              return;
            }
            resolve(response);
          }
        );
      });
      
      if (response && response.success) {
        console.log(`✓ Got page text on attempt ${attempt}`);
        console.log(response.data.text);
        return response.data;
      }
      
      // Text not ready yet, retry
      if (attempt < maxRetries) {
        console.log(`⟳ Attempt ${attempt} failed, retrying in ${delay}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
      
    } catch (error) {
      console.error(`✗ Attempt ${attempt} error:`, error.message);
      
      if (attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
  
  console.error('Failed to get page text after all retries');
  return null;
}
// Highlight text used in the context 
async function highlightTextInPage(textToHighlight) {
  
  if (!textToHighlight || typeof textToHighlight !== 'string') {
    console.warn('Invalid text to highlight');
    return;
  }

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    if (!tab || !tab.id) {
      console.error('No active tab found for highlighting');
      return;
    }

    chrome.tabs.sendMessage(tab.id, {
      type: 'HIGHLIGHT_TEXT',
      text: textToHighlight
    }, (response) => {
      if (chrome.runtime.lastError) {
        console.error('Error highlighting text:', chrome.runtime.lastError.message);
      } else {
        console.log('Text highlighted successfully');
      }
    });
  } catch (error) {
    console.error('Error in highlightTextInPage:', error);
  }
}
// Save chat to chrome.storage.local (persists!)
async function saveChatToCache(tabId, messages) {
  const key = `chat_${tabId}`;
  try {
    await chrome.storage.local.set({ [key]: messages });
    console.log(`💾 Saved ${messages.length} messages for tab ${tabId}`);
  } catch (error) {
    console.error('Error saving chat:', error);
  }
}

// Load chat history from chrome.storage.local
async function loadChatFromCache(tabId) {
  const key = `chat_${tabId}`;
  try {
    const result = await chrome.storage.local.get([key]);
    return result[key] || [];
  } catch (error) {
    console.error('Error loading chat:', error);
    return [];
  }
}

// Get all current messages from DOM
function getCurrentMessages() {
  const messages = [];
  const messageElements = chatMessages.querySelectorAll('.message');
  messageElements.forEach(el => {
    try {
      const isUser = el.classList.contains('user');
      const contentEl = el.querySelector('.message-content');
      if (contentEl && contentEl.childNodes.length > 0) {
        const text = contentEl.childNodes[0].textContent;
        messages.push({ text, isUser });
      }
    } catch (error) {
      console.error('Error parsing message element:', error);
    }
  });
  return messages;
}

// Restore chat from cache
async function restoreChat(tabId) {
  const messages = await loadChatFromCache(tabId);
  chatMessages.innerHTML = ''; 
  
  if (messages.length > 0) {
    console.log(`📖 Restoring ${messages.length} messages`);
    messages.forEach(msg => {
      addMessage(msg.text, msg.isUser, false); // false = don't save again
    });
  } else {
    console.log('No previous messages found');
  }
}

async function askQuestion(question) {
    const sessionId = currentTabId;
    
    if (!sessionId) {
      throw new Error('No active tab session');
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT);

      const response = await fetch(`${API_BASE_URL}/response`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          query: question
        }),
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`API error: ${response.status} - ${errorText}`);
      }

      const result = await response.json();
      console.log("result", result);
      if (!result || !result.answer) {
        throw new Error('Invalid response from API: missing answer');
      }
      if (result.sources.length == 0) {
        console.log("No sources found");
        return "There is no relevant information in the context to answer your question.";
      }
      
      // Handle sources if available
      if (result.sources && Array.isArray(result.sources) && result.sources.length > 0) {
        const sources = result.sources;
        

        // Highlight the most relevant source content
        const firstSource = sources[0];
        if (firstSource && firstSource.content) {
          // Extract a meaningful chunk for highlighting
          // Try to get a sentence or paragraph, not just word count
          let highlightText = firstSource.content.split(' ').slice(0, 5).join(' ')

          
          await highlightTextInPage(highlightText);
        }
      }

      return result.answer;
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new Error('Request timed out. Please try again.');
      }
      throw error;
    }
}

async function getBotResponse(userMessage) {
  const queryAns = await askQuestion(userMessage);
  return queryAns;
}

// Get current time formatted
function getCurrentTime() {
  const now = new Date();
  let hours = now.getHours();
  const minutes = now.getMinutes();
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12;
  const minutesStr = minutes < 10 ? '0' + minutes : minutes;
  return `${hours}:${minutesStr} ${ampm}`;
}

// Add message to chat
function addMessage(text, isUser, saveToCache = true) {
  if (!text) return;
  
  const messageDiv = document.createElement('div');
  messageDiv.className = `message ${isUser ? 'user' : 'bot'}`;
  
  const avatar = document.createElement('div');
  avatar.className = 'message-avatar';
  avatar.textContent = isUser ? '👤' : '🤖';
  
  const content = document.createElement('div');
  content.className = 'message-content';
  
  const time = document.createElement('div');
  time.className = 'message-time';
  time.textContent = getCurrentTime();
  
  content.textContent = text;
  content.appendChild(time);
  
  messageDiv.appendChild(avatar);
  messageDiv.appendChild(content);
  
  chatMessages.appendChild(messageDiv);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  
  // Save to cache after adding message
  if (saveToCache && currentTabId) {
    const messages = getCurrentMessages();
    saveChatToCache(currentTabId, messages);
  }
}

// Show loading indicator
function showLoadingIndicator() {
  const loadingDiv = document.createElement('div');
  loadingDiv.id = 'loading-indicator';
  loadingDiv.className = 'message bot';
  loadingDiv.innerHTML = `
    <div class="message-avatar">🤖</div>
    <div class="message-content">
      <div class="loading-dots">
        <span></span><span></span><span></span>
      </div>
      <div class="message-time">${getCurrentTime()}</div>
    </div>
  `;
  chatMessages.appendChild(loadingDiv);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Remove loading indicator
function removeLoadingIndicator() {
  const loadingIndicator = document.getElementById('loading-indicator');
  if (loadingIndicator) {
    loadingIndicator.remove();
  }
}

// Show initialization loading indicator
function showInitLoadingIndicator(message = 'Initializing query engine...') {
  const loadingDiv = document.createElement('div');
  loadingDiv.id = 'init-loading-indicator';
  loadingDiv.className = 'message bot';
  loadingDiv.innerHTML = `
    <div class="message-avatar">🤖</div>
    <div class="message-content">
      <div style="display: flex; align-items: center; gap: 8px;">
        <div class="loading-dots">
          <span></span><span></span><span></span>
        </div>
        <span>${message}</span>
      </div>
      <div class="message-time">${getCurrentTime()}</div>
    </div>
  `;
  chatMessages.appendChild(loadingDiv);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Remove initialization loading indicator
function removeInitLoadingIndicator() {
  const loadingIndicator = document.getElementById('init-loading-indicator');
  if (loadingIndicator) {
    loadingIndicator.remove();
  }
}

// Handle sending message
async function sendMessage() {
  const text = messageInput.value.trim();
  if (!text) return;
  
  // Add user message
  addMessage(text, true);
  messageInput.value = '';
  
  // Disable input while waiting for response
  messageInput.disabled = true;
  sendBtn.disabled = true;
  showLoadingIndicator();
  
  try {
    // Get and add bot response
    const response = await getBotResponse(text);
    removeLoadingIndicator();
    addMessage(response, false);
  } catch (error) {
    removeLoadingIndicator();
    console.error('Error getting bot response:', error);
    const errorMessage = error.message || 'Failed to get response. Please check if the backend server is running.';
    addMessage(`❌ Error: ${errorMessage}`, false);
  } finally {
    // Re-enable input
    messageInput.disabled = false;
    sendBtn.disabled = false;
    messageInput.focus();
  }
}

// Event listeners
sendBtn.addEventListener('click', sendMessage);
messageInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    sendMessage();
  }
});

async function getCurrentTabId() {
  let queryOptions = { active: true, lastFocusedWindow: true };
  let [tab] = await chrome.tabs.query(queryOptions);
  
  if (tab) {
    console.log("Current Tab ID:", tab.id);
    return tab.id;
  } else {
    console.log("No active tab found or permission issue.");
    return null;
  }
}
// When user clicks extension
async function processPage(pageText, sessionId) {
    if (!pageText || !sessionId) {
      throw new Error('Missing page text or session ID');
    }

    try {
      // Calculate hash of current page text
      const currentHash = await hashText(pageText);
      const storedHash = await getStoredPageHash(sessionId);

      // If hash matches, skip engine creation
      if (currentHash === storedHash) {
        console.log('✓ Page content unchanged, skipping engine recreation');
        addMessage('✓ Query engine ready (page unchanged)', false);
        return true;
      }

      console.log('Page content changed, creating new query engine...');
      
      // Show single loading message
      showInitLoadingIndicator('Query engine is being created...');

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT);

      const apiResponse = await fetch(`${API_BASE_URL}/create_query_engine`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          context: pageText
        }),
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      if (!apiResponse.ok) {
        const errorText = await apiResponse.text();
        throw new Error(`Failed to create query engine: ${apiResponse.status} - ${errorText}`);
      }

      const result = await apiResponse.json();
      console.log('Query engine created:', result);

      // Store the hash after successful creation
      await storePageHash(sessionId, currentHash);
      
      // Remove loading indicator and show success message (this will be saved to history)
      removeInitLoadingIndicator();
      addMessage('✓ Query engine initialized successfully! Ready to answer questions.', false);
      
      return true;
    } catch (error) {
      removeInitLoadingIndicator();
      if (error.name === 'AbortError') {
        const errorMsg = 'Request timed out while creating query engine';
        addMessage(`❌ Error: ${errorMsg}`, false);
        throw new Error(errorMsg);
      }
      const errorMsg = error.message || 'Failed to create query engine';
      addMessage(`❌ Error: ${errorMsg}`, false);
      throw error;
    }
}

// Initialize when popup opens
async function init() {
  try {
    currentTabId = await getCurrentTabId();
    
    if (!currentTabId) {
      addMessage("❌ Error: Could not access the current tab. Please refresh the page and try again.", false);
      return;
    }

    // Restore previous chat for this tab
    await restoreChat(currentTabId);
    
    // Request the page text
    const pageData = await requestPageTextWithRetry();
    
    if (pageData && pageData.text) {
      try {
        await processPage(pageData.text, currentTabId);
        console.log('✓ Extension initialized successfully');
      } catch (error) {
        console.error('Error processing page:', error);
        // Error message already added in processPage
      }
    } else {
      console.error("✗ Could not load page content");
      addMessage("⚠️ Warning: Could not extract page content. The extension may not work correctly on this page.", false);
    }
  } catch (error) {
    console.error('Error during initialization:', error);
    removeInitLoadingIndicator();
    addMessage(`❌ Error during initialization: ${error.message}`, false);
  }
}

// Run init when popup loads
document.addEventListener('DOMContentLoaded', init);