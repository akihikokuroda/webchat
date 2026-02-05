# Mellea Web Chat Interface

A modern web-based chat interface for interacting with Large Language Models using the [Mellea](https://github.com/generative-computing/mellea) library. This application provides a clean, user-friendly UI with support for MCP (Model Context Protocol) tools integration.

## Features

- 🎨 **Modern UI**: Clean, responsive chat interface with real-time updates
- 🤖 **Mellea Integration**: Powered by Mellea's generative programming capabilities
- 🔧 **MCP Tools Support**: Connect to external MCP servers for extended functionality
- 💬 **Conversation History**: Maintains chat context across messages
- ⚙️ **Configurable**: Easy YAML-based configuration for models, prompts, and tools
- 🚀 **Fast & Async**: Built with FastAPI for high-performance async operations

## Prerequisites

- Python 3.10 or higher
- [Ollama](https://ollama.com/) installed and running (for local models)
- Mellea library (local installation from the repository)

## Installation

### 1. Clone or Navigate to the Project

```bash
cd /Users/akihikokuroda/development/repositories/akihikokuroda/app-sample/webchat
```

### 2. Create a Virtual Environment

```bash
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
```

### 3. Install Dependencies

```bash
# Install required packages
pip install -r requirements.txt

# Install Mellea from local repository (main branch - without MCP)
pip install -e /Users/akihikokuroda/development/repositories/generative-computing/mellea

# OR install from mcptool branch (with MCP support)
# cd /Users/akihikokuroda/development/repositories/generative-computing/mellea
# git checkout mcptool
# pip install -e .
```

**Note:** MCP (Model Context Protocol) integration is only available in the `mcptool` branch. The application will work without MCP support, but MCP tools will be disabled.

### 4. Configure the Application

Edit `config.yaml` to customize:
- Backend type and model
- System prompt
- MCP tools (if needed)
- Server settings

See [Configuration](#configuration) section for details.

## Quick Start

### 1. Start Ollama (if using local models)

```bash
ollama serve
```

Make sure you have the model downloaded:
```bash
ollama pull ibm-granite/granite-3.3-8b-instruct
```

### 2. Run the Application

```bash
python app.py
```

The server will start on `http://localhost:8000`

### 3. Open in Browser

Navigate to `http://localhost:8000` in your web browser.

## Configuration

The application is configured via `config.yaml`. Here's a breakdown of the configuration options:

### Backend Configuration

```yaml
backend:
  type: "ollama"  # Options: ollama, openai, watsonx, huggingface
  model_id: "ibm-granite/granite-3.3-8b-instruct"
  model_options:
    max_new_tokens: 500
    temperature: 0.7
```

**Supported Backend Types:**
- `ollama`: Local models via Ollama
- `openai`: OpenAI API (requires `OPENAI_API_KEY` environment variable)
- `watsonx`: IBM watsonx.ai
- `huggingface`: Hugging Face models

### System Prompt

Define the assistant's behavior and personality:

```yaml
system_prompt: |
  You are a helpful AI assistant powered by Mellea. You have access to various tools
  that can help you answer questions and perform tasks.
```

### MCP Tools Configuration

Configure external MCP servers for additional capabilities:

```yaml
mcp_tools:
  - name: "github_copilot"
    server_url: "https://api.githubcopilot.com/mcp/"
    api_key: "${GITHUB_COPILOT_API_KEY}"  # Uses environment variable
    transport: "streamable-http"  # Options: streamable-http, sse
    enabled: false  # Set to true to enable
```

**Transport Types:**
- `streamable-http`: Bidirectional HTTP streaming (e.g., GitHub Copilot)
- `sse`: Server-Sent Events for unidirectional streaming

### Session Configuration

```yaml
session:
  context_type: "chat"  # Options: chat, simple
  enable_tool_calls: true
  max_history: 50  # Maximum conversation turns to maintain
```

**Context Types:**
- `chat`: Maintains conversation history (recommended)
- `simple`: Stateless, each request is independent

### UI Configuration

```yaml
ui:
  title: "Mellea Chat Interface"
  placeholder: "Type your message here..."
  max_display_messages: 100
  enable_markdown: true
```

### Server Configuration

```yaml
server:
  host: "0.0.0.0"  # Bind to all interfaces
  port: 8000
  enable_cors: true  # Enable CORS for development
  log_level: "info"  # Options: debug, info, warning, error
```

## Environment Variables

For sensitive information like API keys, use environment variables:

```bash
# Create a .env file
echo "GITHUB_COPILOT_API_KEY=your_api_key_here" > .env
echo "OPENAI_API_KEY=your_openai_key_here" >> .env
```

The application automatically loads variables from `.env` file.

## Project Structure

```
webchat/
├── app.py                  # FastAPI backend server
├── config.yaml             # Configuration file
├── requirements.txt        # Python dependencies
├── README.md              # This file
├── .env                   # Environment variables (create this)
├── static/
│   ├── index.html         # Frontend HTML
│   ├── style.css          # Styling
│   └── script.js          # Frontend JavaScript
└── .venv/                 # Virtual environment (created during setup)
```

## API Endpoints

### `GET /`
Serves the main chat interface.

### `POST /chat`
Send a chat message and receive a response.

**Request:**
```json
{
  "message": "Your message here",
  "session_id": "optional-session-id"
}
```

**Response:**
```json
{
  "response": "Assistant's response",
  "tool_calls": [],
  "session_id": "session-id",
  "timestamp": "2026-02-04T19:00:00Z"
}
```

### `GET /health`
Check server health and status.

**Response:**
```json
{
  "status": "healthy",
  "config_loaded": true,
  "active_sessions": 2,
  "mcp_tools_enabled": 0
}
```

### `POST /reset`
Reset a conversation session.

**Request:**
```json
{
  "session_id": "optional-session-id"
}
```

## Usage Examples

### Basic Chat

1. Type your message in the input field
2. Press Enter or click the Send button
3. Wait for the assistant's response
4. Continue the conversation

### Keyboard Shortcuts

- `Enter`: Send message
- `Shift + Enter`: New line in message
- Click Reset button: Clear conversation

### Using Different Models

Edit `config.yaml` to change the model:

```yaml
backend:
  type: "ollama"
  model_id: "llama2"  # or any other Ollama model
```

Then restart the server.

### Enabling MCP Tools

1. Set up your MCP server or get access to an existing one
2. Edit `config.yaml`:
   ```yaml
   mcp_tools:
     - name: "my_tools"
       server_url: "http://localhost:3000/sse"
       api_key: ""
       transport: "sse"
       enabled: true  # Enable the tool
   ```
3. Restart the server
4. The assistant will have access to the MCP tools

## Troubleshooting

### Server Won't Start

**Problem:** Import errors or module not found

**Solution:** Make sure Mellea is installed:
```bash
pip install -e /Users/akihikokuroda/development/repositories/generative-computing/mellea
```

### Cannot Connect to Ollama

**Problem:** "Connection refused" errors

**Solution:** 
1. Make sure Ollama is running: `ollama serve`
2. Check if the model is downloaded: `ollama list`
3. Download if needed: `ollama pull ibm-granite/granite-3.3-8b-instruct`

### MCP Tools Not Working

**Problem:** MCP tools are not being called

**Solution:**
1. Verify the MCP server is running and accessible
2. Check the `enabled: true` flag in config.yaml
3. Verify API keys are set correctly in environment variables
4. Check server logs for connection errors

### Slow Responses

**Problem:** Assistant takes too long to respond

**Solution:**
1. Use a smaller model (e.g., granite-3.3-8b instead of larger models)
2. Reduce `max_new_tokens` in config.yaml
3. Ensure your system has adequate resources

## Development

### Running in Development Mode

The server runs with auto-reload enabled by default:

```bash
python app.py
```

Any changes to `app.py` will automatically restart the server.

### Modifying the Frontend

Edit files in the `static/` directory:
- `index.html`: Structure
- `style.css`: Styling
- `script.js`: Functionality

Refresh your browser to see changes (no server restart needed).

### Adding Custom Features

1. **Backend**: Modify `app.py` to add new endpoints or functionality
2. **Frontend**: Update `static/script.js` for new UI features
3. **Configuration**: Add new options to `config.yaml` and update the loading logic

## Advanced Usage

### Using OpenAI Backend

```yaml
backend:
  type: "openai"
  model_id: "gpt-4"
  model_options:
    max_new_tokens: 1000
    temperature: 0.7
```

Set your API key:
```bash
export OPENAI_API_KEY="your-key-here"
```

### Custom System Prompts

Create specialized assistants by modifying the system prompt:

```yaml
system_prompt: |
  You are a Python programming expert. Help users write clean, efficient Python code.
  Always explain your reasoning and provide examples when helpful.
```

### Session Management

Sessions are automatically created and managed. Each browser tab gets its own session ID, maintaining separate conversation contexts.

## Contributing

This is a sample application. Feel free to:
- Modify the code for your needs
- Add new features
- Improve the UI/UX
- Integrate additional MCP tools

## License

This project uses the Mellea library, which is licensed under the Apache License 2.0.

## Resources

- [Mellea Documentation](https://mellea.ai/)
- [Mellea GitHub](https://github.com/generative-computing/mellea)
- [Model Context Protocol](https://modelcontextprotocol.io/)
- [FastAPI Documentation](https://fastapi.tiangolo.com/)
- [Ollama](https://ollama.com/)

## Support

For issues related to:
- **Mellea**: Check the [Mellea GitHub repository](https://github.com/generative-computing/mellea)
- **This application**: Review the code and configuration
- **MCP integration**: Refer to the MCP documentation and Mellea's MCP examples

---

**Built with ❤️ using Mellea**