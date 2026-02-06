/**
 * Mellea Web Chat - Frontend JavaScript
 * Handles user interactions, API communication, and UI updates
 */

// State management
const state = {
    sessionId: null,
    isProcessing: false,
    messageHistory: [],
    developmentMode: false,
    editMode: false,
    originalConfig: {}
};

// DOM elements
const elements = {
    messagesContainer: null,
    messageInput: null,
    sendButton: null,
    saveButton: null,
    loadButton: null,
    resetButton: null,
    devModeButton: null,
    loadingOverlay: null,
    statusIndicator: null,
    statusText: null,
    backendType: null,
    modelId: null,
    enabledTools: null,
    requirements: null,
    strategy: null,
    systemPrompt: null,
    togglePromptBtn: null,
    systemPromptContent: null,
    loadModal: null,
    modalClose: null,
    sessionsList: null,
    editConfigBtn: null,
    applyConfigBtn: null,
    cancelConfigBtn: null
};

/**
 * Initialize the application
 */
function init() {
    // Get DOM elements
    elements.messagesContainer = document.getElementById('messages');
    elements.messageInput = document.getElementById('message-input');
    elements.sendButton = document.getElementById('send-btn');
    elements.saveButton = document.getElementById('save-btn');
    elements.loadButton = document.getElementById('load-btn');
    elements.resetButton = document.getElementById('reset-btn');
    elements.devModeButton = document.getElementById('dev-mode-btn');
    elements.loadingOverlay = document.getElementById('loading-overlay');
    elements.statusIndicator = document.getElementById('status-indicator');
    elements.statusText = elements.statusIndicator.querySelector('.status-text');
    elements.backendType = document.getElementById('backend-type');
    elements.modelId = document.getElementById('model-id');
    elements.enabledTools = document.getElementById('enabled-tools');
    elements.requirements = document.getElementById('requirements');
    elements.strategy = document.getElementById('strategy');
    elements.systemPrompt = document.getElementById('system-prompt');
    elements.togglePromptBtn = document.getElementById('toggle-prompt-btn');
    elements.systemPromptContent = document.getElementById('system-prompt-content');
    elements.loadModal = document.getElementById('load-modal');
    elements.modalClose = document.getElementById('modal-close');
    elements.sessionsList = document.getElementById('sessions-list');
    elements.editConfigBtn = document.getElementById('edit-config-btn');
    elements.applyConfigBtn = document.getElementById('apply-config-btn');
    elements.cancelConfigBtn = document.getElementById('cancel-config-btn');

    // Set up event listeners
    setupEventListeners();

    // Check server health
    checkHealth();

    // Load configuration
    loadConfig();

    // Focus on input
    elements.messageInput.focus();

    console.log('Mellea Chat initialized');
}

/**
 * Set up event listeners
 */
function setupEventListeners() {
    // Send button click
    elements.sendButton.addEventListener('click', handleSendMessage);

    // Enter key to send (Shift+Enter for new line)
    elements.messageInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSendMessage();
        }
    });

    // Auto-resize textarea
    elements.messageInput.addEventListener('input', autoResizeTextarea);

    // Save button
    elements.saveButton.addEventListener('click', handleSave);

    // Load button
    elements.loadButton.addEventListener('click', handleLoad);

    // Reset button
    elements.resetButton.addEventListener('click', handleReset);

    // Dev mode button
    elements.devModeButton.addEventListener('click', toggleDevMode);

    // Config edit buttons
    elements.editConfigBtn.addEventListener('click', enterEditMode);
    elements.applyConfigBtn.addEventListener('click', applyConfigChanges);
    elements.cancelConfigBtn.addEventListener('click', cancelEditMode);

    // Toggle system prompt button
    elements.togglePromptBtn.addEventListener('click', toggleSystemPrompt);

    // Modal close button
    elements.modalClose.addEventListener('click', closeModal);

    // Close modal when clicking outside
    elements.loadModal.addEventListener('click', (e) => {
        if (e.target === elements.loadModal) {
            closeModal();
        }
    });
}

/**
 * Toggle development mode
 */
function toggleDevMode() {
    state.developmentMode = !state.developmentMode;
    
    const configInfo = document.getElementById('config-info');
    
    if (state.developmentMode) {
        configInfo.style.display = 'flex';
        elements.devModeButton.classList.add('active');
    } else {
        configInfo.style.display = 'none';
        elements.devModeButton.classList.remove('active');
        // Exit edit mode if active
        if (state.editMode) {
            cancelEditMode();
        }
    }
    
    console.log('Development mode:', state.developmentMode ? 'ON' : 'OFF');
}

/**
 * Enter edit mode for configuration
 */
function enterEditMode() {
    state.editMode = true;
    
    // Store original values
    state.originalConfig = {
        backendType: elements.backendType.textContent,
        modelId: elements.modelId.textContent,
        requirements: elements.requirements.textContent,
        strategy: elements.strategy.textContent
    };
    
    // Make fields editable
    elements.backendType.contentEditable = 'true';
    elements.modelId.contentEditable = 'true';
    elements.requirements.contentEditable = 'true';
    elements.strategy.contentEditable = 'true';
    
    // Toggle buttons
    elements.editConfigBtn.style.display = 'none';
    elements.applyConfigBtn.style.display = 'inline-flex';
    elements.cancelConfigBtn.style.display = 'inline-flex';
    
    console.log('Edit mode enabled');
}

/**
 * Cancel edit mode and restore original values
 */
function cancelEditMode() {
    state.editMode = false;
    
    // Restore original values
    if (state.originalConfig.backendType) {
        elements.backendType.textContent = state.originalConfig.backendType;
        elements.modelId.textContent = state.originalConfig.modelId;
        elements.requirements.textContent = state.originalConfig.requirements;
        elements.strategy.textContent = state.originalConfig.strategy;
    }
    
    // Make fields non-editable
    elements.backendType.contentEditable = 'false';
    elements.modelId.contentEditable = 'false';
    elements.requirements.contentEditable = 'false';
    elements.strategy.contentEditable = 'false';
    
    // Toggle buttons
    elements.editConfigBtn.style.display = 'inline-flex';
    elements.applyConfigBtn.style.display = 'none';
    elements.cancelConfigBtn.style.display = 'none';
    
    console.log('Edit mode cancelled');
}

/**
 * Apply configuration changes
 */
async function applyConfigChanges() {
    try {
        // Get updated values
        const updatedConfig = {
            backend_type: elements.backendType.textContent.trim(),
            model_id: elements.modelId.textContent.trim(),
            requirements: elements.requirements.textContent.trim(),
            strategy: elements.strategy.textContent.trim()
        };
        
        console.log('Applying config changes:', updatedConfig);
        
        // Send to backend
        const response = await fetch('/update-config', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(updatedConfig)
        });
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        console.log('Config update response:', data);
        
        // Exit edit mode
        state.editMode = false;
        elements.backendType.contentEditable = 'false';
        elements.modelId.contentEditable = 'false';
        elements.requirements.contentEditable = 'false';
        elements.strategy.contentEditable = 'false';
        
        // Toggle buttons
        elements.editConfigBtn.style.display = 'inline-flex';
        elements.applyConfigBtn.style.display = 'none';
        elements.cancelConfigBtn.style.display = 'none';
        
        // Show success message
        updateStatus('Config updated', 'success');
        
        // If session was restarted, clear current session
        if (data.session_restarted) {
            state.sessionId = null;
            console.log('Session restarted');
        }
        
    } catch (error) {
        console.error('Error applying config changes:', error);
        showError('Failed to apply configuration changes. Please try again.');
        updateStatus('Error', 'error');
    }
}

/**
 * Toggle system prompt visibility
 */
function toggleSystemPrompt() {
    const content = elements.systemPromptContent;
    const btn = elements.togglePromptBtn;
    const isExpanded = content.classList.contains('expanded');
    
    if (isExpanded) {
        content.classList.remove('expanded');
        btn.classList.remove('expanded');
    } else {
        content.classList.add('expanded');
        btn.classList.add('expanded');
    }
}

/**
 * Load configuration from server
 */
async function loadConfig() {
    try {
        const response = await fetch('/config');
        
        if (!response.ok) {
            throw new Error('Failed to load configuration');
        }

        const config = await response.json();
        
        // Initialize development mode from config
        state.developmentMode = config.development === true;
        
        // Get config info container
        const configInfo = document.getElementById('config-info');
        
        if (state.developmentMode) {
            // Show all configuration details
            configInfo.style.display = 'flex';
            elements.devModeButton.classList.add('active');
            
            // Update backend type
            elements.backendType.textContent = config.backend_type || 'Unknown';
            
            // Update model ID
            elements.modelId.textContent = config.model_id || 'Unknown';
            
            // Update enabled tools
            if (config.enabled_tools && config.enabled_tools.length > 0) {
                elements.enabledTools.textContent = config.enabled_tools.join(', ');
            } else {
                elements.enabledTools.textContent = 'None';
            }
            
            // Update requirements
            if (config.requirements && config.requirements.length > 0) {
                // Format requirements - handle both strings and objects
                const formattedReqs = config.requirements.map(req => {
                    if (typeof req === 'string') {
                        return req;
                    } else if (typeof req === 'object' && req !== null) {
                        // If it's an object, try to extract a description or convert to string
                        return req.description || req.text || JSON.stringify(req);
                    }
                    return String(req);
                });
                elements.requirements.textContent = formattedReqs.join(', ');
            } else {
                elements.requirements.textContent = 'None';
            }
            
            // Update strategy
            if (config.strategy) {
                const strategyName = config.strategy.name || 'Unknown';
                const strategyArgs = config.strategy.args || {};
                const argsStr = Object.keys(strategyArgs).length > 0
                    ? `(${Object.entries(strategyArgs).map(([k, v]) => `${k}=${v}`).join(', ')})`
                    : '';
                elements.strategy.textContent = `${strategyName}${argsStr}`;
            } else {
                elements.strategy.textContent = 'None';
            }
            
            // Update system prompt
            if (config.system_prompt) {
                elements.systemPrompt.textContent = config.system_prompt;
            } else {
                elements.systemPrompt.textContent = 'No system prompt configured';
            }
        } else {
            // Hide configuration details in non-development mode
            configInfo.style.display = 'none';
        }

        console.log('Configuration loaded:', config);

    } catch (error) {
        console.error('Error loading configuration:', error);
        // Only show error if in development mode
        const configInfo = document.getElementById('config-info');
        if (configInfo.style.display !== 'none') {
            elements.backendType.textContent = 'Error';
            elements.modelId.textContent = 'Error';
            elements.enabledTools.textContent = 'Error';
            elements.requirements.textContent = 'Error';
            elements.strategy.textContent = 'Error';
            elements.systemPrompt.textContent = 'Failed to load configuration';
        }
    }
}

/**
 * Auto-resize textarea based on content
 */
function autoResizeTextarea() {
    const textarea = elements.messageInput;
    textarea.style.height = 'auto';
    textarea.style.height = Math.min(textarea.scrollHeight, 200) + 'px';
}

/**
 * Handle sending a message
 */
async function handleSendMessage() {
    const message = elements.messageInput.value.trim();

    if (!message || state.isProcessing) {
        return;
    }

    // Clear input and reset height
    elements.messageInput.value = '';
    elements.messageInput.style.height = 'auto';

    // Add user message to UI
    addMessage('user', message);

    // Disable input while processing
    setProcessing(true);

    try {
        // Send message to backend
        const response = await fetch('/chat', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                message: message,
                session_id: state.sessionId
            })
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();

        // Update session ID
        state.sessionId = data.session_id;

        // Add assistant response to UI
        addMessage('assistant', data.response, data.tool_calls, data.timestamp);

        // Update status
        updateStatus('Ready', 'success');

    } catch (error) {
        console.error('Error sending message:', error);
        showError('Failed to send message. Please try again.');
        updateStatus('Error', 'error');
    } finally {
        setProcessing(false);
        elements.messageInput.focus();
    }
}

/**
 * Add a message to the chat
 */
function addMessage(role, content, toolCalls = [], timestamp = null) {
    // Remove welcome message if it exists
    const welcomeMessage = elements.messagesContainer.querySelector('.welcome-message');
    if (welcomeMessage) {
        welcomeMessage.remove();
    }

    // Create message element
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${role}`;

    // Create avatar
    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    avatar.textContent = role === 'user' ? 'U' : 'A';

    // Create content wrapper
    const contentWrapper = document.createElement('div');
    contentWrapper.className = 'message-content';

    // Create message bubble
    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';
    
    // Process content (basic markdown support)
    bubble.innerHTML = formatMessage(content);

    // Add tool calls if any
    if (toolCalls && toolCalls.length > 0) {
        const toolCallsDiv = document.createElement('div');
        toolCallsDiv.className = 'tool-calls';
        toolCallsDiv.innerHTML = '<strong>🔧 Tool Calls:</strong>';
        
        toolCalls.forEach(toolCall => {
            const toolDiv = document.createElement('div');
            toolDiv.className = 'tool-call';
            toolDiv.innerHTML = `
                <span class="tool-call-name">${toolCall.tool}</span>
                <div>${JSON.stringify(toolCall.args, null, 2)}</div>
                ${toolCall.result ? `<div>Result: ${toolCall.result}</div>` : ''}
            `;
            toolCallsDiv.appendChild(toolDiv);
        });
        
        bubble.appendChild(toolCallsDiv);
    }

    contentWrapper.appendChild(bubble);

    // Add timestamp
    if (timestamp || role === 'user') {
        const timestampDiv = document.createElement('div');
        timestampDiv.className = 'message-timestamp';
        timestampDiv.textContent = formatTimestamp(timestamp || new Date().toISOString());
        contentWrapper.appendChild(timestampDiv);
    }

    // Assemble message
    messageDiv.appendChild(avatar);
    messageDiv.appendChild(contentWrapper);

    // Add to container
    elements.messagesContainer.appendChild(messageDiv);

    // Scroll to bottom
    scrollToBottom();

    // Store in history
    state.messageHistory.push({
        role,
        content,
        toolCalls,
        timestamp: timestamp || new Date().toISOString()
    });
}

/**
 * Format message content (basic markdown support)
 */
function formatMessage(text) {
    // Escape HTML
    let formatted = text
        .replace(/&/g, '&')
        .replace(/</g, '<')
        .replace(/>/g, '>');

    // Code blocks
    formatted = formatted.replace(/```(\w+)?\n([\s\S]*?)```/g, (match, lang, code) => {
        return `<pre><code>${code.trim()}</code></pre>`;
    });

    // Inline code
    formatted = formatted.replace(/`([^`]+)`/g, '<code>$1</code>');

    // Bold
    formatted = formatted.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

    // Italic
    formatted = formatted.replace(/\*([^*]+)\*/g, '<em>$1</em>');

    // Links
    formatted = formatted.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank">$1</a>');

    // Line breaks
    formatted = formatted.replace(/\n/g, '<br>');

    return formatted;
}

/**
 * Format timestamp
 */
function formatTimestamp(isoString) {
    const date = new Date(isoString);
    const now = new Date();
    const diff = now - date;

    // If less than 1 minute ago
    if (diff < 60000) {
        return 'Just now';
    }

    // If today
    if (date.toDateString() === now.toDateString()) {
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    // Otherwise show date and time
    return date.toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

/**
 * Scroll messages to bottom
 */
function scrollToBottom() {
    elements.messagesContainer.scrollTop = elements.messagesContainer.scrollHeight;
}

/**
 * Set processing state
 */
function setProcessing(isProcessing) {
    state.isProcessing = isProcessing;
    elements.sendButton.disabled = isProcessing;
    elements.messageInput.disabled = isProcessing;
    
    if (isProcessing) {
        elements.loadingOverlay.classList.add('active');
        updateStatus('Processing...', 'warning');
    } else {
        elements.loadingOverlay.classList.remove('active');
    }
}

/**
 * Update status indicator
 */
function updateStatus(text, type = 'success') {
    elements.statusText.textContent = text;
    elements.statusIndicator.className = `status-indicator ${type}`;
}

/**
 * Show error message
 */
function showError(message) {
    const errorDiv = document.createElement('div');
    errorDiv.className = 'error-message';
    errorDiv.textContent = `❌ ${message}`;
    
    elements.messagesContainer.appendChild(errorDiv);
    scrollToBottom();

    // Remove after 5 seconds
    setTimeout(() => {
        errorDiv.remove();
    }, 5000);
}

/**
 * Handle save conversation
 */
async function handleSave() {
    if (!state.sessionId) {
        showError('No active conversation to save');
        return;
    }

    if (state.messageHistory.length === 0) {
        showError('No messages to save');
        return;
    }

    const sessionName = prompt('Enter a name for this conversation:', `chat_${new Date().toISOString().slice(0, 10)}`);
    
    if (!sessionName) {
        return; // User cancelled
    }

    try {
        const response = await fetch('/save-session', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                session_id: state.sessionId,
                session_name: sessionName,
                conversation_history: state.messageHistory
            })
        });

        if (!response.ok) {
            throw new Error('Failed to save session');
        }

        const data = await response.json();
        
        // Show success message
        const successDiv = document.createElement('div');
        successDiv.className = 'success-message';
        successDiv.textContent = `✅ Conversation saved as "${data.session_name}"`;
        elements.messagesContainer.appendChild(successDiv);
        scrollToBottom();

        setTimeout(() => {
            successDiv.remove();
        }, 3000);

        console.log('Session saved:', data);

    } catch (error) {
        console.error('Error saving conversation:', error);
        showError('Failed to save conversation. Please try again.');
    }
}

/**
 * Handle load conversation
 */
async function handleLoad() {
    try {
        // Show modal
        elements.loadModal.classList.add('active');
        
        // Fetch saved sessions
        const response = await fetch('/list-sessions');
        
        if (!response.ok) {
            throw new Error('Failed to load sessions list');
        }

        const data = await response.json();
        
        // Display sessions
        if (data.sessions.length === 0) {
            elements.sessionsList.innerHTML = '<p class="no-sessions">No saved conversations found</p>';
            return;
        }

        elements.sessionsList.innerHTML = '';
        
        data.sessions.forEach(session => {
            const sessionDiv = document.createElement('div');
            sessionDiv.className = 'session-item';
            sessionDiv.innerHTML = `
                <div class="session-info">
                    <h3>${session.session_name}</h3>
                    <p class="session-meta">
                        ${new Date(session.timestamp).toLocaleString()} •
                        ${session.message_count} messages •
                        ${session.backend_type}/${session.model_id}
                    </p>
                </div>
                <button class="btn btn-primary btn-sm" onclick="loadSessionByName('${session.session_name}')">Load</button>
            `;
            elements.sessionsList.appendChild(sessionDiv);
        });

    } catch (error) {
        console.error('Error loading sessions list:', error);
        elements.sessionsList.innerHTML = '<p class="error-text">Failed to load sessions</p>';
    }
}

/**
 * Load a specific session by name
 * Made global so it can be called from onclick handlers
 */
window.loadSessionByName = async function(sessionName) {
    try {
        // Step 1: Load session data from file
        const loadResponse = await fetch('/load-session', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                session_name: sessionName
            })
        });

        if (!loadResponse.ok) {
            throw new Error('Failed to load session');
        }

        const loadData = await loadResponse.json();
        const sessionData = loadData.session_data;

        // Step 2: Restore session context on backend
        const restoreResponse = await fetch('/restore-session', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                conversation_history: sessionData.conversation_history || []
            })
        });

        if (!restoreResponse.ok) {
            throw new Error('Failed to restore session context');
        }

        const restoreData = await restoreResponse.json();

        // Step 3: Clear current conversation UI
        elements.messagesContainer.innerHTML = '';
        state.messageHistory = [];

        // Step 4: Restore conversation history in UI
        if (sessionData.conversation_history) {
            sessionData.conversation_history.forEach(msg => {
                addMessage(msg.role, msg.content);
            });
        }

        // Step 5: Update session ID to the new restored session
        state.sessionId = restoreData.session_id;

        // Close modal
        closeModal();

        // Show success message
        updateStatus('Loaded', 'success');
        
        console.log('Session loaded and context restored:', {
            sessionData,
            newSessionId: restoreData.session_id,
            messageCount: restoreData.message_count
        });

    } catch (error) {
        console.error('Error loading session:', error);
        showError('Failed to load conversation. Please try again.');
    }
}

/**
 * Close the load modal
 */
function closeModal() {
    elements.loadModal.classList.remove('active');
}

/**
 * Handle reset conversation
 */
async function handleReset() {
    if (!confirm('Are you sure you want to reset the conversation?')) {
        return;
    }

    try {
        // Call reset endpoint
        const response = await fetch('/reset', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                session_id: state.sessionId
            })
        });

        if (!response.ok) {
            throw new Error('Failed to reset session');
        }

        // Clear UI
        elements.messagesContainer.innerHTML = `
            <div class="welcome-message">
                <h2>👋 Welcome to Mellea Chat</h2>
                <p>Start a conversation by typing a message below. I'm powered by Mellea and can help you with various tasks.</p>
            </div>
        `;

        // Reset state
        state.sessionId = null;
        state.messageHistory = [];

        updateStatus('Ready', 'success');
        elements.messageInput.focus();

    } catch (error) {
        console.error('Error resetting conversation:', error);
        showError('Failed to reset conversation. Please try again.');
    }
}

/**
 * Check server health
 */
async function checkHealth() {
    try {
        const response = await fetch('/health');
        
        if (!response.ok) {
            throw new Error('Health check failed');
        }

        const data = await response.json();
        console.log('Server health:', data);

        if (data.status === 'healthy') {
            updateStatus('Ready', 'success');
        } else {
            updateStatus('Server issue', 'warning');
        }

    } catch (error) {
        console.error('Health check failed:', error);
        updateStatus('Disconnected', 'error');
        showError('Cannot connect to server. Please check if the server is running.');
    }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}

// Made with Bob
