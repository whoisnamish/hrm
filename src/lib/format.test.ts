import { expect, it } from 'vitest'
import { inWords } from './format'
import { width, wrap } from './pdf'

it('writes rupees in words the Indian way', () => {
  expect(inWords(41281)).toBe('Rupees forty-one thousand two hundred eighty-one only')
  expect(inWords(12500000)).toBe('Rupees one crore twenty-five lakh only')
  expect(inWords(0)).toBe('Rupees zero only')
  expect(inWords(100019)).toBe('Rupees one lakh nineteen only')
})
it('measures text as the PDF draws it', () => {
  expect(width('Rs 27,090', 1000)).toBe(722 + 500 + 278 + 5 * 556 + 278)
  expect(wrap('4 Sample Street, Pune 411001', 90, 10)).toEqual(['4 Sample Street,', 'Pune 411001'])
})
