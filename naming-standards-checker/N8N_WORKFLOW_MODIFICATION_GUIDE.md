# N8N Workflow Modification Guide

Your current n8n workflow is designed for Google Drive integration, but our web interface sends HTTP URLs. Here's how to modify your workflow to work with the web interface:

## Required Changes

### 1. Update File Download Nodes

Replace these Google Drive nodes with HTTP Request nodes:
- `Download file3` (for .pf files)
- `Download file4` (for .xml files) 
- `Download file5` (for .xdt files)

### 2. Configure HTTP Request Nodes

For each HTTP Request node:

**Settings:**
- Method: `GET`
- URL: `{{ $json.url }}` (this will use the URL from our payload)
- Response Format: `File`
- Binary Property Name: `data`

**Advanced Options:**
- Follow Redirects: `true`
- Timeout: `30000` (30 seconds)

### 3. Update the Process Files Node

Your current "Process Files" node code should work with our new payload format. We send:

\`\`\`json
{
  "folderName": "web-upload-1234567890",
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
    "size": 67890,
    "type": "xml"
  }
}
\`\`\`

### 4. Update Switch Node Connections

Make sure the Switch node (`Switch1`) connects to the new HTTP Request nodes instead of the Google Drive download nodes.

### 5. Test the Modified Workflow

1. Save your modified workflow
2. Test it with the web interface
3. Check the n8n execution logs for any errors
4. Verify that files are being downloaded and processed correctly

## Troubleshooting

### Common Issues:

1. **"Invalid request" errors**: Make sure the HTTP Request nodes are configured correctly
2. **File not found**: Check that the URLs in the payload are accessible
3. **Binary data issues**: Ensure HTTP Request nodes have "Response Format" set to "File"
4. **Timeout errors**: Increase the timeout in HTTP Request nodes if needed

### Debug Steps:

1. Check the webhook payload in n8n execution logs
2. Verify HTTP Request nodes are receiving the correct URLs
3. Test downloading a file URL manually to ensure it's accessible
4. Check that binary data is being passed correctly to extraction nodes

## Alternative: Webhook Test Mode

If you need to test the web interface while modifying the workflow, set this environment variable:

\`\`\`
N8N_DEV_MODE=true
\`\`\`

This will use mock validation data instead of calling your n8n workflow.
