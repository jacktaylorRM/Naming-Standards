# N8N Webhook Setup for File URLs

Your n8n workflow expects public URLs to files, not direct file uploads. I've updated the API to upload files to Vercel Blob and send the URLs to your workflow.

## Expected Webhook Input Format

Your n8n webhook will now receive JSON data like this:

\`\`\`json
{
  "folderName": "web-upload-1703123456789",
  "fileUrls": {
    "pf": "https://blob.vercel-storage.com/temp-123-template.pf",
    "xml": "https://blob.vercel-storage.com/temp-123-template.xml", 
    "xdt": "https://blob.vercel-storage.com/temp-123-template.xdt"
  },
  "pf": "https://blob.vercel-storage.com/temp-123-template.pf",
  "xml": "https://blob.vercel-storage.com/temp-123-template.xml",
  "xdt": "https://blob.vercel-storage.com/temp-123-template.xdt"
}
\`\`\`

## Modify Your N8N Workflow

1. **Change the trigger** from Google Drive to Webhook
2. **Update file processing nodes** to download from the provided URLs instead of Google Drive
3. **Use HTTP Request nodes** to fetch file content from the URLs

## Example N8N Nodes to Add

1. **Webhook Trigger**: Receives the JSON payload
2. **HTTP Request Nodes**: Download files from the URLs
3. **Continue with your existing processing logic**

The files will be temporarily stored on Vercel Blob and automatically cleaned up.
