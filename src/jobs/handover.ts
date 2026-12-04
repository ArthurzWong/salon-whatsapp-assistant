import fs from 'fs'
import path from 'path'
import { DateTime } from 'luxon'

/**
 * Handover note format
 */
export type HandoverNote = {
  id: string
  timestamp: string
  customer: {
    phone: string
    name?: string
  }
  conversationSummary: string
  reason: string
  salonContact: string
}

// Directory paths
const DATA_DIR = path.join(process.cwd(), 'data')
const HANDOVERS_DIR = path.join(DATA_DIR, 'handovers')

// Ensure data directories exist
function ensureDirectories(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true })
  }
  if (!fs.existsSync(HANDOVERS_DIR)) {
    fs.mkdirSync(HANDOVERS_DIR, { recursive: true })
  }
}

/**
 * Create a handover note file for the owner
 */
export function createHandoverNote(note: HandoverNote): string {
  ensureDirectories()

  // Use Malaysia timezone for timestamp
  const timestamp = DateTime.now().setZone('Asia/Kuala_Lumpur').toISO()
  
  if (!timestamp) {
    throw new Error('Failed to generate timestamp')
  }
  
  // Generate unique ID
  const id = DateTime.now().setZone('Asia/Kuala_Lumpur').toFormat('yyyyLLdd-HHmmss-SSS')
  
  // Format note with current timestamp
  const formattedNote: HandoverNote = {
    id,
    timestamp,
    customer: {
      phone: note.customer.phone,
      name: note.customer.name
    },
    conversationSummary: note.conversationSummary,
    reason: note.reason,
    salonContact: note.salonContact
  }

  // Write note to file
  const filePath = path.join(HANDOVERS_DIR, `${id}.json`)
  fs.writeFileSync(filePath, JSON.stringify(formattedNote, null, 2))

  return filePath
}
