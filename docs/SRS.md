# Software Requirements Specification (SRS)
## Zenith AI Framework

### 1. Introduction
**1.1 Purpose**
The purpose of this document is to define the software requirements for the Zenith AI Framework. Zenith is a high-performance, modular AI backend framework built on Node.js. It is designed to abstract the complexities of API orchestration, stream normalization, resource management, and high-availability fallback mechanisms for AI-driven applications.

**1.2 Scope**
Zenith provides a robust backend foundation for building complex AI services, such as Retrieval-Augmented Generation (RAG) pipelines, autonomous agents, and automated content generation systems. It is not an end-user application but a middleware framework that interfaces between client applications and external AI providers (e.g., Anthropic, Google Gemini, OpenRouter).

### 2. Overall Description
**2.1 Product Perspective**
Zenith operates as a standalone backend service. It connects to external AI Provider APIs over the internet, interacts with a relational database (MySQL) for persistence, and utilizes a distributed caching and queue system (Redis) for background jobs and rate limiting. Client applications interact with Zenith via RESTful APIs and Server-Sent Events (SSE).

**2.2 User Classes and Characteristics**
- **System Administrators**: Manage database infrastructure, configure default system API keys, and monitor global quotas.
- **Client Applications**: Software systems that securely communicate with the Zenith API using JWT authentication to process AI workloads.
- **End Users (Indirect)**: Individuals interacting with the client applications. Zenith supports Multi-Tenant operations by allowing end users to provide their own API keys (Bring Your Own Key - BYoK).

### 3. Functional Requirements
**3.1 AI Orchestration**
- The system must support multiple AI providers (Anthropic, Gemini, OpenRouter).
- The system must implement an automated fallback chain. If a primary provider fails or rate-limits a request, the system must seamlessly attempt the request using a secondary provider.

**3.2 Composable Pipelines**
- The system must allow complex AI workflows to be broken down into modular execution stages.
- The pipeline engine must route data sequentially or conditionally between these stages.

**3.3 Unified Streaming**
- The system must normalize varying streaming protocols from different AI providers into a single, unified Server-Sent Events (SSE) format (Zenith-Protocol).

**3.4 Resource and Quota Management**
- The system must track usage limits and enforce rate limiting using Complexity Weights.
- The system must prevent quota exhaustion by rejecting requests that exceed predefined thresholds before hitting external APIs.

**3.5 BYoK (Bring Your Own Key) Support**
- The system must allow client applications to pass user-specific API keys securely in the request headers.
- When BYoK is active, the system must bypass standard system quota deductions and route the request using the provided key.

**3.6 Web Discovery and Crawling**
- The system must be capable of executing web searches (e.g., via Brave Search).
- The system must be able to crawl web pages and extract readable text using specialized extraction libraries (Readability, Cheerio, Puppeteer).

### 4. Non-Functional Requirements
**4.1 Performance and Scalability**
- The framework must be built on asynchronous, non-blocking architecture using Node.js and ES Modules.
- Background tasks and heavy processing must be delegated to Redis-backed queues (BullMQ).
- The system must scale horizontally; no internal state should prevent deploying multiple instances of the framework behind a load balancer.

**4.2 Security**
- All API endpoints (except public health checks) must be protected via JWT authentication.
- The system must validate all incoming requests against strict schema rules (Joi) to prevent injection and malformed payloads.
- Essential HTTP security headers must be enforced (Helmet).

**4.3 Reliability and Availability**
- The orchestrator's fallback mechanism must ensure that provider-side outages do not immediately propagate to the client application as hard failures.

### 5. System Architecture
The standard request lifecycle within Zenith is strictly defined:
1. **Request Intake**: Client initiates a REST/SSE request.
2. **Auth Middleware**: Identifies the tenant/user via JWT.
3. **Quota Guard**: Evaluates the requested action against quotas. Either deducts system quota or validates BYoK headers for early exit.
4. **Pipeline Engine**: Orchestrates the logical stages required for the specific AI task (e.g., Search -> Extract -> Generate).
5. **AI Orchestrator**: Selects the appropriate AI provider, handles fallback logic, and executes the vendor API call.
6. **SSE Response**: Normalizes the stream and transmits standardized JSON chunks back to the client.

### 6. Technology Stack
- **Runtime Environment**: Node.js >= 18.x
- **Web Framework**: Express.js
- **Databases**: MySQL (Sequelize ORM), Redis
- **Message Queue**: BullMQ
- **Integrations**: `@anthropic-ai/sdk`, `@google/genai`, `openai`, `puppeteer`
