# Complete N8N Workflow Setup Guide

## Overview
This guide will help you modify your existing n8n workflow to work seamlessly with the web interface while maintaining all your existing Google Sheets integration.

## Current Workflow Analysis
Your workflow currently:
- ✅ Validates naming standards against Google Sheets
- ✅ Performs spell checking with Google Gemini AI  
- ✅ Saves results to Google Sheets
- ❌ Uses Google Drive file downloads (needs modification)
- ❌ Expects Google Drive file IDs (needs modification)

## Required Modifications

### 1. Replace Google Drive Trigger with Webhook
**Current:** Google Drive folder watch trigger
**New:** Webhook trigger that accepts POST requests

\`\`\`json
{
  "node": "Webhook",
  "type": "n8n-nodes-base.webhook",
  "parameters": {
    "path": "validate-naming",
    "httpMethod": "POST",
    "responseMode": "responseNode"
  }
}
\`\`\`

### 2. Modify File Processing Nodes
**Current:** Google Drive "Download file" nodes
**New:** HTTP Request nodes that fetch from Vercel Blob URLs

Replace these nodes:
- `Download file3` (for .pf files)
- `Download file4` (for .xml files) 
- `Download file5` (for .xdt files)

With HTTP Request nodes:

\`\`\`json
{
  "node": "HTTP Request - PF File",
  "type": "n8n-nodes-base.httpRequest",
  "parameters": {
    "method": "GET",
    "url": "={{ $json.file_pf.url }}",
    "responseFormat": "file",
    "options": {
      "timeout": 30000
    }
  }
}
\`\`\`

\`\`\`json
{
  "node": "HTTP Request - XML File", 
  "type": "n8n-nodes-base.httpRequest",
  "parameters": {
    "method": "GET",
    "url": "={{ $json.file_xml.url }}",
    "responseFormat": "file",
    "options": {
      "timeout": 30000
    }
  }
}
\`\`\`

\`\`\`json
{
  "node": "HTTP Request - XDT File",
  "type": "n8n-nodes-base.httpRequest", 
  "parameters": {
    "method": "GET",
    "url": "={{ $json.file_xdt.url }}",
    "responseFormat": "file",
    "options": {
      "timeout": 30000
    }
  }
}
\`\`\`

### 3. Update Process Files Node
Modify the "Process Files" node to handle the new webhook payload format:

\`\`\`javascript
// Extract files from webhook payload
const files = [];
const folderName = $json.folderName || 'web-upload';

// Process uploaded files from web interface
const fileTypes = ['pf', 'xml', 'xdt'];
for (const fileType of fileTypes) {
  const fileKey = `file_${fileType}`;
  if ($json[fileKey] && $json[fileKey].url) {
    files.push({
      type: fileType,
      name: $json[fileKey].filename || `file.${fileType}`,
      url: $json[fileKey].url,
      size: $json[fileKey].size || 0
    });
  }
}

return files.map(file => ({
  json: {
    fileName: file.name,
    fileType: file.type,
    fileUrl: file.url,
    fileSize: file.size,
    folderName: folderName
  }
}));
\`\`\`

### 4. Add Response Node
Add a "Respond to Webhook" node at the end to return results to the web interface:

\`\`\`json
{
  "node": "Respond to Webhook",
  "type": "n8n-nodes-base.respondToWebhook",
  "parameters": {
    "responseBody": "={{ JSON.stringify({\n  \"testResult\": $json.testResult,\n  \"testDetails\": $json.testDetails,\n  \"issues\": $json.issues || [],\n  \"summary\": {\n    \"errors\": $json.errorCount || 0,\n    \"warnings\": $json.warningCount || 0,\n    \"processed\": $json.filesProcessed || 0\n  },\n  \"timestamp\": new Date().toISOString(),\n  \"workflowId\": \"{{ $workflow.id }}\"\n}) }}",
    "responseContentType": "application/json",
    "responseCode": 200
  }
}
\`\`\`

## Expected Payload Format
Your webhook will receive this payload from the web interface:

\`\`\`json
{
  "folderName": "web-upload-1692123456789",
  "timestamp": "2024-08-14T10:30:00.000Z",
  "file_pf": {
    "filename": "template.pf",
    "url": "https://blob.vercel-storage.com/...",
    "data": "https://blob.vercel-storage.com/...",
    "size": 12345,
    "type": "pf"
  },
  "file_xml": {
    "filename": "template.xml", 
    "url": "https://blob.vercel-storage.com/...",
    "data": "https://blob.vercel-storage.com/...",
    "size": 23456,
    "type": "xml"
  },
  "file_xdt": {
    "filename": "template.xdt",
    "url": "https://blob.vercel-storage.com/...", 
    "data": "https://blob.vercel-storage.com/...",
    "size": 34567,
    "type": "xdt"
  }
}
\`\`\`

## Expected Response Format
Your workflow should return this format for the web interface:

\`\`\`json
{
  "testResult": "Pass|Fail",
  "testDetails": "Detailed validation results...",
  "issues": [
    {
      "fileName": "template.xml",
      "issueType": "Naming Mismatch", 
      "description": "Field name doesn't follow convention",
      "suggestion": "Use camelCase naming",
      "severity": "error"
    }
  ],
  "summary": {
    "errors": 2,
    "warnings": 1, 
    "processed": 3
  },
  "timestamp": "2024-08-14T10:30:15.000Z",
  "workflowId": "workflow_123"
}
\`\`\`

## Testing Your Workflow

1. **Enable Development Mode** in your web interface:
   - Set `N8N_DEV_MODE=true` in environment variables
   - This allows testing the UI while you modify the workflow

2. **Test Webhook Endpoint**:
   \`\`\`bash
   curl -X POST https://your-n8n-instance.com/webhook/validate-naming \
     -H "Content-Type: application/json" \
     -d '{"folderName": "test", "file_pf": {"url": "https://example.com/test.pf"}}'
   \`\`\`

3. **Verify Response Format**:
   - Check that your workflow returns valid JSON
   - Ensure the response includes the expected fields
   - Test with actual file URLs from Vercel Blob

## Maintaining Google Sheets Integration

Your existing Google Sheets integration will continue to work:
- ✅ Naming standards lookup remains unchanged
- ✅ Results saving to Google Sheets remains unchanged  
- ✅ Spell checking with Google Gemini remains unchanged
- ✅ All validation logic remains unchanged

Only the file input method changes from Google Drive to HTTP URLs.

## Troubleshooting

**Common Issues:**
1. **"Invalid request, only public URLs are supported"** - Your workflow still has Google Drive nodes
2. **"Failed to parse JSON"** - Your workflow isn't returning valid JSON
3. **"Timeout"** - File download from Blob storage is taking too long

**Debug Steps:**
1. Check n8n execution logs for detailed error messages
2. Test individual HTTP Request nodes with sample URLs
3. Verify webhook URL is correct and accessible
4. Enable development mode to test UI independently

## Benefits After Setup

✅ **Seamless Integration**: Web uploads → n8n validation → Google Sheets storage
✅ **Dual Storage**: Results saved to both Google Sheets and local browser storage  
✅ **Better UX**: Instant feedback, progress indicators, result history
✅ **Maintained Workflow**: All your existing validation logic preserved
✅ **Scalable**: Can handle multiple file types and validation rules
