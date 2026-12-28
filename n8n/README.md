# Daily deadline check

Every day at 9 AM India time, n8n asks Helm to check all deadlines. Helm marks tasks at-risk or blocked and drafts nudges. **Nothing is sent until a team lead approves it.**

1. Create a random secret of at least 24 characters and add it to Helm's environment as `HELM_CRON_SECRET`, then redeploy.
2. In n8n, choose **Import from file** and pick `helm-daily-check.json`.
3. Open **Check deadlines in Helm** and create a **Header Auth** credential: name `Authorization`, value `Bearer <your secret>`.
4. In the same step, replace `YOUR-HELM-SITE` in the URL with your Helm address.
5. Press **Execute workflow** once to test, then turn the workflow on.
