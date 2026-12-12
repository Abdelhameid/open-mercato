import { buildExtractionModelMessages } from '../extraction/messages'

describe('freight extraction model messages', () => {
  it('converts UI file parts into ModelMessage file parts', async () => {
    const messages = await buildExtractionModelMessages({
      prompt: 'Extract the invoice facts.',
      attachmentId: 'attachment-1',
      fileParts: [{
        type: 'file',
        mediaType: 'application/pdf',
        filename: 'invoice.pdf',
        url: 'data:application/pdf;base64,JVBERi0xLjQK',
      }],
    })

    expect(messages).toHaveLength(1)
    const [message] = messages
    expect(message.role).toBe('user')

    const content = message.content as Array<Record<string, unknown>>
    expect(content[0]).toEqual({ type: 'text', text: 'Extract the invoice facts.' })
    expect(content[1]).toMatchObject({
      type: 'file',
      mediaType: 'application/pdf',
      filename: 'invoice.pdf',
      data: { type: 'url' },
    })
    const fileData = content[1]?.data as { url?: unknown } | undefined
    expect(fileData?.url).toBeInstanceOf(URL)
    expect(String(fileData?.url)).toBe('data:application/pdf;base64,JVBERi0xLjQK')
    expect(content[1]).not.toHaveProperty('url')
  })
})
