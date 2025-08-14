# Production Setup Guide

## Prerequisites
- Next.js application deployed (Vercel recommended)
- N8N workflow configured and accessible
- Environment variables configured

## N8N Workflow Requirements

Your N8N workflow should:

1. **Accept file uploads** via webhook
2. **Process files** according to your naming standards
3. **Return JSON response** in this format:

\`\`\`json
{
  "issues": [
    {
      "fileName": "example.pf",
      "issueType": "Naming Mismatch",
      "description": "Variable name doesn't follow convention",
      "suggestion": "Use camelCase naming",
      "severity": "error" // or "warning" or "info"
    }
  ]
}
\`\`\`

## Security Features

✅ **File Validation**: Only .pf, .xdt, .xml files accepted  
✅ **Size Limits**: 10MB per file, 10 files maximum  
✅ **Rate Limiting**: 10 requests per minute per IP  
✅ **Request Timeout**: 30 second timeout protection  
✅ **Error Sanitization**: Safe error messages for users  
✅ **Input Validation**: Comprehensive file and request validation  

## Production Features

✅ **Progress Indicators**: Real-time validation progress  
✅ **Error Handling**: Graceful error recovery with retry options  
✅ **Logging**: Comprehensive server-side logging  
✅ **Performance**: Optimized file handling and processing  
✅ **User Experience**: Loading states, notifications, and feedback  

## Deployment Checklist

- [ ] Set `NEXT_PUBLIC_N8N_WEBHOOK_URL` environment variable
- [ ] Test N8N webhook returns proper JSON format
- [ ] Configure CORS on N8N if needed
- [ ] Set up monitoring/logging (Vercel Analytics recommended)
- [ ] Test file upload limits and validation
- [ ] Verify error handling works correctly
- [ ] Test rate limiting functionality
- [ ] Ensure timeout handling works

## Environment Variables

Copy `.env.example` to `.env.local` and configure:

\`\`\`bash
# Required
NEXT_PUBLIC_N8N_WEBHOOK_URL=https://your-n8n-instance.com/webhook/naming-standards

# Optional (for enhanced features)
API_SECRET_KEY=your-secret-key
DATABASE_URL=your-database-url
SMTP_HOST=your-smtp-host
\`\`\`

## Monitoring

Monitor these areas:
- **API Logs**: Check Vercel Functions logs for API errors
- **N8N Logs**: Monitor workflow execution in n8n
- **Client Errors**: Browser console for frontend issues
- **Performance**: File processing times and success rates

## Troubleshooting

**Common Issues:**

1. **"Service configuration error"**
   - Check `NEXT_PUBLIC_N8N_WEBHOOK_URL` is set correctly

2. **"Request timeout"**
   - Files too large or n8n workflow taking too long
   - Consider optimizing your n8n workflow

3. **"Invalid response format"**
   - N8N workflow not returning proper JSON structure
   - Verify response format matches expected schema

4. **"Too many requests"**
   - Rate limiting triggered
   - Wait 1 minute or implement user authentication

## Support

For issues:
1. Check browser console for client errors
2. Check Vercel function logs for API errors  
3. Verify N8N webhook is responding correctly
4. Test with small files first
5. Review this setup guide

## Next Steps

Consider adding:
- User authentication for personalized history
- Database storage for persistent results
- Email notifications for completed validations
- Advanced analytics and reporting
- Webhook security with API keys
