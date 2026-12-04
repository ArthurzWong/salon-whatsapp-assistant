import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import { DateTime } from 'luxon'
import { auditLog, auditHandover } from '../../src/jobs/audit'

// Mock filesystem operations for testing
vi.mock('fs', () => ({
  default: {
    existsSync: vi.fn(),
    mkdirSync: vi.fn(),
    readFileSync: vi.fn(),
    writeFileSync: vi.fn(),
    existsSyncSync: vi.fn()
  }
}))

describe('Audit Log', () => {
  const mockDataDir = '/Users/arthurwong/salon-whatsapp-assistant/data'
  const mockAuditDir = '/Users/arthurwong/salon-whatsapp-assistant/data/audit'

  beforeEach(() => {
    vi.clearAllMocks()
    
    // Reset environment
    delete process.env.DATA_DIR
    delete process.env.AUDIT_DIR
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  describe('auditLog', () => {
    it('behaviour: logs handover event', () => {
      const now = DateTime.fromISO('2024-01-15T10:30:00+08:00', { zone: 'Asia/Kuala_Lumpur' })
      vi.spyOn(DateTime, 'now').mockReturnValue(now)

      const entry = {
        channel: 'whatsapp',
        phone: '+60123456789',
        message: 'I want to book an appointment',
        reply: 'Sure, I can help with that.',
        toolsCalled: ['find_free_slots', 'create_booking']
      }

      auditLog(entry)

      // Check file was created
      expect(fs.writeFileSync).toHaveBeenCalled()
      
      // Check the file path uses today's date
      const dateStr = now.toFormat('yyyy-LL-dd')
      const expectedPath = path.join(mockAuditDir, `${dateStr}.json`)
      
      // Get the content that was written
      const writeCall = vi.mocked(fs.writeFileSync).mock.calls[0]
      const writtenContent = writeCall?.[1] as string
      const parsed = JSON.parse(writtenContent)
      
      expect(parsed).toHaveLength(1)
      expect(parsed[0]).toMatchObject({
        timestamp: expect.stringMatching(/^2024-01-15T10:30:00/),
        channel: 'whatsapp',
        phone: '+60123456789',
        message: 'I want to book an appointment',
        reply: 'Sure, I can help with that.',
        toolsCalled: ['find_free_slots', 'create_booking']
      })
    })

    it('behaviour: logs web channel interaction', () => {
      const now = DateTime.fromISO('2024-01-15T10:30:00+08:00', { zone: 'Asia/Kuala_Lumpur' })
      vi.spyOn(DateTime, 'now').mockReturnValue(now)

      const entry = {
        channel: 'web',
        phone: '+60123456789',
        message: 'Do you offer facials?',
        reply: 'Yes, we do offer facial treatments.',
        toolsCalled: ['list_services']
      }

      auditLog(entry)

      // Check the content that was written
      const writeCall = vi.mocked(fs.writeFileSync).mock.calls[0]
      const writtenContent = writeCall?.[1] as string
      const parsed = JSON.parse(writtenContent)
      
      expect(parsed[0]).toMatchObject({
        timestamp: expect.stringMatching(/^2024-01-15T10:30:00/),
        channel: 'web',
        message: 'Do you offer facials?',
        reply: 'Yes, we do offer facial treatments.',
        toolsCalled: ['list_services']
      })
    })

    it('behaviour: handles missing optional fields', () => {
      const now = DateTime.fromISO('2024-01-15T10:30:00+08:00', { zone: 'Asia/Kuala_Lumpur' })
      vi.spyOn(DateTime, 'now').mockReturnValue(now)

      const entry = {
        channel: 'whatsapp',
        phone: '+60123456789',
        message: 'Hello'
        // No reply, no toolsCalled
      }

      auditLog(entry)

      // Check the content that was written
      const writeCall = vi.mocked(fs.writeFileSync).mock.calls[0]
      const writtenContent = writeCall?.[1] as string
      const parsed = JSON.parse(writtenContent)
      
      expect(parsed[0]).toMatchObject({
        timestamp: expect.stringMatching(/^2024-01-15T10:30:00/),
        channel: 'whatsapp',
        message: 'Hello'
        // reply and toolsCalled are not present in JSON (undefined is stripped)
      })
    })

    it('behaviour: appends to existing log file', () => {
      const now = DateTime.fromISO('2024-01-15T10:30:00+08:00', { zone: 'Asia/Kuala_Lumpur' })
      vi.spyOn(DateTime, 'now').mockReturnValue(now)

      // Mock that file exists and has content
      vi.mocked(fs.existsSync).mockReturnValue(true)
      vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify([{
        timestamp: '2024-01-15T09:00:00+08:00',
        channel: 'whatsapp',
        phone: '+60123456788',
        message: 'First message'
      }]))

      const entry = {
        channel: 'whatsapp',
        phone: '+60123456789',
        message: 'Second message'
      }

      auditLog(entry)

      // Check the content that was written
      const writeCall = vi.mocked(fs.writeFileSync).mock.calls[0]
      const writtenContent = writeCall?.[1] as string
      const parsed = JSON.parse(writtenContent)
      
      expect(parsed).toHaveLength(2)
      expect(parsed[0]).toMatchObject({
        timestamp: expect.stringMatching(/^2024-01-15T09:00:00/),
        message: 'First message'
      })
      expect(parsed[1]).toMatchObject({
        timestamp: expect.stringMatching(/^2024-01-15T10:30:00/),
        message: 'Second message'
      })
    })

    it('behaviour: creates new log file when file does not exist', () => {
      const now = DateTime.fromISO('2024-01-15T10:30:00+08:00', { zone: 'Asia/Kuala_Lumpur' })
      vi.spyOn(DateTime, 'now').mockReturnValue(now)

      // Mock that file does not exist
      vi.mocked(fs.existsSync).mockReturnValue(false)

      const entry = {
        channel: 'whatsapp',
        phone: '+60123456789',
        message: 'New message'
      }

      auditLog(entry)

      // Check file was created
      expect(fs.writeFileSync).toHaveBeenCalled()
    })
  })

  describe('auditHandover', () => {
    it('behaviour: logs handover event with all details', () => {
      const now = DateTime.fromISO('2024-01-15T10:30:00+08:00', { zone: 'Asia/Kuala_Lumpur' })
      vi.spyOn(DateTime, 'now').mockReturnValue(now)

      auditHandover({
        phone: '+60123456789',
        reason: 'Customer asked for human assistance',
        salonContact: '+603-1234 5678'
      })

      // Check the content that was written
      const writeCall = vi.mocked(fs.writeFileSync).mock.calls[0]
      const writtenContent = writeCall?.[1] as string
      const parsed = JSON.parse(writtenContent)
      
      expect(parsed[0]).toMatchObject({
        channel: 'whatsapp',
        phone: '+60123456789',
        message: 'Handover requested',
        handover: {
          reason: 'Customer asked for human assistance',
          salonContact: '+603-1234 5678'
        }
      })
    })
    
    it('behaviour: logs handover event with unknown phone when phone is not provided', () => {
      const now = DateTime.fromISO('2024-01-15T10:30:00+08:00', { zone: 'Asia/Kuala_Lumpur' })
      vi.spyOn(DateTime, 'now').mockReturnValue(now)

      auditHandover({
        phone: 'unknown',
        reason: 'Assistant failed to handle request',
        salonContact: '+603-1234 5678'
      })

      // Check the content that was written
      const writeCall = vi.mocked(fs.writeFileSync).mock.calls[0]
      const writtenContent = writeCall?.[1] as string
      const parsed = JSON.parse(writtenContent)
      
      expect(parsed[0]).toMatchObject({
        channel: 'whatsapp',
        phone: 'unknown',
        message: 'Handover requested',
        handover: {
          reason: 'Assistant failed to handle request',
          salonContact: '+603-1234 5678'
        }
      })
    })
  })
})

describe('Audit Logging with Booking Operations', () => {
  const mockDataDir = '/Users/arthurwong/salon-whatsapp-assistant/data'
  const mockAuditDir = '/Users/arthurwong/salon-whatsapp-assistant/data/audit'

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  it('behaviour: logs booking creation with timestamp and phone', () => {
    const now = DateTime.fromISO('2024-01-15T10:30:00+08:00', { zone: 'Asia/Kuala_Lumpur' })
    vi.spyOn(DateTime, 'now').mockReturnValue(now)

    // Mock that file does not exist
    vi.mocked(fs.existsSync).mockReturnValue(false)

    const entry = {
      channel: 'whatsapp',
      phone: '+60123456789',
      message: 'Booking created: Haircut - John Doe',
      toolsCalled: ['create_booking']
    }

    auditLog(entry)

    // Check the content that was written
    const writeCall = vi.mocked(fs.writeFileSync).mock.calls[0]
    const writtenContent = writeCall?.[1] as string
    const parsed = JSON.parse(writtenContent)
    
    expect(parsed[0]).toMatchObject({
      timestamp: expect.stringMatching(/^2024-01-15T10:30:00/),
      channel: 'whatsapp',
      phone: '+60123456789',
      message: 'Booking created: Haircut - John Doe',
      toolsCalled: ['create_booking']
    })
  })

  it('behaviour: logs booking cancellation with timestamp and phone', () => {
    const now = DateTime.fromISO('2024-01-15T10:30:00+08:00', { zone: 'Asia/Kuala_Lumpur' })
    vi.spyOn(DateTime, 'now').mockReturnValue(now)

    // Mock that file does not exist
    vi.mocked(fs.existsSync).mockReturnValue(false)

    const entry = {
      channel: 'whatsapp',
      phone: '+60123456789',
      message: 'Booking cancelled: eventId evt123',
      toolsCalled: ['cancel_booking']
    }

    auditLog(entry)

    // Check the content that was written
    const writeCall = vi.mocked(fs.writeFileSync).mock.calls[0]
    const writtenContent = writeCall?.[1] as string
    const parsed = JSON.parse(writtenContent)
    
    expect(parsed[0]).toMatchObject({
      timestamp: expect.stringMatching(/^2024-01-15T10:30:00/),
      channel: 'whatsapp',
      phone: '+60123456789',
      message: 'Booking cancelled: eventId evt123',
      toolsCalled: ['cancel_booking']
    })
  })
})
