import fs from 'fs'
import path from 'path'
import { DateTime } from 'luxon'

/**
 * Audit log entry format
 */
export type AuditEntry = {
  timestamp?: string
  channel: string
  phone: string
  message: string
  reply?: string
  toolsCalled?: string[]
  handover?: {
    reason: string
    salonContact: string
  }
}

// Directory paths
const DATA_DIR = path.join(process.cwd(), 'data')
const AUDIT_DIR = path.join(DATA_DIR, 'audit')

// Ensure data directories exist
function ensureDirectories(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true })
  }
  if (!fs.existsSync(AUDIT_DIR)) {
    fs.mkdirSync(AUDIT_DIR, { recursive: true })
  }
}

/**
 * Log an interaction to the audit log
 */
export function auditLog(entry: AuditEntry): void {
  ensureDirectories()

  // Use Malaysia timezone for timestamp
  const timestamp = DateTime.now().setZone('Asia/Kuala_Lumpur').toISO()
  
  if (!timestamp) {
    throw new Error('Failed to generate timestamp')
  }

  // Format entry with current timestamp
  const formattedEntry: AuditEntry = {
    channel: entry.channel,
    phone: entry.phone,
    message: entry.message,
    reply: entry.reply,
    toolsCalled: entry.toolsCalled,
    handover: entry.handover,
    timestamp
  }

  // Get current date for file naming
  const dateStr = DateTime.now().setZone('Asia/Kuala_Lumpur').toFormat('yyyy-LL-dd')
  const filePath = path.join(AUDIT_DIR, `${dateStr}.json`)

  // Read existing entries or create new array
  let entries: AuditEntry[] = []
  if (fs.existsSync(filePath)) {
    const content = fs.readFileSync(filePath, 'utf-8')
    try {
      entries = JSON.parse(content)
    } catch {
      entries = []
    }
  }

  // Add new entry
  entries.push(formattedEntry)

  // Write back to file
  fs.writeFileSync(filePath, JSON.stringify(entries, null, 2))
}

/**
 * Log a handover event
 */
export function auditHandover({
  phone,
  reason,
  salonContact
}: {
  phone: string
  reason: string
  salonContact: string
}): void {
  auditLog({
    channel: 'whatsapp',
    phone,
    message: 'Handover requested',
    handover: {
      reason,
      salonContact
    }
  })
}
