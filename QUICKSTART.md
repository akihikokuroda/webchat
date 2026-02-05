# Quick Start Guide

Get up and running with Mellea Web Chat in 5 minutes!

## Prerequisites

- Python 3.10+
- [Ollama](https://ollama.com/) installed

## Installation (Automated)

```bash
# Run the setup script
./setup.sh

# Or manually:
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pip install -e /Users/akihikokuroda/development/repositories/generative-computing/mellea
```

## Start the Application

### 1. Start Ollama

```bash
# In a separate terminal
ollama serve

# Pull the model (first time only)
ollama pull ibm-granite/granite-3.3-8b-instruct
```

### 2. Run the Web Chat

```bash
# Activate virtual environment (if not already active)
source .venv/bin/activate

# Start the server
python app.py
```

### 3. Open in Browser

Navigate to: **http://localhost:8000**

## Basic Usage

1. **Type a message** in the input field at the bottom
2. **Press Enter** to send (or click the send button)
3. **Wait for response** from the AI assistant
4. **Continue chatting** - conversation history is maintained
5. **Click Reset** to start a new conversation

## Keyboard Shortcuts

- `Enter` - Send message
- `Shift + Enter` - New line in message

## Configuration

Edit `config.yaml` to customize:

```yaml
backend:
  type: "ollama"
  model_id: "ibm-granite/granite-3.3-8b-instruct"

system_prompt: |
  Your custom system prompt here
```

## Troubleshooting

### "Cannot connect to server"
- Make sure you ran `python app.py`
- Check that port 8000 is not in use

### "Connection refused" (Ollama)
- Start Ollama: `ollama serve`
- Verify model is downloaded: `ollama list`

### Import errors
- Activate virtual environment: `source .venv/bin/activate`
- Install Mellea: `pip install -e /path/to/mellea`

## Next Steps

- Read the full [README.md](README.md) for detailed documentation
- Customize the system prompt in `config.yaml`
- Try different models by changing `model_id`
- Enable MCP tools for extended functionality

## Common Commands

```bash
# Start the application
python app.py

# Install dependencies
pip install -r requirements.txt

# Check Ollama models
ollama list

# Pull a new model
ollama pull llama2

# View logs
# Logs appear in the terminal where you ran python app.py
```

## Support

For issues:
1. Check the [README.md](README.md) troubleshooting section
2. Review the [Mellea documentation](https://mellea.ai/)
3. Check Ollama is running: `ps aux | grep ollama`

---

**Happy chatting! 🚀**