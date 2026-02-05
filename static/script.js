/**
 * Mellea Web Chat - Frontend JavaScript
 * Handles user interactions, API communication, and UI updates
 */

// State management
const state = {
    sessionId: null,
    isProcessing: false,
    messageHistory: []
};

// DOM elements
const elements = {
    messagesContainer: null,
    messageInput: null,
    sendButton: null,
    resetButton: null,
    loadingOverlay: null,
    statusIndicator: null,
    statusText: null
};

/**
 * Initialize the application
 */
function init() {
    // Get DOM elements
    elements.messagesContainer = document.getElementById('messages');
    elements.messageInput = document.getElementById('message-input');
    elements.sendButton = document.getElementById('send-btn');
    elements.resetButton = document.getElementById('reset-btn');
    elements.loadingOverlay = document.getElementById('loading-overlay');
    elements.statusIndicator = document.getElementById('status-indicator');
    elements.statusText = elements.statusIndicator.querySelector('.status-text');

    // Set up event listeners
    setupEventListeners();

    // Check server health
    checkHealth();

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

    // Reset button
    elements.resetButton.addEventListener('click', handleReset);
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
