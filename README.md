# GitContext ⚡ – AI-Powered RAG Developer Copilot

[![Python](https://img.shields.io/badge/Python-3.10%2B-blue.svg?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115%2B-009688.svg?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-18%2B-61DAFB.svg?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5%2B-3178C6.svg?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-5%2B-646CFF.svg?logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4%2B-38B2AC.svg?logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Gemini](https://img.shields.io/badge/Google_Gemini-3.5_Flash-4285F4.svg?logo=google&logoColor=white)](https://aistudio.google.com/)
[![Qdrant](https://img.shields.io/badge/Qdrant-Local_Embedded-DC2626.svg?logo=qdrant&logoColor=white)](https://qdrant.tech/)

GitContext is an AI-powered Developer Copilot and Codebase Q&A engine built on a **Hybrid Retrieval-Augmented Generation (RAG)** architecture. Developers can provide any public GitHub repository URL, ingest and index its source code, explore its directory tree, and ask deep architectural and implementation questions with precise line-level citations.

---

## 📑 Table of Contents

- [Key Features](#-key-features)
- [Architecture & RAG Pipeline](#-architecture--rag-pipeline)
  - [1. Repository Ingestion & Code Indexing](#1-repository-ingestion--code-indexing)
  - [2. Hybrid Retrieval & Generation Pipeline](#2-hybrid-retrieval--generation-pipeline)
- [Technology Stack](#-technology-stack)
- [Project Directory Structure](#-project-directory-structure)
- [Getting Started](#-getting-started)
  - [Prerequisites](#prerequisites)
  - [Step 1: Clone the Repository](#step-1-clone-the-repository)
  - [Step 2: Backend Setup & Configuration](#step-2-backend-setup--configuration)
  - [Step 3: Frontend Setup & Configuration](#step-3-frontend-setup--configuration)
- [Running the Application](#-running-the-application)
- [API Reference](#-api-reference)
- [Configuration Reference](#-configuration-reference)
- [Testing & Verification](#-testing--verification)
- [Security & Privacy](#-security--privacy)

---

## ✨ Key Features

- **Dual-Mode Repository Ingestion**:
  - Clones repositories using Git CLI if available.
  - Automatically falls back to high-speed in-memory HTTP archive streaming extraction via GitHub zipballs (`codeload.github.com`), requiring no Git installation on the host system.
- **Intelligent Source Code Chunking**:
  - Language-aware file parsing filtering binaries, build outputs, lock files, and minified code.
  - Windowed chunking with configurable overlap, contextual file-header injection, and line-range tracking (`start_line` to `end_line`) for pinpoint citations.
- **Hybrid Retrieval System (Dense + Sparse)**:
  - **Dense Semantic Retrieval**: Generates 384-dimensional normalized vector embeddings with `sentence-transformers/all-MiniLM-L6-v2`, indexed in a local embedded **Qdrant** database with Cosine similarity.
  - **Sparse Lexical Search**: Tokenizes code identifiers and symbols with **BM25 Okapi** (`rank-bm25`) for exact keyword, class, method, and variable matching.
  - **Reciprocal Rank Fusion (RRF)**: Merges dense and sparse result rankings using rank normalization ($k=60$), eliminating retrieval blind spots.
- **Grounded AI Answers with Gemini**:
  - Powered by Google Gemini (`gemini-3.5-flash-lite` / `gemini-3.8-flash` via the official `google-genai` SDK).
  - Grounded prompt engineering forces the model to cite exact source files and line numbers.
  - Multi-model resilience and fallback routing prevent service interruptions.
- **Modern Developer Dashboard**:
  - Real-time indexing progress polling with stage tracking.
  - Collapsible repository file tree explorer.
  - Interactive source code viewer modal with line-range highlighting for verified citations.
  - Markdown-rendered chat responses with clickable citation pills.

---

## 🏗 Architecture & RAG Pipeline

```
                                  +-------------------------------------------------+
                                  |            React + Vite + TypeScript            |
                                  |            Modern Developer Dashboard           |
                                  +-----------------------+-------------------------+
                                                          | HTTP REST API
                                                          v
                                  +-------------------------------------------------+
                                  |                 FastAPI Backend                 |
                                  |               (Uvicorn ASGI Server)             |
                                  +-----+-------------------------------------+-----+
                                        |                                     |
                         [ Ingestion / Indexing ]                     [ Hybrid RAG Query ]
                                        |                                     |
                                        v                                     v
+-----------------------------+  +--------------+               +-----------------------------+
|   GitHub Repository URL     |  | In-Memory    |               | User Natural Language Query |
| (git clone / zip streaming) |->| Code Chunker |               +--------------+--------------+
+-----------------------------+  +-------+------+                              |
                                         |                                     |
               +-------------------------+-------------------------+           |
               |                                                   |           |
               v                                                   v           v
     +-------------------+                               +-------------------+ |
     | Sentence          |                               | BM25 Tokenizer    | |
     | Transformers      |                               | & Lexical Index   | |
     | (all-MiniLM-L6-v2)|                               | (rank-bm25)       | |
     +---------+---------+                               +---------+---------+ |
               |                                                   |           |
               v                                                   v           |
     +-------------------+                               +-------------------+ |
     | Embedded Qdrant   |                               | BM25 Corpus &     | |
     | Vector Database   |                               | Inverted Index    | |
     +---------+---------+                               +---------+---------+ |
               |                                                   |           |
               +-------------------------+-------------------------+           |
                                         |                                     |
                                         +-----------------[ Reciprocal Rank ]-+
                                                           [  Fusion (RRF)   ]
                                                                   |
                                                                   v
                                                     +---------------------------+
                                                     | Top-K Unified Candidates  |
                                                     | (Source Chunks + Lines)   |
                                                     +-------------+-------------+
                                                                   |
                                                                   v
                                                     +---------------------------+
                                                     | Google Gemini 3.5 Flash   |
                                                     | Grounded Synthesis Engine |
                                                     +-------------+-------------+
                                                                   |
                                                                   v
                                                     +---------------------------+
                                                     | Answer with Interactive   |
                                                     | Line-Level Citations      |
                                                     +---------------------------+
```

### 1. Repository Ingestion & Code Indexing
1. User provides a GitHub URL (`https://github.com/owner/repo`).
2. Backend checks if the repository exists and begins background asynchronous ingestion.
3. GitContext extracts all supported text/source files (`.py`, `.ts`, `.tsx`, `.js`, `.jsx`, `.go`, `.rs`, `.java`, `.cpp`, `.md`, etc.) while ignoring binaries, lockfiles, and `.git` folders.
4. Each file is split into code chunks with header metadata preserving filename, module path, and exact starting/ending line numbers.
5. Chunks are simultaneously embedded via `all-MiniLM-L6-v2` into a local Qdrant collection and indexed into a BM25 inverted index persisted to disk.

### 2. Hybrid Retrieval & Generation Pipeline
1. When a user asks a question, the query is dispatched simultaneously to:
   - **Dense Retriever**: Computes the query embedding and retrieves top-$K$ semantic neighbors from Qdrant.
   - **Sparse Retriever**: Tokenizes the query and retrieves top-$K$ lexical matches from the BM25 index.
2. **Reciprocal Rank Fusion (RRF)** calculates a unified score for every document $d$:
   $$\text{RRF\_Score}(d) = \sum_{m \in \{\text{dense}, \text{sparse}\}} \frac{1}{k + \text{Rank}_m(d)}$$
   *(Default smoothing factor $k = 60$)*.
3. The top reranked chunks are assembled into a structured context prompt with line numbers.
4. Gemini generates a concise, accurate response citing relevant file paths and line ranges.

---

## 💻 Technology Stack

| Layer | Technology | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Backend Framework** | FastAPI | `0.115+` | High-performance asynchronous REST API |
| **Server** | Uvicorn | `0.32+` | ASGI web server with auto-reload |
| **AI / LLM** | Google Gemini | `gemini-3.5-flash-lite` | Code reasoning and grounded synthesis |
| **LLM SDK** | `google-genai` | `1.0+` | Official Google GenAI Python SDK |
| **Dense Embeddings** | Sentence Transformers | `all-MiniLM-L6-v2` | 384-dimensional local dense code embeddings |
| **Deep Learning** | PyTorch | `2.2+` | Local tensor and embedding inference engine |
| **Vector DB** | Qdrant (Embedded) | `1.12+` | Local embedded disk-persisted vector store |
| **Sparse Search** | `rank-bm25` | `0.2.2` | BM25 Okapi keyword search index |
| **Data Validation** | Pydantic v2 | `2.9+` | Request/response data models & settings |
| **Frontend Framework**| React | `18.3+` | Declarative component UI |
| **Language** | TypeScript | `5.5+` | Type-safe frontend client development |
| **Build Tool** | Vite | `5.4+` | Fast frontend bundling and HMR dev server |
| **Styling** | Tailwind CSS | `3.4+` | Modern dark-themed utility-first CSS |
| **Icons** | Lucide React | `0.454+` | Clean, modern developer UI icons |
| **HTTP Client** | Axios | `1.7+` | Frontend API client with error handling |

---

## 📁 Project Directory Structure

```text
GitContext/
├── backend/
│   ├── app/
│   │   ├── api/v1/
│   │   │   ├── endpoints/
│   │   │   │   ├── chat.py             # Hybrid RAG & Gemini Q&A endpoint
│   │   │   │   ├── health.py           # Server health & connectivity status
│   │   │   │   └── repo.py             # Repo ingestion, status, tree & file viewer
│   │   │   └── router.py               # API V1 router aggregation
│   │   ├── core/
│   │   │   ├── config.py               # Pydantic BaseSettings & env loading
│   │   │   └── logging.py              # Standardized application logging
│   │   ├── schemas/
│   │   │   ├── chat.py                 # Chat request/response schemas & citations
│   │   │   └── repo.py                 # Ingestion & file tree schemas
│   │   ├── services/
│   │   │   ├── bm25_service.py         # BM25 Okapi lexical index & tokenization
│   │   │   ├── embedding_service.py    # Local Sentence Transformers vectorizer
│   │   │   ├── gemini_service.py       # Google GenAI client & fallback logic
│   │   │   ├── git_service.py          # Dual Git / HTTP zipball repo extractor
│   │   │   ├── hybrid_retriever.py     # Reciprocal Rank Fusion (RRF) engine
│   │   │   ├── parser_service.py       # Language-aware source code chunker
│   │   │   └── qdrant_service.py       # Local embedded Qdrant vector storage
│   │   └── main.py                     # FastAPI application factory & CORS setup
│   ├── storage/                        # Local database & repo cache (gitignored)
│   ├── requirements.txt                # Python backend dependencies
│   ├── .env.example                    # Backend environment template
│   └── run.py                          # Uvicorn server launcher
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── chat/
│   │   │   │   ├── ChatContainer.tsx   # Chat message history & prompt suggestions
│   │   │   │   ├── ChatInput.tsx       # Message input bar with shortcut support
│   │   │   │   ├── ChatMessage.tsx     # Markdown message with citation pills
│   │   │   │   └── CitationBadge.tsx   # Clickable source file citation component
│   │   │   ├── common/
│   │   │   │   └── Header.tsx          # App header with live backend status
│   │   │   ├── repo/
│   │   │   │   ├── FileTree.tsx        # Interactive collapsible folder tree
│   │   │   │   ├── RepoInput.tsx       # GitHub URL input & index trigger
│   │   │   │   └── StatusCard.tsx      # Real-time indexing progress card
│   │   │   └── viewer/
│   │   │       └── CodeModal.tsx       # Code viewer with line-range highlighting
│   │   ├── services/
│   │   │   └── api.ts                  # Axios client for backend endpoints
│   │   ├── types/
│   │   │   └── index.ts                # TypeScript data interfaces
│   │   ├── App.tsx                     # Main Copilot Dashboard layout
│   │   ├── main.tsx                    # React mount entry
│   │   └── index.css                   # Tailwind styles
│   ├── package.json                    # Node.js dependencies
│   ├── tailwind.config.js              # Tailwind styling config
│   ├── tsconfig.json                   # TypeScript config
│   └── vite.config.ts                  # Vite build settings
│
├── .env.example                        # Root environment template
├── .gitignore                          # Complete ignore rules (secrets, venv, storage)
└── README.md                           # Documentation
```

---

## 🚀 Getting Started

### Prerequisites

- **Python 3.10+** (tested and verified on Python 3.10, 3.11, 3.12, 3.13)
- **Node.js 18+** & **npm**
- **Google Gemini API Key**: Obtain a free API key from [Google AI Studio](https://aistudio.google.com/)

---

### Step 1: Clone the Repository

```bash
git clone https://github.com/your-username/GitContext.git
cd GitContext
```

---

### Step 2: Backend Setup & Configuration

1. **Navigate to the backend directory**:
   ```bash
   cd backend
   ```

2. **Create and activate a virtual environment**:
   - **Windows (PowerShell)**:
     ```powershell
     python -m venv venv
     .\venv\Scripts\Activate.ps1
     ```
   - **Linux / macOS**:
     ```bash
     python3 -m venv venv
     source venv/bin/activate
     ```

3. **Install dependencies**:
   ```bash
   pip install -r requirements.txt
   ```

4. **Configure Environment Variables**:
   Copy the example environment file:
   ```bash
   # Windows:
   copy .env.example .env

   # Linux / macOS:
   cp .env.example .env
   ```

   Open `backend/.env` in your text editor and set your `GEMINI_API_KEY`:
   ```ini
   GEMINI_API_KEY=AIzaSy...your_actual_gemini_api_key...
   GEMINI_MODEL=gemini-3.5-flash-lite
   HOST=127.0.0.1
   PORT=8000
   DEBUG=True
   ```

---

### Step 3: Frontend Setup & Configuration

1. **Open a new terminal and navigate to the frontend directory**:
   ```bash
   cd frontend
   ```

2. **Install frontend dependencies**:
   ```bash
   npm install
   ```

---

## 🏃 Running the Application

### 1. Start the Backend Server

From the `backend` folder (with your virtual environment activated):

```bash
python run.py
```

*Or run directly with Uvicorn:*
```bash
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

The backend starts at:
- **API Endpoint**: `http://127.0.0.1:8000`
- **Health Check**: `http://127.0.0.1:8000/api/v1/health`
- **Swagger Documentation**: `http://127.0.0.1:8000/docs`

### 2. Start the Frontend Development Server

From the `frontend` folder:

```bash
npm run dev
```

Open your browser at **`http://localhost:5173`**.

---

## 🔍 Using GitContext

1. **Ingest a Repository**:
   - Enter any public GitHub repository URL (e.g. `https://github.com/octocat/Hello-World` or `https://github.com/pallets/flask`).
   - Click **Analyze Repository**.
   - Watch real-time status updates (*Cloning $\to$ Chunking $\to$ Embedding $\to$ Ready*).

2. **Browse the Codebase**:
   - The left sidebar displays an interactive file tree of the ingested repository.
   - Click on any file to open the syntax-highlighted code viewer modal.

3. **Ask Questions**:
   - Enter questions in natural language:
     - *"What is the main entry point of this application?"*
     - *"How does the authentication flow work?"*
     - *"Where is the database connection configured?"*
   - GitContext retrieves relevant code chunks using Dense + BM25 Hybrid Retrieval and synthesizes an answer with clickable citation pills.
   - Clicking a citation pill opens the exact file in the code viewer, automatically scrolling to and highlighting the cited line range.

---

## 📡 API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Service health status, model info, and storage connectivity |
| `POST` | `/api/v1/repo/index` | Ingest and index a repository by GitHub URL in the background |
| `GET` | `/api/v1/repo/status/{repo_id}` | Poll repository indexing status and chunk metrics |
| `POST` | `/api/v1/chat/query` | Ask a question about an indexed repo via hybrid RAG |
| `GET` | `/api/v1/repo/{repo_id}/tree` | Fetch the hierarchical file tree of an indexed repo |
| `GET` | `/api/v1/repo/{repo_id}/file?path=...` | Retrieve file content and line count for source code viewer |

---

## ⚙ Configuration Reference

All settings can be customized in `backend/.env`:

| Variable | Default | Description |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | *(required)* | Google AI Studio API key |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Primary Gemini model (`gemini-3.5-flash-lite`, `gemini-3.8-flash`) |
| `HOST` | `127.0.0.1` | Backend host IP binding |
| `PORT` | `8000` | Backend port |
| `DEBUG` | `True` | Debug mode toggle |
| `CORS_ORIGINS` | `["http://localhost:5173"]` | Allowed CORS origins for the frontend |
| `STORAGE_DIR` | `./storage` | Base path for local storage |
| `QDRANT_STORAGE_PATH`| `./storage/qdrant` | Path for embedded Qdrant collections |
| `CLONED_REPOS_PATH` | `./storage/repos` | Path for cloned repository files |
| `EMBEDDING_MODEL_NAME`| `all-MiniLM-L6-v2` | Sentence Transformers model name |
| `TOP_K_DENSE` | `10` | Top candidates from dense vector search |
| `TOP_K_SPARSE` | `10` | Top candidates from BM25 lexical search |
| `RRF_K` | `60` | Smoothing constant for Reciprocal Rank Fusion |

---

## 🧪 Testing & Verification

The project includes an end-to-end test suite to verify the ingestion, embedding, retrieval, and generation components:

```bash
# From the backend directory with venv activated:
python -m pytest tests/
```

Individual test scripts:
```bash
# Test local embedding, Qdrant, and BM25 RRF pipeline:
python tests/test_pipeline_local.py

# Test live Gemini API generation:
python tests/test_gemini_live.py

# Test full end-to-end repository ingestion and Q&A:
python tests/test_real_repo.py
```

To verify the frontend production build:
```bash
# From the frontend directory:
npm run build
```

---

## 🔒 Security & Privacy

- **Zero Secret Leakage**: API keys are loaded strictly from local `.env` files and are never committed to version control. The repository includes strict `.gitignore` rules preventing `.env`, logs, and temporary files from being tracked.
- **Local Embedded Storage**: Vector embeddings and BM25 indexes are stored locally in `backend/storage/` via embedded Qdrant. No proprietary code is sent to third-party vector databases.
- **Minimal Code Exposure**: Only the top relevant code snippets retrieved via RRF are passed to the Gemini API during query synthesis.
