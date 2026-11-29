# RAGNEX Frontend

## Stack
- React 19
- TypeScript
- Vite
- React Router
- Framer Motion
- Axios
- Recharts
- Tailwind-based styling

## Frontend Responsibilities
The frontend is responsible for:

- Navigation across product surfaces.
- Upload interactions.
- Workspace chat UX.
- Evidence visualization.
- Insights dashboard rendering.
- Ops telemetry display.
- Local chat session persistence.

It is not responsible for retrieval, generation, analytics computation, or indexing logic.

## Application Shell
The shell is defined in `frontend/src/App.tsx`.

Core layout pieces:

- `TopNav`: global navigation and system badges.
- `AppLayout`: route container.
- `RightRail`: optional shared contextual panel.
- `InsightsRailProvider`: global context for side-rail content and open/close state.

## Route Map
The app has two layouts, chosen by the role selected at login.

### Admin layout
- `/` Pipeline: select files, trigger upload/indexing, show pipeline stage progress and logs.
- `/knowledge` Knowledge Graph: graph health, stats, and a subgraph explorer for documents, entities and their links.
- `/insights` Insights: KPI cards, document intelligence, quality trends, and outcome breakdowns from the analytics endpoints.
- `/ops` Ops: polls `/metrics` to show throughput, latency, errors, uptime, and a live telemetry rail.
- Workspace Chat: a floating chat panel available on every admin page.

### User layout
- Workspace: chat-like sessions that send questions to `/ask`, render answers, and show evidence chunks and citation details.

## State Model
### Global shared state
`InsightsRailContext` stores:

- `content`
- `isOpen`
- setters for both

This lets different pages populate the same right-side rail without duplicating shell logic.

### Workspace state
The workspace page maintains:

- `sessions`
- `currentSessionId`
- `messages`
- `input`
- `activeCitations`
- `activeDocument`

Important detail:

- Chat sessions are persisted in browser `localStorage`.
- Backend history is only a summarized sync for analytics, not the authoritative chat store.

## API Integration
### Upload
The Pipeline page posts multipart form data to `http://localhost:8000/upload`.

Current behavior:

- The backend exposes the endpoint as `text/event-stream`.
- The frontend currently treats it like a regular POST and simulates stage transitions locally.

That means the UI is visually aligned with the pipeline, but it is not consuming true live server events yet.

### Ask
The Workspace page posts:

```json
{
  "query": "user text",
  "selected_document": "activeDocument"
}
```

The response is used to:

- replace the loading message
- attach citations
- display latency and confidence
- push a summary record to `/workspace/history`

### Insights
The Insights page requests:

- `/insights/summary`
- `/insights/retrieval-quality`
- `/insights/doc-intelligence`
- `/insights/chunk-quality`
- `/insights/trends`
- `/insights/document-stats`
- `/insights/outcome-breakdown`

### Knowledge Graph
The Knowledge Graph page requests:

- `/graph/health`
- `/graph/stats`
- `/graph/subgraph`

### Ops
The Ops page polls:

- `/metrics`

## Component Design Patterns
### Route-first pages
Each route is implemented as a page module with its own state, effects, and API calls.

### Rail composition
Pages can inject custom rail content instead of depending on a fixed global sidebar. This is a good design choice because:

- Pipeline needs logs/config.
- Insights needs analytics side content.
- Ops needs live cluster logs.
- Workspace keeps evidence in an inline panel instead.

### Motion-driven interface
Framer Motion is used for:

- route transitions
- navigation indicator movement
- staged appearance of cards and panels
- evidence list animation

## Frontend Strengths
- Clear route separation by user task.
- Nice reuse of the insights rail mechanism.
- Workspace session UX is richer than a basic chat box.
- Insights and Ops are meaningfully distinct surfaces.
- Styling and motion are consistent across the app.

## Frontend Constraints
- API base URLs are hardcoded to `http://localhost:8000`.
- No shared API client abstraction or environment-based configuration.
- Upload flow does not consume the backend SSE stream.
- Workspace document filtering is implicit and easy to miss.
