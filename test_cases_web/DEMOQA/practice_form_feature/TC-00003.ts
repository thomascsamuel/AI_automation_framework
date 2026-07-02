import { runWebTest } from '../../../lib/test_runner';

// TC-00003: DemoQA Automation Practice Form
// Recorded via Midscene Browser Extension + recorder-server
// Target: https://demoqa.com/automation-practice-form

runWebTest(async ({ agent, testData, env, page }) => {



    await page.goto("https://demoqa.com/automation-practice-form", { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(3000); // Give the form a moment to render visually

    await agent.aiInput("the First Name text field", { value: "thomas" });
    await agent.aiInput("the Last Name text field", { value: "cs" });
    await agent.aiInput("the Email text field", { value: "thomas@gmail.com" });
    await agent.aiTap("the Gender Male radio button");
    await agent.aiInput("the Mobile(10 Digits) text field", { value: "1123123123" });
    await agent.aiInput("the Subjects text field", { value: "Maths" });
    await page.keyboard.press("Enter");
    await agent.aiTap("the Sports checkbox");
    await agent.aiTap("the Reading checkbox");
    await agent.aiTap("the Music checkbox");
    await agent.aiInput("the Current Address text area", { value: "thomas adress" });
    await agent.aiTap("the City dropdown");
  // [[RECORDED_ACTIONS]]

});
