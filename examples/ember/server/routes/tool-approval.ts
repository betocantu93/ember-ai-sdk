// Port of examples/ai-e2e-next/app/api/chat/tool-approval/route.ts
import { openaiWeatherToolApprovalAgent } from '../agent/openai/weather-tool-approval-agent.ts';
import { createAgentUIStreamResponse } from 'ai';
import { route } from '../router.ts';

route('POST', '/api/chat/tool-approval', async (req) => {
  const body = await req.json();

  return createAgentUIStreamResponse({
    agent: openaiWeatherToolApprovalAgent,
    uiMessages: body.messages,
  });
});
