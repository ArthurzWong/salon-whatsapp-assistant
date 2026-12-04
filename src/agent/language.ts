/**
 * Language detection for customer messages
 * Supports English, Bahasa Malaysia, and Manglish
 */

export type DetectedLanguage = 'en' | 'bm' | 'manglish'

// Bahasa Malaysia keywords
const BM_KEYWORDS = [
  'ada', 'apa', 'bagaimana', 'berapa', 'boleh', 'dengan', 'ini', 'itu', 'kepada', 'kos', 'mana', 'minta', 'nak', 'saya', 'tidak', 'untuk', 'berapa harga', 'harga', 'buka', 'tutup', 'jam', 'tempat', 'alamat', 'hari', 'ini', 'esok', 'lusa', 'depan', 'malam', 'pagi', 'petang', 'malam', 'sore', 'dini hari', 'midnight', 'tengah hari', 'tengah malam', 'pagi', 'siang', 'malam', 'hari', 'minggu', 'bulan', 'tahun', 'seminggu', 'sebulan', 'setahun', 'dulu', 'lama', 'masa', 'waktu', 'tarikh'
]

// Manglish keywords (Malay-English mix)
const MANGGLISH_KEYWORDS = [
  'got', 'goof', 'can', 'cannot', 'can lah', 'can not', 'ish', 'very', 'shajah', 'dodol', 'paiseh', 'sian', 'biawak', 'kacau', 'geram', 'jalan', 'makan', 'minum', 'tido', 'tido dah', 'tido dah lah', 'sibuk', 'bos', 'kawan', 'sayang', 'cinta', 'sayang sangat', 'cinta sangat', 'sayang sekali', 'cinta sekali', 'okeh', 'oks'
]

/**
 * Detect the language of a customer message
 * Returns: 'en' (English), 'bm' (Bahasa Malaysia), or 'manglish' (Malaysian English)
 */
export function getLanguage(text: string): DetectedLanguage {
  const lower = text.toLowerCase()

  // Count keyword matches
  let bmCount = 0
  let manglishCount = 0

  // Check for Bahasa Malaysia keywords
  for (const keyword of BM_KEYWORDS) {
    if (lower.includes(keyword)) {
      bmCount++
    }
  }

  // Check for Manglish keywords
  for (const keyword of MANGGLISH_KEYWORDS) {
    if (lower.includes(keyword)) {
      manglishCount++
    }
  }

  // Decision logic
  if (bmCount > 0 && manglishCount > 0) {
    // Mix of BM and Manglish - classify as Manglish
    return 'manglish'
  }

  if (bmCount > 0) {
    // Mostly Bahasa Malaysia
    return 'bm'
  }

  if (manglishCount > 0) {
    // Has Manglish keywords
    return 'manglish'
  }

  // Default to English
  return 'en'
}

/**
 * Check if text contains Bahasa Malaysia keywords
 */
export function hasBahasaMalaysia(text: string): boolean {
  const lower = text.toLowerCase()
  return BM_KEYWORDS.some(keyword => lower.includes(keyword))
}

/**
 * Check if text contains Manglish keywords
 */
export function hasManglish(text: string): boolean {
  const lower = text.toLowerCase()
  return MANGGLISH_KEYWORDS.some(keyword => lower.includes(keyword))
}

/**
 * Get language name for display
 */
export function getLanguageName(lang: DetectedLanguage): string {
  switch (lang) {
    case 'en':
      return 'English'
    case 'bm':
      return 'Bahasa Malaysia'
    case 'manglish':
      return 'Manglish'
    default:
      return 'Unknown'
  }
}
