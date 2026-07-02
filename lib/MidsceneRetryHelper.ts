export function wrapAgentWithRetry(agent: any) {
  const wrapMethod = (originalFn: Function, methodName: string) => {
    if (!originalFn) return;
    return async (...args: any[]) => {
      let retries = 5;
      let delay = 65000; // 65s initial — outlasts Kimi/Gemma 60s rate limit window
      while (retries > 0) {
        try {
          // Preemptive spacing — prevents burst rate limiting on sequential AI calls
          await new Promise(resolve => setTimeout(resolve, 15000));
          return await originalFn.apply(agent, args);
        } catch (error: any) {
          const errorStr = (error.message || '') + ' ' + (error.cause?.message || '') + ' ' + String(error.status || '') + ' ' + String(error.cause?.status || '');
          const isRateLimit = errorStr.includes('429') || errorStr.toLowerCase().includes('rate limit');

          if (isRateLimit && retries > 1) {
            console.log(`⚠️ Midscene AI ${methodName} call hit rate limit (429). Retrying in ${delay}ms... (Retries left: ${retries - 1})`);
            await new Promise(resolve => setTimeout(resolve, delay));
            retries--;
            delay = Math.min(delay * 1.5, 120000); // gentler backoff, cap at 2min
          } else {
            throw error;
          }
        }
      }
    };
  };

  if (agent.aiAct) agent.aiAct = wrapMethod(agent.aiAct, 'aiAct');
  if (agent.aiWaitFor) agent.aiWaitFor = wrapMethod(agent.aiWaitFor, 'aiWaitFor');
  if (agent.aiAssert) agent.aiAssert = wrapMethod(agent.aiAssert, 'aiAssert');
  if (agent.aiQuery) agent.aiQuery = wrapMethod(agent.aiQuery, 'aiQuery');
  if (agent.aiTap) agent.aiTap = wrapMethod(agent.aiTap, 'aiTap');
  if (agent.aiInput) agent.aiInput = wrapMethod(agent.aiInput, 'aiInput');
  if (agent.aiHover) agent.aiHover = wrapMethod(agent.aiHover, 'aiHover');
  if (agent.aiRightClick) agent.aiRightClick = wrapMethod(agent.aiRightClick, 'aiRightClick');
  if (agent.aiDoubleClick) agent.aiDoubleClick = wrapMethod(agent.aiDoubleClick, 'aiDoubleClick');
  if (agent.aiKeyboardPress) agent.aiKeyboardPress = wrapMethod(agent.aiKeyboardPress, 'aiKeyboardPress');
  if (agent.aiScroll) agent.aiScroll = wrapMethod(agent.aiScroll, 'aiScroll');

  return agent;
}
