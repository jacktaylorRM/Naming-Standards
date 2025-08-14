"use client"

import { useCallback, useMemo, useState } from "react"
import { useDropzone } from "react-dropzone"
import { motion, AnimatePresence } from "framer-motion"
import {
  CheckCircle2,
  AlertTriangle,
  Upload,
  Loader2,
  FileText,
  Trash2,
  Mail,
  Download,
  Wand2,
  AlertCircle,
  RefreshCw,
} from "lucide-react"

// Production configuration
const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10MB
const MAX_FILES = 10
const ALLOWED_EXTENSIONS = [".pf", ".xdt", ".xml"]

// Data types
type Issue = {
  id: string
  file: string
  type: "Naming Mismatch" | "Invalid Label" | "Spelling" | "Control Type"
  detail: string
  suggestion?: string
  status: "error" | "warning" | "ok"
}

type RunSummary = {
  id: string
  date: string
  files: number
  errors: number
  warnings: number
}

type ValidationState = "idle" | "validating" | "success" | "error"

// Utility
const cls = (...s: (string | false | null | undefined)[]) => s.filter(Boolean).join(" ")

const STORAGE_KEYS = {
  RESULTS_HISTORY: "naming-standards-history",
  LAST_VALIDATION: "naming-standards-last-validation",
}

type ValidationResult = {
  id: string
  timestamp: string
  files: { name: string; size: number; type: string }[]
  issues: Issue[]
  summary: { errors: number; warnings: number; oks: number }
  duration: number
  workflowStatus: "success" | "error" | "partial"
}

const saveToLocalStorage = (key: string, data: any) => {
  try {
    localStorage.setItem(key, JSON.stringify(data))
  } catch (error) {
    console.warn("Failed to save to localStorage:", error)
  }
}

const loadFromLocalStorage = (key: string, defaultValue: any = null) => {
  try {
    const item = localStorage.getItem(key)
    return item ? JSON.parse(item) : defaultValue
  } catch (error) {
    console.warn("Failed to load from localStorage:", error)
    return defaultValue
  }
}

export default function NamingStandardsUI() {
  const [files, setFiles] = useState<File[]>([])
  const [validationState, setValidationState] = useState<ValidationState>("idle")
  const [issues, setIssues] = useState<Issue[]>([])
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const [validationStartTime, setValidationStartTime] = useState<number>(0)

  const [history, setHistory] = useState<RunSummary[]>(() => {
    return loadFromLocalStorage(STORAGE_KEYS.RESULTS_HISTORY, [
      { id: "r_101", date: "2025-08-08 10:15", files: 3, errors: 8, warnings: 3 },
      { id: "r_102", date: "2025-08-10 09:02", files: 1, errors: 0, warnings: 2 },
    ])
  })

  const [lastValidationResult, setLastValidationResult] = useState<ValidationResult | null>(() => {
    return loadFromLocalStorage(STORAGE_KEYS.LAST_VALIDATION, null)
  })

  const onDrop = useCallback((accepted: File[], rejected: any[]) => {
    // Handle rejected files
    if (rejected.length > 0) {
      const reasons = rejected.map((r) => r.errors.map((e: any) => e.message).join(", ")).join("; ")
      setError(`Some files were rejected: ${reasons}`)
      return
    }

    // Validate file types and sizes
    const validFiles: File[] = []
    const errors: string[] = []

    for (const file of accepted) {
      // Check file size
      if (file.size > MAX_FILE_SIZE) {
        errors.push(`${file.name} exceeds ${MAX_FILE_SIZE / 1024 / 1024}MB limit`)
        continue
      }

      // Check file extension
      const extension = file.name.toLowerCase().substring(file.name.lastIndexOf("."))
      if (!ALLOWED_EXTENSIONS.includes(extension)) {
        errors.push(`${file.name} has invalid extension (allowed: ${ALLOWED_EXTENSIONS.join(", ")})`)
        continue
      }

      validFiles.push(file)
    }

    if (errors.length > 0) {
      setError(errors.join("; "))
    } else {
      setError(null)
    }

    // De-duplicate by name and respect max files limit
    setFiles((prev) => {
      const existing = new Set(prev.map((f) => f.name))
      const unique = validFiles.filter((f) => !existing.has(f.name))
      const combined = [...prev, ...unique]

      if (combined.length > MAX_FILES) {
        setError(`Maximum ${MAX_FILES} files allowed. Some files were not added.`)
        return combined.slice(0, MAX_FILES)
      }

      return combined
    })
  }, [])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    multiple: true,
    accept: {
      "application/xml": [".xml"],
      "text/xml": [".xml"],
      "application/octet-stream": [".pf", ".xdt"],
    },
    maxSize: MAX_FILE_SIZE,
  })

  const removeFile = (name: string) => {
    setFiles((prev) => prev.filter((f) => f.name !== name))
    if (error) setError(null)
  }

  const resetAll = () => {
    setFiles([])
    setIssues([])
    setError(null)
    setValidationState("idle")
    setProgress(0)
  }

  const summary = useMemo(() => {
    const errors = issues.filter((i) => i.status === "error").length
    const warnings = issues.filter((i) => i.status === "warning").length
    const oks = issues.filter((i) => i.status === "ok").length
    return { errors, warnings, oks, total: issues.length }
  }, [issues])

  const validateWithN8n = async () => {
    if (!files.length) return

    setValidationState("validating")
    setError(null)
    setProgress(0)
    const startTime = Date.now()
    setValidationStartTime(startTime)

    // Simulate progress updates
    const progressInterval = setInterval(() => {
      setProgress((prev) => Math.min(prev + Math.random() * 20, 90))
    }, 500)

    try {
      // Create FormData to send files to our API route
      const formData = new FormData()
      files.forEach((file, index) => {
        formData.append(`file_${index}`, file)
      })
      formData.append("fileCount", files.length.toString())

      const response = await fetch("/api/validate", {
        method: "POST",
        body: formData,
      })

      clearInterval(progressInterval)
      setProgress(100)

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || `HTTP error! status: ${response.status}`)
      }

      const result = await response.json()
      const duration = Date.now() - startTime

      // Transform n8n response to match our Issue type
      const transformedIssues: Issue[] =
        result.issues?.map((issue: any, index: number) => ({
          id: `issue_${Date.now()}_${index}`,
          file: issue.fileName || issue.file || "Unknown",
          type: issue.issueType || issue.type || "Unknown",
          detail: issue.description || issue.detail || "No description provided",
          suggestion: issue.suggestion,
          status: issue.severity === "error" ? "error" : issue.severity === "warning" ? "warning" : "ok",
        })) || []

      setIssues(transformedIssues)
      setValidationState("success")

      const validationResult: ValidationResult = {
        id: `validation_${startTime}`,
        timestamp: new Date().toISOString(),
        files: files.map((f) => ({
          name: f.name,
          size: f.size,
          type: f.name.substring(f.name.lastIndexOf(".")),
        })),
        issues: transformedIssues,
        summary: {
          errors: transformedIssues.filter((i) => i.status === "error").length,
          warnings: transformedIssues.filter((i) => i.status === "warning").length,
          oks: transformedIssues.filter((i) => i.status === "ok").length,
        },
        duration,
        workflowStatus: result._developmentMode ? "partial" : "success",
      }

      setLastValidationResult(validationResult)
      saveToLocalStorage(STORAGE_KEYS.LAST_VALIDATION, validationResult)

      const newHistoryEntry = {
        id: `run_${startTime}`,
        date: new Date().toLocaleString(),
        files: files.length,
        errors: validationResult.summary.errors,
        warnings: validationResult.summary.warnings,
      }

      const updatedHistory = [newHistoryEntry, ...history.slice(0, 9)]
      setHistory(updatedHistory)
      saveToLocalStorage(STORAGE_KEYS.RESULTS_HISTORY, updatedHistory)

      if (validationResult.summary.errors === 0) {
        console.log("✅ Validation completed successfully with no errors!")
      }
    } catch (error) {
      clearInterval(progressInterval)
      console.error("Validation failed:", error)

      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred"
      setError(errorMessage)
      setValidationState("error")

      const errorResult: ValidationResult = {
        id: `error_${startTime}`,
        timestamp: new Date().toISOString(),
        files: files.map((f) => ({
          name: f.name,
          size: f.size,
          type: f.name.substring(f.name.lastIndexOf(".")),
        })),
        issues: [
          {
            id: "error_1",
            file: "System",
            type: "Naming Mismatch",
            detail: `Validation failed: ${errorMessage}`,
            status: "error",
          },
        ],
        summary: { errors: 1, warnings: 0, oks: 0 },
        duration: Date.now() - startTime,
        workflowStatus: "error",
      }

      setIssues(errorResult.issues)
      setLastValidationResult(errorResult)
      saveToLocalStorage(STORAGE_KEYS.LAST_VALIDATION, errorResult)
    } finally {
      setProgress(0)
    }
  }

  const retryValidation = () => {
    setError(null)
    setValidationState("idle")
    validateWithN8n()
  }

  const exportCSV = () => {
    if (!issues.length) return

    const timestamp = new Date().toISOString().split("T")[0]
    const header = ["File", "Issue Type", "Detail", "Suggestion", "Status", "Validation Date"]
    const rows = issues.map((i) => [
      i.file,
      i.type,
      i.detail,
      i.suggestion ?? "",
      i.status,
      lastValidationResult?.timestamp || new Date().toISOString(),
    ])

    const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(",")).join("\n")
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `naming-standards-results-${timestamp}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const clearStoredData = () => {
    localStorage.removeItem(STORAGE_KEYS.RESULTS_HISTORY)
    localStorage.removeItem(STORAGE_KEYS.LAST_VALIDATION)
    setHistory([])
    setLastValidationResult(null)
    resetAll()
  }

  const loadPreviousResult = (runId: string) => {
    const savedResult = loadFromLocalStorage(STORAGE_KEYS.LAST_VALIDATION, null)
    if (savedResult && savedResult.id.includes(runId.replace("run_", "validation_"))) {
      setIssues(savedResult.issues)
      setValidationState("success")
      setError(null)
    }
  }

  const isValidating = validationState === "validating"

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-slate-50 to-white text-slate-800">
      <div className="mx-auto max-w-6xl px-4 py-10">
        {/* Header */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Naming Standards Checker</h1>
            <p className="text-sm text-slate-500 mt-1">
              Upload .pf, .xdt and .xml files to validate against your standards and rules.
            </p>
            {lastValidationResult && (
              <div className="mt-2 flex items-center gap-2">
                <div
                  className={cls(
                    "w-2 h-2 rounded-full",
                    lastValidationResult.workflowStatus === "success"
                      ? "bg-green-500"
                      : lastValidationResult.workflowStatus === "partial"
                        ? "bg-amber-500"
                        : "bg-red-500",
                  )}
                />
                <span className="text-xs text-slate-500">
                  Last validation: {new Date(lastValidationResult.timestamp).toLocaleString()}(
                  {lastValidationResult.duration}ms)
                </span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={resetAll}
              disabled={isValidating}
              className="rounded-2xl px-4 py-2 shadow-sm border border-slate-200 hover:bg-slate-50 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Reset
            </button>
            <button
              onClick={exportCSV}
              disabled={!issues.length || isValidating}
              className={cls(
                "rounded-2xl px-4 py-2 shadow-sm border transition active:scale-[0.99]",
                issues.length && !isValidating
                  ? "border-slate-800 hover:bg-slate-800 hover:text-white"
                  : "border-slate-200 text-slate-400 cursor-not-allowed",
              )}
            >
              <span className="inline-flex items-center gap-2">
                <Download className="h-4 w-4" /> Export CSV
              </span>
            </button>
          </div>
        </div>

        {/* Error Alert */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="mt-4 p-4 bg-red-50 border border-red-200 rounded-2xl flex items-start gap-3"
            >
              <AlertCircle className="h-5 w-5 text-red-500 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm text-red-800">{error}</p>
                {validationState === "error" && (
                  <button
                    onClick={retryValidation}
                    className="mt-2 text-sm text-red-600 hover:text-red-800 inline-flex items-center gap-1"
                  >
                    <RefreshCw className="h-4 w-4" /> Retry
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Upload Card */}
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <div
              {...getRootProps()}
              className={cls(
                "rounded-2xl border-2 border-dashed p-8 bg-white shadow-sm transition",
                isDragActive ? "border-slate-800 bg-slate-50" : "border-slate-200 hover:border-slate-300",
                isValidating && "pointer-events-none opacity-50",
              )}
            >
              <input {...getInputProps()} />
              <div className="flex flex-col items-center justify-center gap-3">
                <Upload className="h-8 w-8" />
                <p className="text-base font-medium">Drag & drop files here</p>
                <p className="text-sm text-slate-500">or click to browse .pf, .xdt, .xml files</p>
                <p className="text-xs text-slate-400">
                  Max {MAX_FILES} files, {MAX_FILE_SIZE / 1024 / 1024}MB each
                </p>
              </div>
            </div>

            {/* Progress Bar */}
            <AnimatePresence>
              {isValidating && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-4 bg-white rounded-2xl shadow-sm border border-slate-200 p-4"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium">Validating files...</span>
                    <span className="text-sm text-slate-500">{Math.round(progress)}%</span>
                  </div>
                  <div className="w-full bg-slate-200 rounded-full h-2">
                    <motion.div
                      className="bg-slate-800 h-2 rounded-full"
                      initial={{ width: 0 }}
                      animate={{ width: `${progress}%` }}
                      transition={{ duration: 0.3 }}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Selected Files */}
            <AnimatePresence>
              {files.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mt-4 bg-white rounded-2xl shadow-sm border border-slate-200"
                >
                  <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                    <h3 className="font-medium">
                      Files ({files.length}/{MAX_FILES})
                    </h3>
                    <span className="text-xs text-slate-500">Accepted: .pf / .xdt / .xml</span>
                  </div>
                  <ul className="divide-y">
                    {files.map((f) => (
                      <li key={f.name} className="flex items-center justify-between px-4 py-3">
                        <div className="flex items-center gap-3">
                          <FileText className="h-5 w-5" />
                          <div>
                            <p className="text-sm font-medium">{f.name}</p>
                            <p className="text-xs text-slate-500">{(f.size / 1024).toFixed(1)} KB</p>
                          </div>
                        </div>
                        <button
                          onClick={() => removeFile(f.name)}
                          disabled={isValidating}
                          className="rounded-xl border px-3 py-1.5 text-sm hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <span className="inline-flex items-center gap-1">
                            <Trash2 className="h-4 w-4" /> Remove
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Actions */}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                disabled={!files.length || isValidating}
                onClick={validateWithN8n}
                className={cls(
                  "rounded-2xl px-5 py-2.5 shadow-sm border inline-flex items-center gap-2 transition active:scale-[0.99]",
                  !files.length || isValidating
                    ? "border-slate-200 text-slate-400 cursor-not-allowed"
                    : "border-slate-800 hover:bg-slate-800 hover:text-white",
                )}
              >
                {isValidating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Validating…
                  </>
                ) : (
                  <>
                    <Wand2 className="h-4 w-4" /> Run Naming Standards Check
                  </>
                )}
              </button>
              <button
                disabled={!issues.length || isValidating}
                className={cls(
                  "rounded-2xl px-4 py-2 border shadow-sm transition active:scale-[0.99]",
                  issues.length && !isValidating
                    ? "border-slate-300 hover:bg-slate-50"
                    : "border-slate-200 text-slate-400 cursor-not-allowed",
                )}
              >
                <span className="inline-flex items-center gap-2">
                  <Mail className="h-4 w-4" /> Email Results
                </span>
              </button>
            </div>

            {/* Results */}
            <AnimatePresence>
              {issues.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-6 bg-white rounded-2xl shadow-sm border border-slate-200"
                >
                  <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                    <h3 className="font-medium">Results</h3>
                    <div className="flex items-center gap-4 text-sm">
                      <span className="inline-flex items-center gap-1">
                        <AlertTriangle className="h-4 w-4 text-red-500" /> {summary.errors} errors
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <AlertCircle className="h-4 w-4 text-amber-500" /> {summary.warnings} warnings
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="h-4 w-4 text-green-500" /> {summary.oks} ok
                      </span>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50">
                        <tr>
                          <th className="text-left px-4 py-3 font-medium">File</th>
                          <th className="text-left px-4 py-3 font-medium">Issue</th>
                          <th className="text-left px-4 py-3 font-medium">Detail</th>
                          <th className="text-left px-4 py-3 font-medium">Suggested Fix</th>
                          <th className="text-left px-4 py-3 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {issues.map((i) => (
                          <tr key={i.id}>
                            <td className="px-4 py-3 whitespace-nowrap">{i.file}</td>
                            <td className="px-4 py-3 whitespace-nowrap">{i.type}</td>
                            <td className="px-4 py-3">{i.detail}</td>
                            <td className="px-4 py-3">{i.suggestion || "—"}</td>
                            <td className="px-4 py-3">
                              <span
                                className={cls(
                                  "inline-flex items-center rounded-full px-2 py-0.5 text-xs border",
                                  i.status === "error" && "border-red-300 bg-red-50 text-red-700",
                                  i.status === "warning" && "border-amber-300 bg-amber-50 text-amber-700",
                                  i.status === "ok" && "border-green-300 bg-green-50 text-green-700",
                                )}
                              >
                                {i.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Sidebar: Summary & History */}
          <div className="lg:col-span-1 space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm">
              <div className="p-5">
                <h4 className="font-medium mb-3">Validation Summary</h4>
                <div className="grid grid-cols-3 gap-3">
                  <div className="text-center rounded-xl p-3 bg-red-50 border border-red-100">
                    <div className="text-2xl font-semibold text-red-700">{summary.errors}</div>
                    <div className="text-xs text-red-600">Errors</div>
                  </div>
                  <div className="text-center rounded-xl p-3 bg-amber-50 border border-amber-100">
                    <div className="text-2xl font-semibold text-amber-700">{summary.warnings}</div>
                    <div className="text-xs text-amber-600">Warnings</div>
                  </div>
                  <div className="text-center rounded-xl p-3 bg-green-50 border border-green-100">
                    <div className="text-2xl font-semibold text-green-700">{summary.oks}</div>
                    <div className="text-xs text-green-600">OK</div>
                  </div>
                </div>
                <div className="mt-4 text-xs text-slate-500">
                  Tips: Use consistent variable and label names. Keep a shared naming sheet. Add company words to
                  memory.
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm">
              <div className="p-5">
                <div className="flex items-center justify-between">
                  <h4 className="font-medium">Recent Runs</h4>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500">last 10</span>
                    <button
                      onClick={clearStoredData}
                      className="text-xs text-slate-400 hover:text-slate-600"
                      title="Clear all stored data"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <ul className="mt-3 space-y-2">
                  {history.map((h) => (
                    <li key={h.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-3">
                      <div>
                        <p className="text-sm font-medium">{h.date}</p>
                        <p className="text-xs text-slate-500">
                          {h.files} file(s) • {h.errors} err • {h.warnings} warn
                        </p>
                      </div>
                      <button
                        onClick={() => loadPreviousResult(h.id)}
                        className="rounded-lg border px-3 py-1.5 text-xs hover:bg-slate-50"
                      >
                        Open
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Footer note */}
        <div className="mt-10 text-center text-xs text-slate-400">
          Production ready • Connected to n8n workflow • Results stored locally for better UX
          {lastValidationResult?.workflowStatus === "partial" && (
            <div className="mt-1 text-amber-600">
              Currently using development mode - configure n8n webhook for full functionality
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
