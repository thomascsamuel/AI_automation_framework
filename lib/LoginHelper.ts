const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export class LoginHelper {
  static async loginWeb(agent: any, credentials: { email?: string, password?: string }) {
    console.log(`Executing UI Login for ${credentials.email}`);
    
    // Natural language instructions using Midscene
    await agent.aiAct(`Type '${credentials.email}' into the Username input field`);
    await sleep(5000); // Wait 5s to avoid rate limits
    
    await agent.aiAct(`Type '${credentials.password}' into the Password input field`);
    await sleep(5000); // Wait 5s to avoid rate limits
    
    await agent.aiAct(`Click on the Login button`);
    await sleep(5000); // Wait 5s to avoid rate limits
    
    // Validate login success (e.g. waiting for Secure Area)
    await agent.aiWaitFor('Secure Area is visible');
  }
}
