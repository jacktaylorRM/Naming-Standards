# N8N Workflow Setup Guide

## Overview
This guide helps you set up your n8n workflow to work with the web-based naming standards checker.

## Step 1: Create Webhook Workflow

1. **Import the workflow**: Use the `n8n-webhook-workflow.json` file as a starting point
2. **Add webhook node**: Configure it to accept POST requests at `/validate-naming`
3. **Enable webhook**: Make sure the webhook is active and note the URL

## Step 2: Adapt Your Existing Workflow

Your current workflow needs these modifications:

### Replace Google Drive Trigger
- Remove the Google Drive trigger node
- Replace with the webhook node from Step 1

### Modify File Processing
- Update the file extraction logic to handle uploaded files instead of Google Drive files
- The webhook will receive files as form data

### Update Response Format
Your workflow should return JSON in this format:
\`\`\`json
{
  "testResult": "Pass" | "Fail",
  "testDetails": "Detailed error descriptions...",
  "testId": "unique-id",
  "folderName": "upload-folder-name",
  "timeExecuted": "timestamp"
}
\`\`\`

## Step 3: Configure Environment Variables

Set your webhook URL in the environment:
\`\`\`
NEXT_PUBLIC_N8N_WEBHOOK_URL=https://your-n8n-instance.com/webhook/validate-naming
\`\`\`

## Step 4: Test the Integration

1. Upload test files through the web interface
2. Check n8n execution logs
3. Verify the response format matches expectations

## Expected File Processing

The workflow should handle:
- **.pf files**: Extract variable names and validate against naming conventions
- **.xml files**: Extract field names and validate naming standards  
- **.xdt files**: Perform spell checking on text content

## Troubleshooting

- **CORS Issues**: Ensure your n8n instance allows requests from your domain
- **File Size**: Check n8n's file upload limits
- **Response Format**: Verify the JSON response structure matches the expected format
