<div align="center">
  <h1>🌌 Zenith AI Framework</h1>
  <p><strong>A High-Performance, Modular AI Backend Framework for Node.js</strong></p>

  [![NPM Version](https://img.shields.io/npm/v/@ducquang/zenith-core.svg)](https://www.npmjs.com/package/@ducquang/zenith-core)
  [![License: AGPL v3](https://img.shields.io/badge/License-AGPL%20v3-blue.svg)](https://www.gnu.org/licenses/agpl-3.0)
  [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D%2018-green.svg)](https://nodejs.org/)
  [![Status](https://img.shields.io/badge/Status-Alpha-orange.svg)]()
</div>

---

## 📖 Overview

**Zenith is an AI Backend Framework** designed to streamline development of AI-driven applications. It abstracts the complexities of API orchestration, stream normalization, resource management, and high-availability fallback mechanisms.

Zenith provides a stable foundation for building complex AI services like RAG pipelines, autonomous agents, or automated content systems without direct dependency on specific AI provider implementations.

## ✨ Core Features

*   **🧠 AI Orchestrator:** Multi-provider support (Anthropic, Gemini, OpenRouter) with automated failure resolution.
*   **🧩 Composable Pipelines:** Modular execution stages for complex AI logic.
*   **🌊 Unified Streaming:** Consistent event-driven data transfer across heterogeneous providers.
*   **🛡️ Resource & Quota Management:** Built-in rate limiting and usage tracking using Complexity Weights.
*   **🔑 BYoK (Bring Your Own Key):** Multi-tenant capability allowing users to provide personal API keys to scale beyond system limits.
*   **🕸️ Web Discovery:** Integrated web crawling using Brave Search and Readability.

## 🔌 Adapters

To add persistence for quotas, rate-limiting, and complex state management, integrate `@ducquang/zenith-core` with official adapters:
* [`@ducquang/zenith-adapter-sequelize`](https://www.npmjs.com/package/@ducquang/zenith-adapter-sequelize) - MySQL/PostgreSQL/SQLite persistence.

---

## 🛠️ Tech Stack

*   **Runtime:** Node.js (ES Modules), Express
*   **Core:** `@ducquang/zenith-core`
*   **Persistence:** `@ducquang/zenith-adapter-sequelize` (MySQL, PostgreSQL, SQLite)
*   **Data & Queues:** Redis (BullMQ)
*   **AI SDKs:** `@anthropic-ai/sdk`, `@google/genai`, `openai`
*   **Utilities:** `bottleneck` (Rate limiting), `jsdom` + `readability` (Crawling)

---

### 1. Installation

Zenith is designed to be modular. You can install the core engine and only the adapters you need.

#### Install Core
```bash
npm install @ducquang/zenith-core
```

#### Install Persistence Adapter
If you need database persistence for quotas and usage tracking:
```bash
npm install @ducquang/zenith-adapter-sequelize
```

---

### 2. Repository Setup (for Development)
If you wish to contribute to the framework or run the full development server:

```bash
git clone https://github.com/ducquang/zenith.git
cd zenith
npm install
```

### 3. Environment Variables
Create a `.env` file in the root directory:

```env
NODE_ENV=development
PORT=3000

# Databases
DB_URL=mysql://root:password@localhost:3307/zenith_db
REDIS_URL=redis://localhost:6380

# API Keys (Optional if using BYoK exclusively)
ANTHROPIC_API_KEY=your_claude_key
GEMINI_API_KEY=your_gemini_key
OPENROUTER_API_KEY=your_openrouter_key
BRAVE_API_KEY=your_brave_search_key

# JWT Auth
JWT_SECRET=your_super_secret_jwt_key
```

### 4. Start Infrastructure
Run the databases using Docker Compose:
```bash
docker-compose up -d
```

### 5. Run the Server
```bash
# Development mode
npm run dev
```
The server will start on `http://localhost:3000`. You can verify health status at `http://localhost:3000/api/v1/health`.

---

## 💡 Example Usage: Q&A with Citations

Zenith comes with a pre-built Deep Research Q&A module. Here is how a client application interacts with it using the **BYoK** feature:

```javascript
fetch('http://localhost:3000/api/v1/ai/qa/citations', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer <YOUR_JWT_TOKEN>',
    // BYoK: Bypass system quotas by providing your own API key
    'x-zenith-key': 'sk-ant-api03-...', 
    'x-zenith-provider': 'anthropic' 
  },
  body: JSON.stringify({ 
    query: 'What are the latest breakthroughs in solid-state batteries?' 
  })
})
```
*The response will be an SSE stream containing search sources, extracted facts (citations), and the final synthesized report.*

---

## ⚙️ Advanced Configuration

### 🔄 Fallback Chain
Zenith is built for resilience. If the primary provider (defined in `PIPELINE_MAPPING`) fails, the **AI Orchestrator** automatically attempts to resolve the request using the fallback chain.

*   **Config Location:** `src/config/ai-mapping.js`
*   **Behavior:** Seamlessly switches providers for both `generate()` and `stream()` methods.

### 🛡️ Input Validation
To ensure framework stability and prevent malformed requests from reaching AI providers, Zenith implements a strict validation layer using **Joi**.

*   **Validator Location:** `src/utils/validator.js`
*   **Enforced Rules:** Task format (`PIPELINE.STAGE`), message roles, and BYoK object structure.

---

## 🏛️ Architecture Overview

Zenith uses a modular architecture where the **Core Engine** handles the logic and orchestrations, while **Adapters** handle the infrastructure persistence.

```mermaid
graph TD
    User([User App]) -->|Requests| Core[@ducquang/zenith-core]
    subgraph "Zenith Framework"
        Core -->|Orchestrates| AI[Anthropic / Gemini / OpenRouter]
        Core -.->|Delegates Quotas| Adapter[@ducquang/zenith-adapter-sequelize]
    end
    Adapter -->|Persistence| DB[(MySQL / Postgres / SQLite)]
    AI -->|Normalized Stream| Core
    Core -->|SSE Events| User
```

---

## 🤝 Contributing

Contributions are welcome! Whether it's bug reports, feature requests, or documentation improvements, feel free to open an issue or submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

## 📜 License

This project is licensed under the **AGPL-3.0 License**. This ensures that the framework remains open and that improvements made by the community are shared back. See the `LICENSE` file for more details. 

*Built with ❤️ for the Open Source AI Community.*
