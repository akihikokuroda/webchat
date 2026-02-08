"""
Mellea Web Chat Application
A web-based chat interface using Mellea for LLM interactions with MCP tool support.
"""

import asyncio
import json
import logging
import os
import re
import sys
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional
from uuid import uuid4
from queue import Queue
from threading import Lock

import yaml
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

# Add Mellea to path if using local installation
mellea_path = "/Users/akihikokuroda/development/repositories/generative-computing/mellea"
if os.path.exists(mellea_path) and mellea_path not in sys.path:
    sys.path.insert(0, mellea_path)

from mellea import MelleaSession
from mellea.backends import ModelOption, model_ids
from mellea.backends.ollama import OllamaModelBackend
from mellea.backends.openai import OpenAIBackend
from mellea.stdlib.context import ChatContext, SimpleContext
from mellea.stdlib.sampling import RejectionSamplingStrategy

# Load environment variables
load_dotenv()

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)

# Try to import MCP support from local mcp_helpers
try:
    from mcp_helpers import mcp_session_manager, MCPSessionManager
    MCP_AVAILABLE = True
    logger.info("MCP support is available")
except ImportError as e:
    MCP_AVAILABLE = False
    mcp_session_manager = None
    MCPSessionManager = None
    logger.warning(f"MCP support not available: {e}. Install mcp package for MCP integration.")

# FastAPI app
app = FastAPI(title="Mellea Web Chat", version="1.0.0")

# Global state
config: Dict[str, Any] = {}
sessions: Dict[str, MelleaSession] = {}
mcp_managers: Dict[str, Any] = {}

# Directory for storing chat sessions
SESSIONS_DIR = Path("chat_sessions")
SESSIONS_DIR.mkdir(exist_ok=True)

# SSE event queue for streaming progress updates
progress_queues: Dict[str, Queue] = {}
progress_locks: Dict[str, Lock] = {}


class SamplingProgressHandler(logging.Handler):
    """Custom logging handler to capture sampling progress from fancy_logger."""
    
    def __init__(self, session_id: str):
        super().__init__()
        self.session_id = session_id
        self.progress_pattern = re.compile(r'(\d+)%')
        self.validation_pattern = re.compile(r'Valid:\s*(\d+)/(\d+)')
        self.status_pattern = re.compile(r'(FAILED|SUCCESS)')
        self.failure_pattern = re.compile(r'Invoking select_from_failure after (\d+) failed attempts')
        
    def emit(self, record):
        """Process log records and emit SSE events."""
        try:
            message = self.format(record)
            
            # Skip non-fancy_logger messages
            if record.name != 'fancy_logger':
                return
            
            event_data = None
            
            # Parse progress percentage
            progress_match = self.progress_pattern.search(message)
            if progress_match:
                percentage = int(progress_match.group(1))
                # Extract attempt number from tqdm format (e.g., "1/5")
                attempt_match = re.search(r'(\d+)/(\d+)\s+\[', message)
                if attempt_match:
                    attempt = int(attempt_match.group(1))
                    total = int(attempt_match.group(2))
                    event_data = {
                        'type': 'progress',
                        'data': {
                            'percentage': percentage,
                            'attempt': attempt,
                            'total_attempts': total
                        }
                    }
            
            # Parse validation results
            validation_match = self.validation_pattern.search(message)
            status_match = self.status_pattern.search(message)
            if validation_match and status_match:
                valid_count = int(validation_match.group(1))
                total_reqs = int(validation_match.group(2))
                status = status_match.group(1).lower()
                event_data = {
                    'type': 'validation',
                    'data': {
                        'status': status,
                        'valid_count': valid_count,
                        'total_requirements': total_reqs
                    }
                }
            
            # Parse failure message
            failure_match = self.failure_pattern.search(message)
            if failure_match:
                attempts = int(failure_match.group(1))
                event_data = {
                    'type': 'failure',
                    'data': {
                        'message': f'All {attempts} attempts failed',
                        'attempts': attempts
                    }
                }
            
            # Add event to queue if we parsed something
            if event_data and self.session_id in progress_queues:
                with progress_locks.get(self.session_id, Lock()):
                    progress_queues[self.session_id].put(event_data)
                    
        except Exception as e:
            logger.error(f"Error in SamplingProgressHandler: {e}")


def setup_progress_tracking(session_id: str):
    """Set up progress tracking for a session."""
    progress_queues[session_id] = Queue()
    progress_locks[session_id] = Lock()
    
    # Add handler to fancy_logger
    fancy_logger = logging.getLogger('fancy_logger')
    handler = SamplingProgressHandler(session_id)
    handler.setLevel(logging.INFO)
    fancy_logger.addHandler(handler)
    
    return handler


def cleanup_progress_tracking(session_id: str, handler: logging.Handler):
    """Clean up progress tracking for a session."""
    # Remove handler
    fancy_logger = logging.getLogger('fancy_logger')
    fancy_logger.removeHandler(handler)
    
    # Clean up queue and lock
    if session_id in progress_queues:
        del progress_queues[session_id]
    if session_id in progress_locks:
        del progress_locks[session_id]


# Pydantic models
class ChatRequest(BaseModel):
    """Request model for chat endpoint."""
    message: str
    session_id: Optional[str] = None


class ChatResponse(BaseModel):
    """Response model for chat endpoint."""
    response: str
    tool_calls: List[Dict[str, Any]] = []
    session_id: str
    timestamp: str


class SaveSessionRequest(BaseModel):
    """Request model for saving a session."""
    session_id: str
    session_name: Optional[str] = None
    conversation_history: List[Dict[str, Any]] = []


class LoadSessionRequest(BaseModel):
    """Request model for loading a session."""
    session_name: str


class RestoreSessionRequest(BaseModel):
    """Request model for restoring session context."""
    conversation_history: List[Dict[str, Any]]


class HealthResponse(BaseModel):
    """Response model for health check."""
    status: str
    config_loaded: bool
    active_sessions: int
    mcp_tools_enabled: int


def load_config(config_path: str = "config.yaml") -> Dict[str, Any]:
    """Load and parse the configuration file.
    
    Args:
        config_path: Path to the YAML configuration file
        
    Returns:
        Parsed configuration dictionary
        
    Raises:
        FileNotFoundError: If config file doesn't exist
        yaml.YAMLError: If config file is invalid
    """
    logger.info(f"Loading configuration from {config_path}")
    
    if not os.path.exists(config_path):
        raise FileNotFoundError(f"Configuration file not found: {config_path}")
    
    with open(config_path, 'r') as f:
        config_data = yaml.safe_load(f)
    
    # Substitute environment variables in config
    config_data = substitute_env_vars(config_data)
    
    logger.info("Configuration loaded successfully")
    return config_data


def substitute_env_vars(data: Any) -> Any:
    """Recursively substitute environment variables in config.
    
    Replaces ${VAR_NAME} with the value of environment variable VAR_NAME.
    
    Args:
        data: Configuration data (dict, list, or string)
        
    Returns:
        Data with environment variables substituted
    """
    if isinstance(data, dict):
        return {k: substitute_env_vars(v) for k, v in data.items()}
    elif isinstance(data, list):
        return [substitute_env_vars(item) for item in data]
    elif isinstance(data, str) and data.startswith("${") and data.endswith("}"):
        var_name = data[2:-1]
        return os.getenv(var_name, data)
    return data


def create_backend(backend_config: Dict[str, Any]):
    """Create a Mellea backend based on configuration.
    
    Args:
        backend_config: Backend configuration dictionary
        
    Returns:
        Configured Mellea backend instance
        
    Raises:
        ValueError: If backend type is unsupported
    """
    backend_type = backend_config.get("type", "ollama").lower()
    model_id = backend_config.get("model_id", model_ids.IBM_GRANITE_4_MICRO_3B)
    model_options = backend_config.get("model_options", {})
    
    # Convert model options to ModelOption enum
    mellea_options = {}
    if "max_new_tokens" in model_options:
        mellea_options[ModelOption.MAX_NEW_TOKENS] = model_options["max_new_tokens"]
    if "temperature" in model_options:
        mellea_options[ModelOption.TEMPERATURE] = model_options["temperature"]
    
    logger.info(f"Creating {backend_type} backend with model {model_id}")
    
    if backend_type == "ollama":
        return OllamaModelBackend(model_id=model_id, model_options=mellea_options)
    elif backend_type == "openai":
        api_key = os.getenv("OPENAI_API_KEY")
        if not api_key:
            raise ValueError("OPENAI_API_KEY environment variable not set")
        return OpenAIBackend(model_id=model_id, model_options=mellea_options)
    else:
        raise ValueError(f"Unsupported backend type: {backend_type}")


def create_strategy(strategy_config: Optional[Dict[str, Any]]):
    """Create a sampling strategy based on configuration.
    
    Args:
        strategy_config: Strategy configuration dictionary with 'name' and optional 'args'
        
    Returns:
        Configured strategy instance or None if not configured
        
    Raises:
        ValueError: If strategy name is unsupported
    """
    if not strategy_config:
        return None
    
    strategy_name = strategy_config.get("name")
    strategy_args = strategy_config.get("args", {})
    
    if not strategy_name:
        return None
    
    logger.info(f"Creating strategy: {strategy_name} with args: {strategy_args}")
    
    if strategy_name == "RejectionSamplingStrategy":
        return RejectionSamplingStrategy(**strategy_args)
    else:
        raise ValueError(f"Unsupported strategy: {strategy_name}")


async def initialize_mcp_tools(mcp_config: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Initialize MCP tool connections.
    
    Args:
        mcp_config: List of MCP tool configurations
        
    Returns:
        Dictionary of MCP session managers by name
    """
    if not MCP_AVAILABLE:
        logger.warning("MCP support not available, skipping MCP tool initialization")
        return {}
    
    managers = {}
    
    for tool_config in mcp_config:
        if not tool_config.get("enabled", False):
            logger.info(f"MCP tool '{tool_config['name']}' is disabled, skipping")
            continue
        
        name = tool_config["name"]
        server_url = tool_config["server_url"]
        api_key = tool_config.get("api_key", "")
        transport = tool_config.get("transport", "streamable-http")
        
        try:
            logger.info(f"Initializing MCP tool: {name}")
            # Note: MCP managers need to be created in async context
            # We'll store the config and create them on-demand
            managers[name] = {
                "config": tool_config,
                "manager": None  # Will be initialized on first use
            }
            logger.info(f"MCP tool '{name}' configured successfully")
        except Exception as e:
            logger.error(f"Failed to configure MCP tool '{name}': {e}")
    
    return managers


def get_or_create_session(session_id: Optional[str] = None) -> tuple[str, MelleaSession]:
    """Get existing session or create a new one.
    
    Args:
        session_id: Optional session ID to retrieve
        
    Returns:
        Tuple of (session_id, MelleaSession)
    """
    if session_id and session_id in sessions:
        logger.debug(f"Retrieved existing session: {session_id}")
        return session_id, sessions[session_id]
    
    # Create new session
    new_session_id = str(uuid4())
    
    # Get backend configuration and add system prompt if configured
    backend_config = config["backend"].copy()
    system_prompt = config.get("system_prompt")
    
    # Add system prompt to backend model options
    if system_prompt:
        if "model_options" not in backend_config:
            backend_config["model_options"] = {}
        # Don't override if already set in config
        if ModelOption.SYSTEM_PROMPT not in backend_config["model_options"]:
            backend_config["model_options"][ModelOption.SYSTEM_PROMPT] = system_prompt
    
    backend = create_backend(backend_config)
    logger.info(f"Created backend with model: {backend_config.get('model_id', 'unknown')}")
    
    # Choose context type
    context_type = config.get("session", {}).get("context_type", "chat")
    if context_type == "chat":
        ctx = ChatContext()
    else:
        ctx = SimpleContext()
    
    # Create Mellea session
    session = MelleaSession(backend=backend, ctx=ctx)
    
    sessions[new_session_id] = session
    logger.info(f"Created new session: {new_session_id} with model: {backend_config.get('model_id', 'unknown')}")
    
    return new_session_id, session


@app.on_event("startup")
async def startup_event():
    """Initialize application on startup."""
    global config, mcp_managers
    
    try:
        # Load configuration
        config = load_config()
        
        # Initialize MCP tools
        mcp_config = config.get("mcp_tools", [])
        if mcp_config:
            mcp_managers = await initialize_mcp_tools(mcp_config)
            logger.info(f"Initialized {len(mcp_managers)} MCP tool configurations")
        
        logger.info("Application startup complete")
    except Exception as e:
        logger.error(f"Startup failed: {e}")
        raise


@app.on_event("shutdown")
async def shutdown_event():
    """Cleanup on application shutdown."""
    logger.info("Shutting down application")
    sessions.clear()
    mcp_managers.clear()


# Configure CORS
if config.get("server", {}).get("enable_cors", True):
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )


# Mount static files
app.mount("/static", StaticFiles(directory="static"), name="static")


@app.get("/")
async def root():
    """Serve the main HTML page."""
    return FileResponse("static/index.html")


@app.get("/health", response_model=HealthResponse)
async def health_check():
    """Health check endpoint."""
    return HealthResponse(
        status="healthy",
        config_loaded=bool(config),
        active_sessions=len(sessions),
        mcp_tools_enabled=sum(1 for m in mcp_managers.values() if m.get("manager"))
    )


@app.get("/config")
async def get_config():
    """Get current configuration information for display in UI."""
    try:
        backend_config = config.get("backend", {})
        backend_type = backend_config.get("type", "unknown")
        model_id = backend_config.get("model_id", "unknown")
        system_prompt = config.get("system_prompt", "")
        
        # Get UI configuration
        ui_config = config.get("ui", {})
        development = ui_config.get("development", False)
        
        # Get enabled MCP tools
        enabled_tools = []
        mcp_config = config.get("mcp_tools", [])
        for tool_config in mcp_config:
            if tool_config.get("enabled", False):
                enabled_tools.append(tool_config.get("name", "unknown"))
        
        # Get requirements
        requirements = config.get("requirements", [])
        
        # Get strategy
        strategy_config = config.get("strategy")
        strategy_info = None
        if strategy_config:
            strategy_name = strategy_config.get("name", "Unknown")
            strategy_args = strategy_config.get("args", {})
            strategy_info = {
                "name": strategy_name,
                "args": strategy_args
            }
        
        return {
            "backend_type": backend_type,
            "model_id": model_id,
            "system_prompt": system_prompt,
            "enabled_tools": enabled_tools,
            "requirements": requirements,
            "strategy": strategy_info,
            "development": development
        }
    except Exception as e:
        logger.error(f"Error getting config: {e}")
        raise HTTPException(status_code=500, detail=str(e))


class UpdateConfigRequest(BaseModel):
    """Request model for updating configuration."""
    backend_type: Optional[str] = None
    model_id: Optional[str] = None
    requirements: Optional[str] = None
    strategy: Optional[str] = None


@app.post("/update-config")
async def update_config(request: UpdateConfigRequest):
    """Update runtime configuration without saving to file.
    
    Args:
        request: Configuration update request
        
    Returns:
        Success message and whether session was restarted
    """
    global config, sessions
    
    try:
        session_restarted = False
        changes = []
        
        # Update backend type if provided
        if request.backend_type and request.backend_type != "Loading..." and request.backend_type != "None":
            old_backend = config.get("backend", {}).get("type")
            if old_backend != request.backend_type:
                config["backend"]["type"] = request.backend_type
                changes.append(f"backend: {old_backend} -> {request.backend_type}")
                session_restarted = True
        
        # Update model ID if provided
        if request.model_id and request.model_id != "Loading..." and request.model_id != "None":
            old_model = config.get("backend", {}).get("model_id")
            if old_model != request.model_id:
                config["backend"]["model_id"] = request.model_id
                changes.append(f"model: {old_model} -> {request.model_id}")
                session_restarted = True
        
        # Update requirements if provided
        if request.requirements is not None:
            req_text = request.requirements.strip()
            if req_text and req_text != "Loading..." and req_text != "None":
                # Parse requirements - split by comma
                new_reqs = [r.strip() for r in req_text.split(',') if r.strip()]
                config["requirements"] = new_reqs
                changes.append(f"requirements: {len(new_reqs)} items")
            else:
                config["requirements"] = []
                changes.append("requirements: cleared")
        
        # Update strategy if provided
        if request.strategy is not None:
            strat_text = request.strategy.strip()
            if strat_text and strat_text != "Loading..." and strat_text != "None":
                # Parse strategy - format: "StrategyName(arg1=val1, arg2=val2)"
                import re
                match = re.match(r'(\w+)\((.*)\)', strat_text)
                if match:
                    strategy_name = match.group(1)
                    args_str = match.group(2)
                    strategy_args = {}
                    if args_str:
                        for arg in args_str.split(','):
                            if '=' in arg:
                                key, val = arg.split('=', 1)
                                key = key.strip()
                                val = val.strip()
                                # Try to convert to int if possible
                                try:
                                    val = int(val)
                                except ValueError:
                                    pass
                                strategy_args[key] = val
                    config["strategy"] = {"name": strategy_name, "args": strategy_args}
                    changes.append(f"strategy: {strategy_name}")
                else:
                    # Just strategy name without args
                    config["strategy"] = {"name": strat_text, "args": {}}
                    changes.append(f"strategy: {strat_text}")
            else:
                config["strategy"] = None
                changes.append("strategy: cleared")
        
        # Clear all sessions if backend or model changed
        if session_restarted:
            sessions.clear()
            logger.info("Cleared all sessions due to backend/model change")
        
        logger.info(f"Configuration updated: {', '.join(changes)}")
        
        return {
            "message": "Configuration updated successfully",
            "changes": changes,
            "session_restarted": session_restarted
        }
        
    except Exception as e:
        logger.error(f"Error updating configuration: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


async def generate_sse_events(session_id: str, request: ChatRequest):
    """Generate SSE events for chat streaming with progress updates."""
    handler = None
    
    try:
        # Set up progress tracking
        handler = setup_progress_tracking(session_id)
        
        # Get or create session
        _, session = get_or_create_session(session_id)
        
        logger.info(f"Processing message for session {session_id}: {request.message[:50]}...")
        
        # Prepare model options
        model_options = {}
        enable_tool_calls = config.get("session", {}).get("enable_tool_calls", True)
        
        # Get requirements from config
        requirements = config.get("requirements", [])
        
        # Get strategy from config
        strategy_config = config.get("strategy")
        strategy = create_strategy(strategy_config) if strategy_config else None
        
        # Check if we have any enabled MCP tools
        enabled_mcp_tools = [
            tool_config for tool_config in config.get("mcp_tools", [])
            if tool_config.get("enabled", False)
        ]
        
        # Start processing in background and stream progress
        import threading
        result_container = {'result': None, 'error': None, 'tool_calls': []}
        
        def process_message():
            try:
                # If MCP tools are enabled and available, use them
                if MCP_AVAILABLE and enable_tool_calls and enabled_mcp_tools:
                    tool_config = enabled_mcp_tools[0]
                    
                    # Note: This needs to be run in async context
                    # For now, we'll use the non-MCP path for SSE
                    # TODO: Implement async MCP support for SSE
                    pass
                
                # Non-MCP execution
                result = session.instruct(
                    request.message,
                    model_options=model_options if model_options else None,
                    requirements=requirements if requirements else None,
                    strategy=strategy
                )
                
                result_container['result'] = result
                
            except Exception as e:
                result_container['error'] = str(e)
        
        # Start processing in background thread
        thread = threading.Thread(target=process_message)
        thread.start()
        
        # Stream progress events while processing
        while thread.is_alive():
            # Check for progress events
            if session_id in progress_queues:
                try:
                    event = progress_queues[session_id].get(timeout=0.1)
                    yield f"data: {json.dumps(event)}\n\n"
                except:
                    # No events in queue, just wait
                    await asyncio.sleep(0.1)
            else:
                await asyncio.sleep(0.1)
        
        # Wait for thread to complete
        thread.join()
        
        # Check for errors
        if result_container['error']:
            yield f"data: {json.dumps({'type': 'error', 'data': {'message': result_container['error']}})}\n\n"
            return
        
        # Extract response
        result = result_container['result']
        response_text = str(result.value) if hasattr(result, 'value') else str(result)
        
        # Extract tool calls if any
        tool_calls = []
        if hasattr(result, 'tool_calls') and result.tool_calls:
            for tool_name, tool_call in result.tool_calls.items():
                tool_calls.append({
                    "tool": tool_name,
                    "args": dict(tool_call.args) if hasattr(tool_call, 'args') else {},
                    "result": "Tool execution requires MCP support"
                })
        
        # Send completion event
        completion_data = {
            'type': 'complete',
            'data': {
                'response': response_text,
                'tool_calls': tool_calls,
                'session_id': session_id,
                'timestamp': datetime.utcnow().isoformat() + "Z"
            }
        }
        yield f"data: {json.dumps(completion_data)}\n\n"
        
        logger.info(f"Generated response for session {session_id}")
        
    except Exception as e:
        logger.error(f"Error in SSE stream: {e}", exc_info=True)
        yield f"data: {json.dumps({'type': 'error', 'data': {'message': str(e)}})}\n\n"
    
    finally:
        # Clean up progress tracking
        if handler:
            cleanup_progress_tracking(session_id, handler)


@app.post("/chat-stream")
async def chat_stream(request: ChatRequest):
    """Handle chat messages with SSE streaming for progress updates.
    
    Args:
        request: Chat request with message and optional session_id
        
    Returns:
        SSE stream with progress updates and final response
    """
    # Get or create session ID
    session_id = request.session_id or str(uuid4())
    
    return StreamingResponse(
        generate_sse_events(session_id, request),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no"
        }
    )


@app.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):
    """Handle chat messages (non-streaming fallback).
    
    Args:
        request: Chat request with message and optional session_id
        
    Returns:
        Chat response with assistant's reply
        
    Raises:
        HTTPException: If processing fails
    """
    try:
        # Get or create session
        session_id, session = get_or_create_session(request.session_id)
        
        logger.info(f"Processing message for session {session_id}: {request.message[:50]}...")
        
        # Prepare model options
        model_options = {}
        enable_tool_calls = config.get("session", {}).get("enable_tool_calls", True)
        
        # Get requirements from config
        requirements = config.get("requirements", [])
        
        # Get strategy from config
        strategy_config = config.get("strategy")
        strategy = create_strategy(strategy_config) if strategy_config else None
        
        # Check if we have any enabled MCP tools
        enabled_mcp_tools = [
            tool_config for tool_config in config.get("mcp_tools", [])
            if tool_config.get("enabled", False)
        ]
        
        # If MCP tools are enabled and available, use them
        if MCP_AVAILABLE and enable_tool_calls and enabled_mcp_tools:
            # Use the first enabled MCP tool configuration
            tool_config = enabled_mcp_tools[0]
            
            try:
                # Connect to MCP server and execute with tools
                async with mcp_session_manager(
                    server_url=tool_config["server_url"],
                    api_key=tool_config.get("api_key", ""),
                    transport=tool_config.get("transport", "streamable-http")
                ) as mcp_manager:
                    # Add MCP tools to model options
                    tools = mcp_manager.get_tools_for_mellea()
                    model_options[ModelOption.TOOLS] = tools
                    
                    logger.info(f"Passing {len(tools)} tools to Mellea")
                    
                    # Add MCP context to session - critical for tool execution
                    session.ctx = session.ctx.add(mcp_manager.to_cblock())
                    
                    # Note: We need to call instruct WITHOUT tool_calls=True
                    # because Mellea will try to execute tools synchronously
                    # Instead, we'll get the tool calls and execute them ourselves
                    result = session.instruct(
                        request.message,
                        model_options=model_options,
                        requirements=requirements if requirements else None,
                        strategy=strategy,
                        tool_calls=True
                    )
                    
                    # Log the raw result for debugging
                    logger.info(f"LLM Result type: {type(result)}")
                    logger.info(f"LLM Result attributes: {dir(result)}")
                    logger.info(f"LLM Result value: {result.value if hasattr(result, 'value') else result}")
                    
                    # Check for tool calls in result
                    if hasattr(result, 'tool_calls'):
                        logger.info(f"Tool calls found: {result.tool_calls}")
                    else:
                        logger.info("No tool_calls attribute in result")
                    
                    # Extract response
                    response_text = str(result.value) if hasattr(result, 'value') else str(result)
                    
                    # Execute tool calls if any
                    tool_calls = []
                    if hasattr(result, 'tool_calls') and result.tool_calls:
                        for tool_name, tool_call in result.tool_calls.items():
                            logger.info(f"Executing MCP tool: {tool_name}")
                            try:
                                # Call the MCP tool
                                tool_result = await mcp_manager.call_tool_directly(
                                    tool_name, dict(tool_call.args) if hasattr(tool_call, 'args') else {}
                                )
                                
                                # Extract result text
                                result_text = "No result"
                                if hasattr(tool_result, "content") and tool_result.content:
                                    if isinstance(tool_result.content, list) and len(tool_result.content) > 0:
                                        content_item = tool_result.content[0]
                                        if hasattr(content_item, "text"):
                                            result_text = str(content_item.text)
                                        else:
                                            result_text = str(content_item)
                                    else:
                                        result_text = str(tool_result.content)
                                
                                tool_calls.append({
                                    "tool": tool_name,
                                    "args": dict(tool_call.args) if hasattr(tool_call, 'args') else {},
                                    "result": result_text
                                })
                            except Exception as tool_error:
                                logger.error(f"Error executing tool {tool_name}: {tool_error}")
                                tool_calls.append({
                                    "tool": tool_name,
                                    "args": dict(tool_call.args) if hasattr(tool_call, 'args') else {},
                                    "result": f"Error: {str(tool_error)}"
                                })
                    
                    logger.info(f"Generated response for session {session_id}")
                    
                    return ChatResponse(
                        response=response_text,
                        tool_calls=tool_calls,
                        session_id=session_id,
                        timestamp=datetime.utcnow().isoformat() + "Z"
                    )
                    
            except Exception as mcp_error:
                logger.error(f"MCP error: {mcp_error}, falling back to non-MCP mode")
                # Fall through to non-MCP execution
        
        # Non-MCP execution (default)
        result = session.instruct(
            request.message,
            model_options=model_options if model_options else None,
            requirements=requirements if requirements else None,
            strategy=strategy
        )
        
        # Extract response
        response_text = str(result.value) if hasattr(result, 'value') else str(result)
        
        # Extract tool calls if any (though unlikely without MCP)
        tool_calls = []
        if hasattr(result, 'tool_calls') and result.tool_calls:
            for tool_name, tool_call in result.tool_calls.items():
                tool_calls.append({
                    "tool": tool_name,
                    "args": dict(tool_call.args) if hasattr(tool_call, 'args') else {},
                    "result": "Tool execution requires MCP support"
                })
        
        logger.info(f"Generated response for session {session_id}")
        
        return ChatResponse(
            response=response_text,
            tool_calls=tool_calls,
            session_id=session_id,
            timestamp=datetime.utcnow().isoformat() + "Z"
        )
        
    except Exception as e:
        logger.error(f"Error processing chat request: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/reset")
async def reset_session(session_id: Optional[str] = None):
    """Reset a chat session.
    
    Args:
        session_id: Optional session ID to reset (resets all if not provided)
        
    Returns:
        Success message
    """
    if session_id:
        if session_id in sessions:
            del sessions[session_id]
            logger.info(f"Reset session: {session_id}")
            return {"message": f"Session {session_id} reset successfully"}
        else:
            raise HTTPException(status_code=404, detail="Session not found")
    else:
        sessions.clear()
        logger.info("Reset all sessions")
        return {"message": "All sessions reset successfully"}


@app.post("/save-session")
async def save_session(request: SaveSessionRequest):
    """Save a chat session to file.
    
    Args:
        request: Save session request with session_id, optional name, and conversation history
        
    Returns:
        Success message with saved session name
    """
    try:
        session_id = request.session_id
        
        # Generate session name if not provided
        session_name = request.session_name or f"chat_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}"
        
        # Use conversation history from request (sent from frontend)
        conversation_history = request.conversation_history
        
        # Prepare session data
        session_data = {
            "session_id": session_id,
            "session_name": session_name,
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "backend_type": config.get("backend", {}).get("type", "unknown"),
            "model_id": config.get("backend", {}).get("model_id", "unknown"),
            "conversation_history": conversation_history
        }
        
        # Save to file
        session_file = SESSIONS_DIR / f"{session_name}.json"
        with open(session_file, 'w') as f:
            json.dump(session_data, f, indent=2)
        
        logger.info(f"Saved session {session_id} as {session_name} with {len(conversation_history)} messages")
        
        return {
            "message": "Session saved successfully",
            "session_name": session_name,
            "file_path": str(session_file)
        }
        
    except Exception as e:
        logger.error(f"Error saving session: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/load-session")
async def load_session(request: LoadSessionRequest):
    """Load a chat session from file.
    
    Args:
        request: Load session request with session_name
        
    Returns:
        Loaded session data including conversation history
    """
    try:
        session_name = request.session_name
        session_file = SESSIONS_DIR / f"{session_name}.json"
        
        if not session_file.exists():
            raise HTTPException(status_code=404, detail="Session file not found")
        
        # Load session data
        with open(session_file, 'r') as f:
            session_data = json.load(f)
        
        logger.info(f"Loaded session {session_name}")
        
        return {
            "message": "Session loaded successfully",
            "session_data": session_data
        }
        
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Session file not found")
    except Exception as e:
        logger.error(f"Error loading session: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/restore-session")
async def restore_session(request: RestoreSessionRequest):
    """Restore conversation history to a new session context.
    
    Args:
        request: Restore session request with conversation history
        
    Returns:
        New session ID with restored context
    """
    try:
        # Create a new session with restored context
        new_session_id = str(uuid4())
        
        # Get backend configuration
        backend_config = config["backend"].copy()
        system_prompt = config.get("system_prompt")
        
        # Add system prompt to backend model options
        if system_prompt:
            if "model_options" not in backend_config:
                backend_config["model_options"] = {}
            if ModelOption.SYSTEM_PROMPT not in backend_config["model_options"]:
                backend_config["model_options"][ModelOption.SYSTEM_PROMPT] = system_prompt
        
        backend = create_backend(backend_config)
        
        # Choose context type
        context_type = config.get("session", {}).get("context_type", "chat")
        if context_type == "chat":
            ctx = ChatContext()
        else:
            ctx = SimpleContext()
        
        # Create Mellea session
        session = MelleaSession(backend=backend, ctx=ctx)
        
        # Restore conversation history by manually adding to context
        # ChatContext stores messages in a specific format
        for msg in request.conversation_history:
            role = msg.get("role", "user")
            content = msg.get("content", "")
            
            # Directly add to context messages if it's a ChatContext
            if hasattr(ctx, 'messages') and isinstance(ctx.messages, list):
                ctx.messages.append({"role": role, "content": content})
            # For other context types, try add method
            elif hasattr(ctx, 'add'):
                ctx = ctx.add(content)
        
        # Update session context
        session.ctx = ctx
        
        # Store session
        sessions[new_session_id] = session
        
        logger.info(f"Restored session {new_session_id} with {len(request.conversation_history)} messages")
        logger.info(f"Context type: {type(ctx)}, has messages: {hasattr(ctx, 'messages')}")
        if hasattr(ctx, 'messages'):
            logger.info(f"Context messages count: {len(ctx.messages)}")
        
        return {
            "message": "Session context restored successfully",
            "session_id": new_session_id,
            "message_count": len(request.conversation_history)
        }
        
    except Exception as e:
        logger.error(f"Error restoring session: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/list-sessions")
async def list_sessions():
    """List all saved chat sessions.
    
    Returns:
        List of saved session names with metadata
    """
    try:
        saved_sessions = []
        
        for session_file in SESSIONS_DIR.glob("*.json"):
            try:
                with open(session_file, 'r') as f:
                    session_data = json.load(f)
                    saved_sessions.append({
                        "session_name": session_data.get("session_name", session_file.stem),
                        "timestamp": session_data.get("timestamp", ""),
                        "backend_type": session_data.get("backend_type", "unknown"),
                        "model_id": session_data.get("model_id", "unknown"),
                        "message_count": len(session_data.get("conversation_history", []))
                    })
            except Exception as e:
                logger.error(f"Error reading session file {session_file}: {e}")
                continue
        
        # Sort by timestamp (newest first)
        saved_sessions.sort(key=lambda x: x.get("timestamp", ""), reverse=True)
        
        return {
            "sessions": saved_sessions,
            "count": len(saved_sessions)
        }
        
    except Exception as e:
        logger.error(f"Error listing sessions: {e}")
        raise HTTPException(status_code=500, detail=str(e))


if __name__ == "__main__":
    import uvicorn
    
    # Load config to get server settings
    try:
        config = load_config()
        server_config = config.get("server", {})
        host = server_config.get("host", "0.0.0.0")
        port = server_config.get("port", 8000)
        log_level = server_config.get("log_level", "info")
        
        logger.info(f"Starting server on {host}:{port}")
        uvicorn.run(
            "app:app",
            host=host,
            port=port,
            log_level=log_level,
            reload=True
        )
    except Exception as e:
        logger.error(f"Failed to start server: {e}")
        sys.exit(1)

# Made with Bob
