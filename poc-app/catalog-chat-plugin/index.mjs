export default {
  id: 'digitech-catalog-chat',
  register(api) {
    const { catalogUrl } = api.pluginConfig;
    api.on('before_agent_reply', async (event, context) => {
      if (context.agentId !== 'content-agent' || context.channel !== 'webchat') return;
      const message = event.cleanedBody;
      const token = process.env.POC_MCP_TOKEN;
      if (typeof message !== 'string' || !message.trim() || message.length > 4000 || message.trimStart().startsWith('/') || !token) return;
      try {
        const response = await fetch(catalogUrl, {
          method: 'POST',
          headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
          body: JSON.stringify({ message }),
          signal: AbortSignal.timeout(2500),
          redirect: 'error',
        });
        if (response.ok) {
          const { text } = await response.json();
          if (typeof text === 'string' && text) return { handled: true, reply: { text } };
          return;
        }
        api.logger.warn(`DigiTech catalog API returned HTTP ${response.status}`);
      } catch {
        api.logger.warn('DigiTech catalog API unavailable');
      }
    }, { eligibleTriggers: ['user'] });
  },
};
