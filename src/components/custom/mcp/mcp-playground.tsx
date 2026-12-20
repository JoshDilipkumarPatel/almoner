//
// Lets visitors inspect `tools/list` immediately (no auth required) and lets
// signed-in developers paste an Agent ID + Bearer key from `/dashboard/agents`
// to run the live `discover → authorize ($0.01) → settle` loop against `/api/mcp`.

'use client';

import { Loader2, Play, Terminal } from 'lucide-react';
import Link from 'next/link';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface RpcTrace {
  method: string;
  httpStatus: number;
  request: unknown;
  response: unknown;
}

export function McpPlayground() {
  const [agentId, setAgentId] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [tool, setTool] = useState('example.fetch');
  const [amountUnits, setAmountUnits] = useState('100');
  const [authToken, setAuthToken] = useState('');
  const [busyMethod, setBusyMethod] = useState<string | null>(null);
  const [trace, setTrace] = useState<RpcTrace | null>(null);

  const agentInputId = useId();
  const keyInputId = useId();
  const toolInputId = useId();
  const amountInputId = useId();
  const tokenInputId = useId();

  async function invokeRpc(method: string, params?: Record<string, unknown>, needsAuth = true) {
    setBusyMethod(method);
    const requestPayload = {
      jsonrpc: '2.0' as const,
      id: Date.now(),
      method,
      ...(params ? { params } : {}),
    };

    try {
      const headers: Record<string, string> = {
        'content-type': 'application/json',
      };
      if (needsAuth && apiKey.trim()) {
        headers.authorization = `Bearer ${apiKey.trim()}`;
      }

      const res = await fetch('/api/mcp', {
        method: 'POST',
        headers,
        body: JSON.stringify(requestPayload),
      });
      const responsePayload: unknown = await res.json().catch(() => ({ error: 'Invalid JSON' }));

      setTrace({
        method,
        httpStatus: res.status,
        request: requestPayload,
        response: responsePayload,
      });

      if (res.ok) {
        // Auto-capture the minted `az_...` token after `authorize` so Step 3 is one click.
        if (
          method === 'authorize' &&
          responsePayload !== null &&
          typeof responsePayload === 'object' &&
          'result' in responsePayload &&
          responsePayload.result !== null &&
          typeof responsePayload.result === 'object' &&
          'authorization' in responsePayload.result &&
          typeof (responsePayload.result as { authorization?: unknown }).authorization === 'string'
        ) {
          setAuthToken((responsePayload.result as { authorization: string }).authorization);
        }
        toast.success(`MCP ${method} succeeded (HTTP ${res.status})`);
      } else {
        toast.error(`MCP ${method} returned HTTP ${res.status}`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Network error calling /api/mcp.';
      toast.error(message);
    } finally {
      setBusyMethod(null);
    }
  }

  return (
    <section id="playground" aria-label="Live MCP playground" className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="text-eyebrow">Live playground</span>
        <span aria-hidden className="h-px flex-1 bg-border" />
      </div>

      <Card className="bg-card text-card-foreground shadow-sm">
        <CardHeader className="gap-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <Terminal className="size-4 text-brand-700 dark:text-brand-300" aria-hidden />
                <CardTitle className="text-h3 font-display tracking-tight">
                  Test JSON-RPC /mcp live
                </CardTitle>
              </div>
              <CardDescription>
                Inspect <code className="font-mono text-foreground">tools/list</code> with zero
                auth, or paste an agent key from{' '}
                <Link
                  href="/dashboard/agents"
                  className="font-medium text-foreground underline underline-offset-4"
                >
                  /dashboard/agents
                </Link>{' '}
                to run{' '}
                <code className="font-mono text-foreground">discover → authorize → settle</code>.
              </CardDescription>
            </div>
            <Badge variant="outline" className="w-fit font-mono text-foreground">
              POST /mcp
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-6">
          {/* Credentials & charge inputs */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={agentInputId}>Agent ID</Label>
              <Input
                id={agentInputId}
                placeholder="agt_..."
                value={agentId}
                onChange={(e) => setAgentId(e.target.value)}
                className="font-mono text-small"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={keyInputId}>Bearer API key</Label>
              <Input
                id={keyInputId}
                type="password"
                placeholder="almoner_..."
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                className="font-mono text-small"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={toolInputId}>Vendor / tool</Label>
              <Input
                id={toolInputId}
                value={tool}
                onChange={(e) => setTool(e.target.value)}
                className="font-mono text-small"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={amountInputId}>Amount (smallest unit · 100 = $0.01)</Label>
              <Input
                id={amountInputId}
                type="number"
                min="1"
                step="1"
                value={amountUnits}
                onChange={(e) => setAmountUnits(e.target.value)}
                className="font-mono text-small"
              />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor={tokenInputId}>Authorization token (auto-filled after Step 2)</Label>
              <Input
                id={tokenInputId}
                placeholder="az_..."
                value={authToken}
                onChange={(e) => setAuthToken(e.target.value)}
                className="font-mono text-small"
              />
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busyMethod !== null}
              onClick={() => void invokeRpc('tools/list', undefined, false)}
            >
              {busyMethod === 'tools/list' ? (
                <Loader2 aria-hidden className="mr-1.5 size-3.5 animate-spin" />
              ) : (
                <Play aria-hidden className="mr-1.5 size-3.5" />
              )}
              0. tools/list
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busyMethod !== null}
              onClick={() => void invokeRpc('discover')}
            >
              {busyMethod === 'discover' ? (
                <Loader2 aria-hidden className="mr-1.5 size-3.5 animate-spin" />
              ) : (
                <Play aria-hidden className="mr-1.5 size-3.5" />
              )}
              1. discover
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={busyMethod !== null}
              onClick={() =>
                void invokeRpc('authorize', {
                  agent: agentId.trim(),
                  tool: tool.trim(),
                  amount: Number.parseInt(amountUnits, 10),
                  currency: 'USD',
                })
              }
            >
              {busyMethod === 'authorize' ? (
                <Loader2 aria-hidden className="mr-1.5 size-3.5 animate-spin" />
              ) : (
                <Play aria-hidden className="mr-1.5 size-3.5" />
              )}
              2. authorize
            </Button>

            <Button
              type="button"
              variant="default"
              size="sm"
              disabled={busyMethod !== null}
              onClick={() =>
                void invokeRpc('settle', {
                  authorization: authToken.trim(),
                })
              }
            >
              {busyMethod === 'settle' ? (
                <Loader2 aria-hidden className="mr-1.5 size-3.5 animate-spin" />
              ) : (
                <Play aria-hidden className="mr-1.5 size-3.5" />
              )}
              3. settle
            </Button>
          </div>

          {/* Trace output */}
          {trace ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <span className="text-eyebrow">Request · {trace.method}</span>
                <pre className="m-0 overflow-x-auto rounded-lg border border-border bg-muted/50 p-4 font-mono text-xs leading-relaxed text-foreground">
                  {JSON.stringify(trace.request, null, 2)}
                </pre>
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-eyebrow">Response · HTTP {trace.httpStatus}</span>
                <pre className="m-0 overflow-x-auto rounded-lg border border-border bg-muted/50 p-4 font-mono text-xs leading-relaxed text-foreground">
                  {JSON.stringify(trace.response, null, 2)}
                </pre>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </section>
  );
}
