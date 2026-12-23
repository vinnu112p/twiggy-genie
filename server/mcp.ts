import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import type { Request, Response } from 'express'
import type { Database } from './db/index.ts'
import { tools } from './commerce/tools.ts'
import { AppError } from './errors.ts'

export async function handleMcp(
  req: Request,
  res: Response,
  db: Database,
  userId: string,
  now: () => number,
) {
  // No shared user state. Every HTTP request authenticates before creating its server.
  const server = new McpServer({ name: 'twiggy-genie', version: '0.1.0' })
  for (const [name, tool] of Object.entries(tools)) {
    server.registerTool(
      name,
      {
        description: tool.description,
        annotations: { readOnlyHint: tool.readOnly, destructiveHint: !tool.readOnly },
        inputSchema: tool.inputSchema,
        outputSchema: tool.outputSchema,
      },
      async (input: unknown) => {
        try {
          const result = await tool.run(db, userId, now, input)
          return {
            content: [{ type: 'text' as const, text: JSON.stringify(result) }],
            structuredContent: result,
          }
        } catch (e) {
          const message = e instanceof AppError ? e.code + ': ' + e.message : 'Unable to run tool.'
          return { isError: true, content: [{ type: 'text' as const, text: message }] }
        }
      },
    )
  }
  // Tools return a single result. Avoid holding an SSE stream open across proxies.
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })
  res.once('close', () => {
    void server.close()
  })
  await server.connect(transport)
  await transport.handleRequest(req, res, req.body)
}
