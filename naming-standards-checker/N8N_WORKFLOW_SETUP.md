# N8N Workflow Setup Guide

## Problem
Your existing n8n workflow is designed for Google Drive integration, but the web interface sends webhook requests with file URLs. This causes the "Invalid request, only public URLs are supported" error.

## Solution
You need to modify your n8n workflow to accept webhook inputs instead of Google Drive triggers.

## Step-by-Step Instructions

### 1. Create a New Webhook Trigger
1. Open your n8n workflow
2. Delete or disable the Google Drive trigger node
3. Add a new **Webhook** trigger node
4. Set the HTTP Method to **POST**
5. Copy the webhook URL and set it as `NEXT_PUBLIC_N8N_WEBHOOK_URL` in your environment

### 2. Process the Webhook Payload
The web interface sends this payload format:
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

### 3. Download Files from URLs
Add **HTTP Request** nodes to download each file:

1. Add a **Split In Batches** node after the webhook to process each file
2. For each file, add an **HTTP Request** node:
   - Method: **GET**
   - URL: `{{ $json.url }}`
   - Response Format: **File**
3. Save the downloaded file content for processing

### 4. Process Files by Type
Based on the file type, route to your existing processing logic:
- `.pf` files → Variable name extraction
- `.xml` files → Field name extraction  
- `.xdt` files → Spell checking

### 5. Return Results
Ensure your workflow returns results in this format:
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

## Testing Mode
For development and testing, you can enable mock mode:

1. Set environment variable: `N8N_DEV_MODE=true`
2. The API will return mock validation results without calling n8n
3. This lets you test the UI while setting up the workflow

## Troubleshooting

### Common Issues:
1. **"Invalid request"** → Workflow still using Google Drive trigger
2. **"Failed to fetch"** → CORS issues, use the API route proxy
3. **"Timeout"** → Workflow taking too long, optimize processing
4. **"Invalid JSON"** → Workflow not returning proper JSON format

### Debug Steps:
1. Check the n8n workflow execution logs
2. Verify the webhook URL is correct
3. Test the webhook directly with a tool like Postman
4. Enable development mode to test UI functionality
</md>
