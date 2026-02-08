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
    originalConfig: {},
    currentMessageLogs: [] // Store logs for current message being processed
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
    cancelConfigBtn: null,
    loadingText: null,
    samplingProgress: null,
    progressBarFill: null,
    progressPercentage: null,
    progressAttempt: null,
    progressValidation: null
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
    elements.loadingText = document.getElementById('loading-text');
    elements.samplingProgress = document.getElementById('sampling-progress');
    elements.progressBarFill = document.getElementById('progress-bar-fill');
    elements.progressPercentage = document.getElementById('progress-percentage');
    elements.progressAttempt = document.getElementById('progress-attempt');
    elements.progressValidation = document.getElementById('progress-validation');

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
 * Show sampling progress
 */
function showSamplingProgress() {
    elements.samplingProgress.style.display = 'block';
    elements.loadingText.textContent = 'Processing with validation...';
}

/**
 * Hide sampling progress
 */
function hideSamplingProgress() {
    elements.samplingProgress.style.display = 'none';
    elements.loadingText.textContent = 'Thinking...';
    // Reset progress
    elements.progressBarFill.style.width = '0%';
    elements.progressPercentage.textContent = '0%';
    elements.progressAttempt.textContent = 'Attempt 0/0';
    elements.progressValidation.textContent = 'Valid: 0/0';
    elements.progressValidation.className = '';
}

/**
 * Update progress bar
 */
function updateProgress(data) {
    if (data.percentage !== undefined) {
        elements.progressBarFill.style.width = `${data.percentage}%`;
        elements.progressPercentage.textContent = `${data.percentage}%`;
    }
    if (data.attempt !== undefined && data.total_attempts !== undefined) {
        elements.progressAttempt.textContent = `Attempt ${data.attempt}/${data.total_attempts}`;
    }
}

/**
 * Update validation status
 */
function updateValidation(data) {
    const validText = `Valid: ${data.valid_count}/${data.total_requirements}`;
    elements.progressValidation.textContent = validText;
    
    // Update color based on status
    elements.progressValidation.className = '';
    if (data.status === 'success') {
        elements.progressValidation.classList.add('success');
    } else if (data.status === 'failed') {
        elements.progressValidation.classList.add('failed');
    }
}

/**
 * Handle sending a message with SSE support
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

    // Try SSE first, fall back to regular POST if it fails
    const useSSE = true; // Can be made configurable
    
    if (useSSE) {
        try {
            await handleSendMessageSSE(message);
        } catch (error) {
            console.error('SSE failed, falling back to regular POST:', error);
            await handleSendMessageFallback(message);
        }
    } else {
        await handleSendMessageFallback(message);
    }
}

/**
 * Handle sending message with SSE streaming
 */
async function handleSendMessageSSE(message) {
    return new Promise((resolve, reject) => {
        let hasProgress = false;
        
        // Reset current message logs
        state.currentMessageLogs = [];
        
        // Create FormData for POST request
        const requestBody = JSON.stringify({
            message: message,
            session_id: state.sessionId
        });

        // Use fetch to POST, then read as SSE stream
        fetch('/chat-stream', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'text/event-stream'
            },
            body: requestBody
        }).then(response => {
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';

            function processStream() {
                reader.read().then(({ done, value }) => {
                    if (done) {
                        setProcessing(false);
                        hideSamplingProgress();
                        elements.messageInput.focus();
                        resolve();
                        return;
                    }

                    // Decode and process SSE data
                    buffer += decoder.decode(value, { stream: true });
                    const lines = buffer.split('\n');
                    buffer = lines.pop() || ''; // Keep incomplete line in buffer

                    for (const line of lines) {
                        if (line.startsWith('data: ')) {
                            try {
                                const eventData = JSON.parse(line.slice(6));
                                
                                // Store log events
                                if (eventData.type === 'progress' ||
                                    eventData.type === 'validation' ||
                                    eventData.type === 'failure') {
                                    state.currentMessageLogs.push(eventData);
                                }
                                
                                handleSSEEvent(eventData);
                                
                                // Show progress UI if we get progress events
                                if (eventData.type === 'progress' || eventData.type === 'validation') {
                                    if (!hasProgress) {
                                        showSamplingProgress();
                                        hasProgress = true;
                                    }
                                }
                            } catch (e) {
                                console.error('Error parsing SSE event:', e);
                            }
                        }
                    }

                    processStream();
                }).catch(error => {
                    console.error('Stream reading error:', error);
                    setProcessing(false);
                    hideSamplingProgress();
                    reject(error);
                });
            }

            processStream();
        }).catch(error => {
            console.error('Fetch error:', error);
            setProcessing(false);
            hideSamplingProgress();
            reject(error);
        });
    });
}

/**
 * Handle SSE events
 */
function handleSSEEvent(event) {
    console.log('SSE Event:', event);
    
    switch (event.type) {
        case 'progress':
            updateProgress(event.data);
            break;
            
        case 'validation':
            updateValidation(event.data);
            break;
            
        case 'failure':
            showError(event.data.message || 'Validation failed');
            break;
            
        case 'complete':
            // Update session ID
            state.sessionId = event.data.session_id;
            
            // Add assistant response to UI with logs
            addMessage(
                'assistant',
                event.data.response,
                event.data.tool_calls,
                event.data.timestamp,
                state.currentMessageLogs.length > 0 ? state.currentMessageLogs : null
            );
            
            // Update status
            updateStatus('Ready', 'success');
            break;
            
        case 'error':
            showError(event.data.message || 'An error occurred');
            updateStatus('Error', 'error');
            break;
    }
}

/**
 * Fallback to regular POST request (non-streaming)
 */
async function handleSendMessageFallback(message) {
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
function addMessage(role, content, toolCalls = [], timestamp = null, logs = null) {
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

    // Add log button for assistant messages with logs
    if (role === 'assistant' && logs && logs.length > 0) {
        const logButton = document.createElement('button');
        logButton.className = 'btn-log';
        logButton.innerHTML = `
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M2 3h12M2 8h12M2 13h12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            </svg>
            Log
        `;
        logButton.onclick = () => toggleMessageLog(messageDiv, logs);
        contentWrapper.appendChild(logButton);
    }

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
        timestamp: timestamp || new Date().toISOString(),
        logs: logs || []
    });
}

/**
 * Toggle message log display
 */
function toggleMessageLog(messageDiv, logs) {
    // Check if log viewer already exists
    let logViewer = messageDiv.querySelector('.log-viewer');
    
    if (logViewer) {
        // Toggle visibility
        if (logViewer.style.display === 'none') {
            logViewer.style.display = 'block';
        } else {
            logViewer.style.display = 'none';
        }
    } else {
        // Create log viewer
        logViewer = document.createElement('div');
        logViewer.className = 'log-viewer';
        
        const logHeader = document.createElement('div');
        logHeader.className = 'log-header';
        logHeader.innerHTML = '<strong>📋 Sampling/Validation Log</strong>';
        logViewer.appendChild(logHeader);
        
        const logContent = document.createElement('div');
        logContent.className = 'log-content';
        
        // Group logs by type
        const progressLogs = logs.filter(l => l.type === 'progress');
        const validationLogs = logs.filter(l => l.type === 'validation');
        const failureLogs = logs.filter(l => l.type === 'failure');
        
        // Display progress logs
        if (progressLogs.length > 0) {
            const progressSection = document.createElement('div');
            progressSection.className = 'log-section';
            progressSection.innerHTML = '<div class="log-section-title">Progress</div>';
            progressLogs.forEach(log => {
                const logEntry = document.createElement('div');
                logEntry.className = 'log-entry';
                logEntry.innerHTML = `
                    <span class="log-icon">⏳</span>
                    <span>Attempt ${log.data.attempt}/${log.data.total_attempts} - ${log.data.percentage}%</span>
                `;
                progressSection.appendChild(logEntry);
            });
            logContent.appendChild(progressSection);
        }
        
        // Display validation logs
        if (validationLogs.length > 0) {
            const validationSection = document.createElement('div');
            validationSection.className = 'log-section';
            validationSection.innerHTML = '<div class="log-section-title">Validation</div>';
            validationLogs.forEach(log => {
                const logEntry = document.createElement('div');
                logEntry.className = 'log-entry';
                const icon = log.data.status === 'success' ? '✅' : '❌';
                const statusClass = log.data.status === 'success' ? 'success' : 'failed';
                logEntry.innerHTML = `
                    <span class="log-icon">${icon}</span>
                    <span class="${statusClass}">${log.data.status.toUpperCase()} - Valid: ${log.data.valid_count}/${log.data.total_requirements}</span>
                `;
                validationSection.appendChild(logEntry);
            });
            logContent.appendChild(validationSection);
        }
        
        // Display failure logs
        if (failureLogs.length > 0) {
            const failureSection = document.createElement('div');
            failureSection.className = 'log-section';
            failureSection.innerHTML = '<div class="log-section-title">Final Status</div>';
            failureLogs.forEach(log => {
                const logEntry = document.createElement('div');
                logEntry.className = 'log-entry failed';
                logEntry.innerHTML = `
                    <span class="log-icon">⚠️</span>
                    <span>${log.data.message}</span>
                `;
                failureSection.appendChild(logEntry);
            });
            logContent.appendChild(failureSection);
        }
        
        // If no logs, show message
        if (logs.length === 0) {
            logContent.innerHTML = '<div class="log-empty">No sampling logs available</div>';
        }
        
        logViewer.appendChild(logContent);
        
        // Insert after message content
        const contentWrapper = messageDiv.querySelector('.message-content');
        contentWrapper.appendChild(logViewer);
    }
    
    scrollToBottom();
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
