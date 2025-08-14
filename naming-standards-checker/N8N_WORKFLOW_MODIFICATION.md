# Modifying Your N8N Workflow for Webhook Integration

Your current n8n workflow is designed to work with Google Drive triggers, but you need to modify it to accept webhook inputs with file URLs.

## Required Changes to Your N8N Workflow

### 1. Replace Google Drive Trigger with Webhook Trigger

1. **Delete the Google Drive trigger node** at the beginning of your workflow
2. **Add a Webhook trigger node** as the first node:
   - Set HTTP Method to `POST`
   - Set Response Mode to `Respond to Webhook`
   - Copy the webhook URL and set it as your `NEXT_PUBLIC_N8N_WEBHOOK_URL`

### 2. Update File Processing Logic

Your webhook will now receive this payload structure:
\`\`\`json
{
  "trigger": "webhook",
  "files": [
    {
      "name": "template.pf",
      "url": "https://blob.vercel-storage.com/...",
      "type": "pf",
      "size": 1024
    }
  ],
  "projectName": "web-upload-1234567890",
  "timestamp": "2024-01-01T12:00:00.000Z"
}
\`\`\`

### 3. Add HTTP Request Nodes to Download Files

After the webhook trigger, add HTTP Request nodes to download each file:

**For each file type (.pf, .xml, .xdt):**
1. Add an **HTTP Request node**
2. Set Method to `GET`
3. Set URL to: `{{ $json.files.find(f => f.type === 'pf')?.url }}` (adjust type as needed)
4. Set Response Format to `File`

### 4. Update File Processing Nodes

Modify your existing file processing nodes to work with the downloaded files instead of Google Drive files.

### 5. Format the Response

At the end of your workflow, add a **Respond to Webhook node** that returns:
\`\`\`json
{
  "issues": [
    {
      "fileName": "template.pf",
      "issueType": "Naming Mismatch",
      "description": "Variable name doesn't follow convention",
      "suggestion": "Use camelCase naming",
      "severity": "error"
    }
  ]
}
\`\`\`

## Testing Your Modified Workflow

1. Save your modified workflow
2. Copy the webhook URL from the Webhook trigger node
3. Set it as your `NEXT_PUBLIC_N8N_WEBHOOK_URL` environment variable
4. Test the integration using your web interface

## Troubleshooting

- **"Invalid request" errors**: Check that your webhook trigger is properly configured
- **File download failures**: Ensure the HTTP Request nodes are set to download from the correct URLs
- **Response format errors**: Make sure your final response matches the expected JSON structure

Your workflow should now accept file uploads from the web interface and process them using your existing validation logic.
