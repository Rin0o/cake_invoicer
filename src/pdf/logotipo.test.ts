import { dataUriLogotipo, formatoLogotipo, logotipoValido } from '@/pdf/logotipo';

describe('logótipo do PDF', () => {
  it('fotografias ficam em JPEG; o resto em PNG, para manter a transparência', () => {
    for (const m of ['image/jpeg', 'image/jpg', 'IMAGE/HEIC', 'image/heif']) expect(formatoLogotipo(m)).toBe('jpeg');
    for (const m of ['image/png', 'image/webp', 'image/gif', undefined, null]) expect(formatoLogotipo(m)).toBe('png');
  });

  it('só aceita imagens embutidas em PNG ou JPEG', () => {
    expect(logotipoValido(dataUriLogotipo('png', 'iVBORw0KGgo='))).toBe(true);
    expect(logotipoValido(dataUriLogotipo('jpeg', '/9j/4AAQ'))).toBe(true);
    expect(logotipoValido('')).toBe(false);
    expect(logotipoValido('file:///data/logo.png')).toBe(false);
    expect(logotipoValido('data:image/svg+xml;base64,AAAA')).toBe(false);
    expect(logotipoValido('data:image/png;base64,AA" onerror="x')).toBe(false);
  });

  it('aceita uma imagem grande', () => {
    expect(logotipoValido(dataUriLogotipo('png', 'A'.repeat(2_000_000)))).toBe(true);
  });
});
