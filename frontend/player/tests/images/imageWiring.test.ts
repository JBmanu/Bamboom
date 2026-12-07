import { describe, expect, it } from 'vitest'
import hero from '../../resource/image/layout/bamboo/bamboo-explosion-1.png?as=picture'

// Guards the wiring: without imagePipeline() in vite.config.ts this import is no Picture.
describe('player image pipeline', () => {
    it('turns a source image into AVIF and WebP sources', () => {
        expect(Object.keys(hero.sources)).toEqual(['avif', 'webp'])
        expect(hero.sources.avif).toMatch(/\d+w/)
        expect(hero.img.w).toBeGreaterThan(0)
        expect(hero.img.h).toBeGreaterThan(0)
    })
})
