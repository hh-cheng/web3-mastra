# Deploying Mastra to Cloudflare Workers

This project is configured to deploy to Cloudflare Workers with D1 database support.

## Prerequisites

1. Install Cloudflare CLI (Wrangler) - already included in dependencies
2. Authenticate with Cloudflare: `pnpm wrangler login`

## Setup Steps

### 1. Create D1 Database

First, create your D1 database:

```bash
pnpm run d1:create
```

This will output something like:

```
✅ Successfully created DB 'mastra-db'
   database_id = abcd1234-5678-90ab-cdef-1234567890ab
```

Copy the `database_id` and update it in `wrangler.toml` (replace `xxxx` with your actual database ID).

### 2. Run Database Migrations

For local development:

```bash
pnpm run d1:migrate
```

For production:

```bash
pnpm run d1:migrate:prod
```

### 3. Configure Environment Variables

Update the `OPENAI_API_KEY` in `wrangler.toml` with your actual API key, or use Cloudflare secrets:

```bash
pnpm wrangler secret put OPENAI_API_KEY
```

### 4. Local Development

Test your worker locally:

```bash
pnpm run preview
```

This will start a local server at `http://localhost:8787`

### 5. Deploy to Production

Deploy your worker:

```bash
pnpm run deploy
```

## Available Scripts

- `pnpm run build:worker` - Build the worker bundle
- `pnpm run preview` - Run worker locally
- `pnpm run deploy` - Deploy to Cloudflare Workers
- `pnpm run d1:create` - Create D1 database
- `pnpm run d1:migrate` - Run migrations locally
- `pnpm run d1:migrate:prod` - Run migrations in production

## API Endpoints

Once deployed, your Mastra instance will expose these endpoints:

- `/api/agents` - List all agents
- `/api/agents/:agentId` - Interact with a specific agent
- `/api/workflows` - List all workflows
- `/api/workflows/:workflowId` - Execute a workflow
- `/api/tools` - List all tools

## Monitoring

View your worker logs:

```bash
pnpm wrangler tail
```

View D1 database:

```bash
pnpm wrangler d1 execute mastra-db --local --command "SELECT * FROM traces LIMIT 10"
```

## Notes

- The D1 database is used for storing observability data, traces, and scores
- Make sure to update the `database_id` in `wrangler.toml` after creating your D1 database
- For production, use Cloudflare secrets instead of plain text environment variables

