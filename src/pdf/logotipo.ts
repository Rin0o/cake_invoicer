/**
 * Logótipo do negócio no PDF. Na base guarda-se a imagem inteira, já reduzida, como data URI
 * (`definicoes.logotipo`; vazio = sem logótipo). Assim vai no backup e não depende da galeria.
 * Módulo puro; a escolha da imagem está em `src/ui/escolherLogotipo.ts`.
 */

/** Lado maior da imagem guardada, em píxeis: chega para o tamanho impresso sem pesar no backup. */
export const LADO_MAX_LOGOTIPO = 600;

export type FormatoLogotipo = 'png' | 'jpeg';

/**
 * Formato em que se guarda a imagem escolhida. Só as fotografias (JPEG, HEIC) ficam em JPEG; o
 * resto fica em PNG, porque pode ter fundo transparente, que em JPEG ficava preto.
 */
export function formatoLogotipo(mimeType: string | null | undefined): FormatoLogotipo {
  return /^image\/(jpe?g|hei[cf])$/i.test(mimeType ?? '') ? 'jpeg' : 'png';
}

export function dataUriLogotipo(formato: FormatoLogotipo, base64: string): string {
  return `data:image/${formato};base64,${base64}`;
}

/**
 * O valor guardado pode vir de um ficheiro de backup: só é usado no HTML do PDF se for mesmo uma
 * imagem embutida, sem nada que saia do atributo `src`.
 */
export function logotipoValido(valor: string): boolean {
  return /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(valor);
}
