#!/bin/bash
# Setup script for Mellea Web Chat

set -e

echo "🚀 Setting up Mellea Web Chat..."
echo ""

# Check Python version
echo "📋 Checking Python version..."
python_version=$(python3 --version 2>&1 | awk '{print $2}')
echo "   Found Python $python_version"

# Create virtual environment
echo ""
echo "🔧 Creating virtual environment..."
if [ ! -d ".venv" ]; then
    python3 -m venv .venv
    echo "   ✓ Virtual environment created"
else
    echo "   ✓ Virtual environment already exists"
fi

# Activate virtual environment
echo ""
echo "🔌 Activating virtual environment..."
source .venv/bin/activate

# Upgrade pip
echo ""
echo "📦 Upgrading pip..."
pip install --upgrade pip > /dev/null 2>&1

# Install requirements
echo ""
echo "📚 Installing dependencies..."
pip install -r requirements.txt

# Install Mellea from local repository
echo ""
echo "🧠 Installing Mellea from local repository..."
MELLEA_PATH="/Users/akihikokuroda/development/repositories/generative-computing/mellea"
if [ -d "$MELLEA_PATH" ]; then
    pip install -e "$MELLEA_PATH"
    echo "   ✓ Mellea installed successfully"
else
    echo "   ⚠️  Warning: Mellea repository not found at $MELLEA_PATH"
    echo "   Please install Mellea manually or update the path in setup.sh"
fi

# Create .env file if it doesn't exist
echo ""
echo "🔐 Setting up environment variables..."
if [ ! -f ".env" ]; then
    cp .env.example .env
    echo "   ✓ Created .env file from template"
    echo "   ⚠️  Please edit .env and add your API keys"
else
    echo "   ✓ .env file already exists"
fi

# Check if Ollama is running
echo ""
echo "🔍 Checking Ollama status..."
if command -v ollama &> /dev/null; then
    if pgrep -x "ollama" > /dev/null; then
        echo "   ✓ Ollama is running"
    else
        echo "   ⚠️  Ollama is installed but not running"
        echo "   Start it with: ollama serve"
    fi
else
    echo "   ⚠️  Ollama not found"
    echo "   Install from: https://ollama.com/"
fi

echo ""
echo "✅ Setup complete!"
echo ""
echo "📝 Next steps:"
echo "   1. Edit .env file with your API keys (if needed)"
echo "   2. Edit config.yaml to customize settings"
echo "   3. Make sure Ollama is running: ollama serve"
echo "   4. Start the application: python app.py"
echo ""
echo "🌐 The application will be available at: http://localhost:8000"
echo ""

# Made with Bob
