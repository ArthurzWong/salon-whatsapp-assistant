import { describe, it, expect } from 'vitest'
import { Request, Response } from 'express'
import { healthCheck } from '../src/channels/web'

describe('healthCheck', () => {
  it('returns status ok with service info', () => {
    const req = {} as Request
    let sentJson: unknown = null

    const res = {
      json: (data: unknown) => { sentJson = data }
    } as unknown as Response

    healthCheck(req, res)

    expect(sentJson).toMatchObject({
      status: 'ok',
      service: 'salon-whatsapp-assistant'
    })
    expect((sentJson as Record<string, unknown>).timestamp).toBeDefined()
  })
})
