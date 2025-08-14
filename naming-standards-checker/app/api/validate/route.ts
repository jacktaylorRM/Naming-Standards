import { type NextRequest, NextResponse } from "next/server"
import { put } from "@vercel/blob"

// Production configuration
const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10MB
const MAX_FILES = 10
const ALLOWED_EXTENSIONS = [".pf", ".xdt", ".xml"]
const REQUEST_TIMEOUT = 30000 // 30 seconds

// Simple rate limiting (in production, use Redis or database)
const rateLimitMap = new Map<string, { count: number; resetTime: number }>()
const RATE_LIMIT_WINDOW = 60000 // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 10

function getRateLimitKey(request: NextRequest): string {
  // Use IP address for rate limiting
  return request.ip || request.headers.get("x-forwarded-for") || "unknown"
}

function checkRateLimit(key: string): boolean {
  const now = Date.now()
  const limit = rateLimitMap.get(key)

  if (!limit || now > limit.resetTime) {
    rateLimitMap.set(key, { count: 1, resetTime: now + RATE_LIMIT_WINDOW })
    return true
  }

  if (limit.count >= RATE_LIMIT_MAX_REQUESTS) {
    return false
  }

  limit.count++
  return true
}

function validateFile(file: File): { valid: boolean; error?: string } {
  // Check file size
  if (file.size > MAX_FILE_SIZE) {
    return { valid: false, error: `File ${file.name} exceeds maximum size of ${MAX_FILE_SIZE / 1024 / 1024}MB` }
  }

  // Check file extension
  const extension = file.name.toLowerCase().substring(file.name.lastIndexOf("."))
  if (!ALLOWED_EXTENSIONS.includes(extension)) {
    return { valid: false, error: `File ${file.name} has invalid extension. Allowed: ${ALLOWED_EXTENSIONS.join(", ")}` }
  }

  return { valid: true }
}

function transformN8nResponse(n8nResult: any): { issues: any[] } {
  console.log("Raw n8n response:", JSON.stringify(n8nResult, null, 2))

  const issues: any[] = []

  // Handle different possible response formats from n8n
  if (!n8nResult) {
    console.warn("Empty n8n response")
    return { issues: [] }
  }

  // Format 1: Direct issues array
  if (Array.isArray(n8nResult)) {
    return { issues: n8nResult }
  }

  // Format 2: Response with issues property
  if (n8nResult.issues && Array.isArray(n8nResult.issues)) {
    return { issues: n8nResult.issues }
  }

  // Format 3: Your original workflow format with testResult
  if (n8nResult.testResult === "Fail" && n8nResult.testDetails) {
    const details = n8nResult.testDetails.split("\n")
    let currentSection = ""

    details.forEach((line: string) => {
      line = line.trim()
      if (!line) return

      // Detect section headers
      if (line.includes("Invalid Field Names")) {
        currentSection = "naming"
      } else if (line.includes("Spelling Mistakes")) {
        currentSection = "spelling"
      } else if (line.includes("Control Type Errors")) {
        currentSection = "control"
      } else if (line.startsWith("•")) {
        // Parse individual issues
        const issueText = line.substring(1).trim()

        if (currentSection === "naming") {
          const match = issueText.match(/^(.+?)\s*→\s*(.+)$/)
          if (match) {
            issues.push({
              fileName: "template.xml",
              issueType: "Naming Mismatch",
              description: `Field name "${match[1]}" doesn't follow naming convention`,
              suggestion: match[2].includes("Did you mean") ? match[2] : "See naming convention table",
              severity: "error",
            })
          }
        } else if (currentSection === "spelling") {
          const match = issueText.match(/^"(.+?)"\s*→\s*"(.+?)"/)
          if (match) {
            issues.push({
              fileName: "template.xdt",
              issueType: "Spelling Error",
              description: `Misspelled word: "${match[1]}"`,
              suggestion: `Did you mean "${match[2]}"?`,
              severity: "warning",
            })
          }
        } else if (currentSection === "control") {
          issues.push({
            fileName: "template.pf",
            issueType: "Control Type Error",
            description: issueText,
            suggestion: "Check control type configuration",
            severity: "error",
          })
        }
      }
    })
  }

  // Format 4: Success response with no issues
  if (n8nResult.testResult === "Pass" || n8nResult.status === "success") {
    console.log("Validation passed - no issues found")
    return { issues: [] }
  }

  if (typeof n8nResult === "object") {
    // Look for common properties that might contain issues
    const possibleIssueArrays = ["errors", "warnings", "results", "data", "items"]

    for (const prop of possibleIssueArrays) {
      if (n8nResult[prop] && Array.isArray(n8nResult[prop])) {
        console.log(`Found issues in property: ${prop}`)
        return { issues: n8nResult[prop] }
      }
    }

    // If we have any object, try to create a generic issue from it
    if (Object.keys(n8nResult).length > 0) {
      issues.push({
        fileName: "Unknown",
        issueType: "Processing Result",
        description: `Workflow completed with result: ${JSON.stringify(n8nResult).substring(0, 200)}`,
        suggestion: "Check the n8n workflow output format",
        severity: "warning",
      })
    }
  }

  console.log(`Transformed ${issues.length} issues from n8n response`)
  return { issues }
}

// Development mode configuration - now more flexible
const DEVELOPMENT_MODE = process.env.N8N_DEV_MODE === "true" || process.env.NODE_ENV === "development"

function createMockValidationResult(files: File[]): { issues: any[] } {
  const issues: any[] = []

  files.forEach((file, index) => {
    const extension = file.name.toLowerCase().substring(file.name.lastIndexOf("."))

    // Add some mock issues based on file type
    if (extension === ".pf") {
      issues.push({
        fileName: file.name,
        issueType: "Naming Mismatch",
        description: "Variable name 'btnSubmit' doesn't follow camelCase convention",
        suggestion: "Use 'submitButton' instead",
        severity: "error",
      })
    } else if (extension === ".xml") {
      issues.push({
        fileName: file.name,
        issueType: "Field Name Issue",
        description: "Field name 'user_name' should use camelCase",
        suggestion: "Use 'userName' instead",
        severity: "warning",
      })
    } else if (extension === ".xdt") {
      issues.push({
        fileName: file.name,
        issueType: "Spelling Error",
        description: "Misspelled word: 'recieve'",
        suggestion: "Did you mean 'receive'?",
        severity: "warning",
      })
    }
  })

  return { issues }
}

export async function POST(request: NextRequest) {
  const startTime = Date.now()

  try {
    // Rate limiting
    const rateLimitKey = getRateLimitKey(request)
    if (!checkRateLimit(rateLimitKey)) {
      console.warn(`Rate limit exceeded for ${rateLimitKey}`)
      return NextResponse.json({ error: "Too many requests. Please try again later." }, { status: 429 })
    }

    const webhookUrl = "https://rightmarket.app.n8n.cloud/webhook-test/validate-naming"

    // Get the form data from the request
    const formData = await request.formData()
    const files: File[] = []

    // Extract and validate files
    for (const [key, value] of formData.entries()) {
      if (key.startsWith("file_") && value instanceof File) {
        const validation = validateFile(value)
        if (!validation.valid) {
          return NextResponse.json({ error: validation.error }, { status: 400 })
        }
        files.push(value)
      }
    }

    // Check file count
    if (files.length === 0) {
      return NextResponse.json({ error: "No valid files provided" }, { status: 400 })
    }

    if (files.length > MAX_FILES) {
      return NextResponse.json({ error: `Too many files. Maximum allowed: ${MAX_FILES}` }, { status: 400 })
    }

    console.log(`🚀 Processing ${files.length} files for validation`)
    console.log(`📡 Target webhook URL: ${webhookUrl}`)

    if (DEVELOPMENT_MODE) {
      console.log("🔧 Running in development mode - using enhanced mock validation")
      await new Promise((resolve) => setTimeout(resolve, 2000)) // Simulate processing time

      const mockResult = createMockValidationResult(files)
      console.log(`✅ Mock validation complete: ${mockResult.issues.length} issues found`)

      return NextResponse.json({
        ...mockResult,
        _developmentMode: true,
        _message: "This is mock data. Set N8N_DEV_MODE=false and configure your n8n webhook to use real validation.",
      })
    }

    if (!webhookUrl) {
      return NextResponse.json(
        {
          error: "N8N webhook URL required for production mode",
          details: "Set NEXT_PUBLIC_N8N_WEBHOOK_URL or enable N8N_DEV_MODE=true for testing",
        },
        { status: 500 },
      )
    }

    const n8nPayload: any = {
      folderName: `web-upload-${Date.now()}`,
      timestamp: new Date().toISOString(),
      source: "web-interface",
    }

    // Process each file and add to payload in the format expected by the workflow
    const uploadPromises = files.map(async (file) => {
      try {
        const buffer = await file.arrayBuffer()
        const timestamp = Date.now()
        const filename = `naming-check-${timestamp}-${file.name}`

        console.log(`📤 Uploading ${file.name} to Vercel Blob...`)

        const blob = await put(filename, buffer, {
          access: "public",
          addRandomSuffix: true,
        })

        const extension = file.name.toLowerCase().substring(file.name.lastIndexOf("."))
        const fileType = extension.substring(1) // Remove the dot (.pf -> pf)

        // The workflow looks for: key.startsWith('file_') && value
        // Then accesses: value.filename and value.data
        n8nPayload[`file_${fileType}`] = {
          filename: file.name,
          data: blob.url, // The workflow will use this as the file data/URL
        }

        console.log(`✅ Uploaded ${file.name} to ${blob.url}`)
        console.log(`📋 Added to payload as: file_${fileType}`)
        return blob.url
      } catch (uploadError) {
        console.error(`❌ Failed to upload ${file.name}:`, uploadError)
        throw new Error(`Failed to upload ${file.name}`)
      }
    })

    try {
      await Promise.all(uploadPromises)
      console.log(`✅ All ${files.length} files uploaded successfully`)
    } catch (uploadError) {
      console.error("❌ File upload failed:", uploadError)
      return NextResponse.json({ error: "Failed to process files for validation" }, { status: 500 })
    }

    console.log("📡 Sending payload to n8n webhook...")
    console.log("📋 Final payload structure:", JSON.stringify(n8nPayload, null, 2))

    const fileKeys = Object.keys(n8nPayload).filter((key) => key.startsWith("file_"))
    console.log(`📁 File keys being sent: ${fileKeys.join(", ")}`)
    fileKeys.forEach((key) => {
      console.log(`   ${key}: filename="${n8nPayload[key].filename}", data="${n8nPayload[key].data}"`)
    })

    // Create timeout controller
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT)

    try {
      console.log(`🔄 Making POST request to: ${webhookUrl}`)

      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "NamingStandardsChecker/1.0",
          "X-Request-Source": "web-interface",
          "X-Request-ID": `req-${Date.now()}`,
        },
        body: JSON.stringify(n8nPayload),
        signal: controller.signal,
      })

      clearTimeout(timeoutId)

      const responseText = await response.text()
      const duration = Date.now() - startTime

      console.log(`📨 N8N webhook response received:`)
      console.log(`   Status: ${response.status} ${response.statusText}`)
      console.log(`   Duration: ${duration}ms`)
      console.log(`   Response headers:`, Object.fromEntries(response.headers.entries()))
      console.log(`   Response body: ${responseText}`)

      if (!response.ok) {
        console.error(`❌ N8N webhook returned error status: ${response.status}`)

        return NextResponse.json(
          {
            error: "N8N webhook error",
            details: `Webhook returned status ${response.status}: ${response.statusText}`,
            responseBody: responseText,
            webhookUrl: webhookUrl,
            troubleshooting: {
              step1: "Check if your n8n workflow is active and running",
              step2: "Verify the webhook URL is correct in your n8n workflow",
              step3: "Check n8n execution logs for any errors",
              step4: "Test the webhook directly in n8n or with a tool like Postman",
            },
            payloadSent: n8nPayload,
          },
          { status: response.status },
        )
      }

      if (responseText.includes("Workflow could not be found")) {
        console.error("❌ N8N workflow not found - check if workflow is active")

        return NextResponse.json(
          {
            error: "N8N workflow not found",
            details: "The webhook endpoint exists but the workflow is not active or not found",
            troubleshooting: {
              step1: "Go to your n8n dashboard and make sure the 'Naming Standards and SpellCheck' workflow is ACTIVE",
              step2: "Check that the webhook node path matches: /webhook-test/validate-naming",
              step3: "Verify the webhook is set to accept POST requests",
              step4: "Test the workflow manually in n8n first",
            },
            webhookUrl: webhookUrl,
          },
          { status: 404 },
        )
      }

      if (responseText.includes("Invalid request") || responseText.includes("only public URLs are supported")) {
        console.error("❌ N8N workflow configuration issue:", responseText)

        return NextResponse.json(
          {
            error: "N8N workflow configuration issue",
            details: responseText,
            webhookUrl: webhookUrl,
            troubleshooting: {
              issue1: "Your workflow expects different input format than what we're sending",
              issue2: "Check the 'Process Files' node in your workflow",
              issue3: "The workflow should handle file URLs, not require Google Drive IDs",
            },
            payloadSent: n8nPayload,
            developmentMode: "Set N8N_DEV_MODE=true to test with mock data while fixing the workflow",
          },
          { status: 400 },
        )
      }

      if (!responseText || responseText.trim() === "") {
        console.warn("⚠️ N8N webhook returned empty response")

        return NextResponse.json({
          issues: [],
          _message: "N8N workflow completed but returned no data. This might be normal if no issues were found.",
          _emptyResponse: true,
        })
      }

      let result
      try {
        result = JSON.parse(responseText)
        console.log("✅ Successfully parsed n8n response as JSON")
      } catch (jsonError) {
        console.error("❌ Failed to parse n8n response as JSON:", jsonError)
        console.error("Raw response:", responseText)

        return NextResponse.json({
          issues: [
            {
              fileName: "System",
              issueType: "Workflow Response",
              description: `N8N workflow returned non-JSON response: ${responseText.substring(0, 200)}${responseText.length > 200 ? "..." : ""}`,
              suggestion: "Check if your n8n workflow is properly configured to return JSON results",
              severity: "error",
            },
          ],
          _workflowIssue: true,
          _rawResponse: responseText,
        })
      }

      const transformedResult = transformN8nResponse(result)

      if (!transformedResult || !Array.isArray(transformedResult.issues)) {
        console.error("❌ Transform function returned invalid format:", transformedResult)
        return NextResponse.json(
          {
            error: "Failed to process validation results",
            details: "Response transformation failed",
            rawResponse: result,
          },
          { status: 500 },
        )
      }

      console.log(`✅ Successfully processed ${files.length} files, found ${transformedResult.issues.length} issues`)

      return NextResponse.json(transformedResult)
    } catch (fetchError) {
      clearTimeout(timeoutId)

      if (fetchError instanceof Error && fetchError.name === "AbortError") {
        console.error("⏰ Request timeout after", REQUEST_TIMEOUT, "ms")
        return NextResponse.json(
          {
            error: "Request timeout",
            details: `N8N webhook did not respond within ${REQUEST_TIMEOUT / 1000} seconds`,
            troubleshooting: {
              check1: "Verify your n8n workflow is running and not stuck",
              check2: "Check if the webhook URL is accessible",
              check3: "Try with smaller files or fewer files",
            },
          },
          { status: 408 },
        )
      }

      console.error("❌ Network error calling n8n webhook:", fetchError)

      return NextResponse.json(
        {
          error: "Network error",
          details: fetchError instanceof Error ? fetchError.message : "Unknown network error",
          webhookUrl: webhookUrl,
          troubleshooting: {
            check1: "Verify the webhook URL is correct and accessible",
            check2: "Check if your n8n instance is running",
            check3: "Test the webhook URL directly in a browser or Postman",
          },
        },
        { status: 500 },
      )
    }
  } catch (error) {
    console.error("❌ API route error:", error)

    return NextResponse.json(
      {
        error: "Unexpected error occurred",
        details: error instanceof Error ? error.message : "Unknown error",
        troubleshooting: {
          step1: "Check the browser console for detailed error logs",
          step2: "Try enabling development mode: N8N_DEV_MODE=true",
          step3: "Verify all files are valid (.pf, .xml, .xdt) and under 10MB",
        },
      },
      { status: 500 },
    )
  }
}

export async function GET() {
  const webhookUrl = "https://rightmarket.app.n8n.cloud/webhook-test/validate-naming"

  try {
    console.log(`🧪 Testing n8n webhook connectivity: ${webhookUrl}`)

    const testPayload = {
      test: true,
      timestamp: new Date().toISOString(),
      message: "Connection test from web interface",
    }

    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "NamingStandardsChecker-Test/1.0",
      },
      body: JSON.stringify(testPayload),
    })

    const responseText = await response.text()

    return NextResponse.json({
      status: response.status,
      statusText: response.statusText,
      responseBody: responseText,
      headers: Object.fromEntries(response.headers.entries()),
      testPayload: testPayload,
      message: response.ok ? "✅ Webhook is reachable" : "❌ Webhook returned error",
    })
  } catch (error) {
    return NextResponse.json(
      {
        error: "Failed to connect to webhook",
        details: error instanceof Error ? error.message : "Unknown error",
        webhookUrl: webhookUrl,
      },
      { status: 500 },
    )
  }
}
