# Chat with Websites - RAG-Powered Chrome Extension

A Chrome extension that enables intelligent conversations with any webpage using Retrieval-Augmented Generation (RAG). Ask questions about the content of any website and get AI-powered answers with source highlighting.

![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-blue)
![FastAPI](https://img.shields.io/badge/FastAPI-0.100+-green)
![Python](https://img.shields.io/badge/Python-3.8+-blue)

## 🎯 Features

- **Intelligent Webpage Analysis**: Automatically extracts and processes visible text from any webpage
- **RAG-Powered Q&A**: Ask questions about webpage content and get contextual answers
- **Semantic Chunking**: Uses advanced semantic chunking for better context understanding
- **Source Highlighting**: Automatically highlights relevant source text on the webpage
- **Tab-Based Sessions**: Maintains separate chat sessions for each browser tab
- **Chat Persistence**: Saves chat history per tab using Chrome storage
- **Smart Caching**: Detects page changes and only recreates query engines when needed
- **Modern UI**: Beautiful, dark-themed chat interface with smooth animations

## 🏗️ Architecture

This project consists of two main components:

### 1. Chrome Extension (`EXTENSION/`)
- **Content Script** (`fetch.js`): Extracts text from webpages and handles text highlighting
- **Popup UI** (`main.html`, `Script.js`, `style.css`): Chat interface and extension logic
- **Manifest** (`manifest.json`): Extension configuration

### 2. FastAPI Backend (`Rag_API/`)
- **RAG Engine** (`app.py`): Semantic chunking and query engine creation
- **API Server** (`Fast_api.py`): RESTful API endpoints for query processing

## 🛠️ Tech Stack

### Frontend (Chrome Extension)
- **Manifest V3**: Latest Chrome extension standard
- **Vanilla JavaScript**: No framework dependencies
- **Chrome Storage API**: For chat persistence
- **Chrome Tabs API**: For tab management

### Backend (FastAPI)
- **FastAPI**: Modern Python web framework
- **LlamaIndex**: RAG framework for document processing
- **Ollama**: Local LLM inference (qwen3:1.7b)
- **HuggingFace Embeddings**: `all-mpnet-base-v2` for semantic embeddings
- **Semantic Chunking**: Advanced text segmentation based on meaning

## 📋 Prerequisites

Before you begin, ensure you have:

- **Python 3.8+** installed
- **Chrome/Chromium browser**
- **Ollama** installed and running with `qwen3:1.7b` model
  ```bash
  # Install Ollama from https://ollama.ai
  ollama pull qwen3:1.7b
  ```
- **Git** (for cloning the repository)

## 🚀 Installation

### Step 1: Clone the Repository

```bash
git clone https://github.com/yourusername/chat_with_websites_ext.git
cd chat_with_websites_ext
```

### Step 2: Set Up the Backend API

1. Navigate to the API directory:
   ```bash
   cd Rag_API
   ```

2. Create a virtual environment (recommended):
   ```bash
   python -m venv venv
   
   # On Windows
   venv\Scripts\activate
   
   # On macOS/Linux
   source venv/bin/activate
   ```

3. Install dependencies:
   ```bash
   pip install -r requirments.txt
   ```
   
   **Note**: The requirements file lists dependencies. You may need to install them individually:
   ```bash
   pip install sentence-transformers torch numpy==1.26.4
   pip install llama-index-core llama-index-embeddings-huggingface llama-index-llms-ollama
   pip install fastapi uvicorn
   ```

4. Configure embedding model cache (optional):
   - The code uses `D:\HF_models` as cache folder by default
   - You can modify this in `app.py` line 17 if needed

5. Start the FastAPI server:
   ```bash
   uvicorn Fast_api:app --reload --host 127.0.0.1 --port 8000
   ```
   
   The API will be available at `http://127.0.0.1:8000`

### Step 3: Install the Chrome Extension

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable **Developer mode** (toggle in top-right corner)
3. Click **Load unpacked**
4. Select the `EXTENSION` folder from this repository
5. The extension icon should appear in your Chrome toolbar

## 📖 Usage

### Starting the Application

1. **Start the Backend API**:
   ```bash
   cd Rag_API
   uvicorn Fast_api:app --reload --host 127.0.0.1 --port 8000
   ```

2. **Ensure Ollama is Running**:
   ```bash
   ollama serve
   ```

3. **Open Chrome** and navigate to any webpage

4. **Click the Extension Icon** in your Chrome toolbar

5. **Wait for Initialization**: The extension will:
   - Extract text from the current webpage
   - Create a query engine for that page
   - Display "Query engine initialized successfully!"

6. **Start Chatting**: Type your questions about the webpage content and press Enter or click the send button

### Features in Action

- **Automatic Text Extraction**: The extension intelligently filters out navigation, ads, and scripts
- **Source Highlighting**: Relevant text from the webpage is automatically highlighted in yellow
- **Tab Isolation**: Each browser tab maintains its own chat session
- **Chat History**: Your conversations persist even after closing and reopening the extension

## 🔌 API Endpoints

### `GET /`
Health check endpoint.

**Response**:
```json
{
  "message": "RAG API made by r4m4 ;)",
  "status": "running"
}
```

### `POST /create_query_engine`
Creates a new RAG query engine for a session.

**Request Body**:
```json
{
  "session_id": 123,
  "context": "Full webpage text content..."
}
```

**Response**:
```json
{
  "status": "created",
  "message": "Query engine created for session 123",
  "session_id": 123
}
```

### `POST /response`
Queries the RAG engine and returns an answer with sources.

**Request Body**:
```json
{
  "session_id": 123,
  "query": "What is this page about?"
}
```

**Response**:
```json
{
  "session_id": 123,
  "query": "What is this page about?",
  "answer": "This page discusses...",
  "sources": [
    {
      "chunk_id": 1,
      "score": 0.85,
      "content": "Relevant text chunk..."
    }
  ]
}
```

### `POST /delete_query_engine`
Deletes a query engine session.

**Request Body**:
```json
{
  "session_id": 123,
  "context": ""
}
```

**Note**: This endpoint has a known issue - it expects `QueryEngineData` but should accept just `session_id`.

## 📁 Project Structure

```
chat_with_websites_ext/
│
├── EXTENSION/                    # Chrome Extension
│   ├── manifest.json            # Extension configuration
│   ├── main.html                # Popup UI HTML
│   ├── Script.js                # Main extension logic
│   ├── fetch.js                 # Content script for text extraction
│   ├── style.css                # Popup styling
│   ├── icon.png                 # Extension icon
│   └── icon2.png                # Extension icon (active)
│
└── Rag_API/                      # FastAPI Backend
    ├── app.py                   # RAG engine logic
    ├── Fast_api.py              # FastAPI endpoints
    └── requirments.txt          # Python dependencies
```

## ⚙️ Configuration

### Backend Configuration

**Embedding Model** (`app.py`):
- Default: `sentence-transformers/all-mpnet-base-v2`
- Cache folder: `D:\HF_models` (modify as needed)

**LLM Configuration** (`app.py`):
- Model: `qwen3:1.7b` (Ollama)
- Request timeout: 120 seconds
- Similarity top-k: 3 chunks
- Similarity cutoff: 0.5

**Semantic Chunking** (`app.py`):
- Buffer size: 1
- Breakpoint percentile threshold: 35

### Extension Configuration

**API Endpoint** (`Script.js`):
- Default: `http://127.0.0.1:8000`
- Timeout: 60 seconds

**Text Extraction Limits** (`fetch.js`):
- Max text length: 100,000 characters
- Max highlights: 50 instances

## 🐛 Troubleshooting

### Extension Issues

**"Could not access the current tab"**
- Refresh the webpage and try again
- Ensure the extension has proper permissions

**"Failed to get page text"**
- The content script may not have loaded
- Refresh the page and reopen the extension

**"Request timed out"**
- Check if the FastAPI server is running
- Verify Ollama is running and the model is available
- Increase timeout in `Script.js` if needed

### Backend Issues

**"Module not found" errors**
- Ensure all dependencies are installed: `pip install -r requirments.txt`
- Check that you're using the correct Python environment

**"Ollama connection error"**
- Verify Ollama is running: `ollama serve`
- Check that `qwen3:1.7b` model is installed: `ollama list`
- Install if missing: `ollama pull qwen3:1.7b`

**"Embedding model download issues"**
- The first run will download the embedding model (~420MB)
- Ensure you have internet connection and sufficient disk space
- Modify cache folder path in `app.py` if needed

**Port already in use**
- Change the port: `uvicorn Fast_api:app --reload --port 8001`
- Update API_BASE_URL in `Script.js` accordingly

## 🔧 Development

### Modifying the Extension

1. Make changes to files in `EXTENSION/`
2. Go to `chrome://extensions/`
3. Click the refresh icon on the extension card
4. Test your changes

### Modifying the Backend

1. Make changes to files in `Rag_API/`
2. The server will auto-reload if started with `--reload` flag
3. Check terminal for any errors

### Testing Different LLM Models

Edit `app.py` line 32:
```python
Settings.llm = Ollama(
    model="your-model-name",  # Change this
    request_timeout=120.0,
    thinking=False
)
```

Ensure the model is available in Ollama:
```bash
ollama pull your-model-name
```

## 📝 Notes

- The extension uses tab IDs as session IDs for query engine management
- Page content is hashed (SHA-256) to detect changes and avoid unnecessary engine recreation
- Chat history is stored in Chrome's local storage and persists across browser sessions
- The content script filters out navigation, ads, scripts, and hidden elements for cleaner text extraction

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## 📄 License

This project is open source and available under the MIT License.

## 👤 Author

Created by r4m4

## 🙏 Acknowledgments

- **LlamaIndex** for the RAG framework
- **Ollama** for local LLM inference
- **HuggingFace** for embedding models
- **FastAPI** for the modern Python web framework

---

**Happy Chatting! 🤖💬**

