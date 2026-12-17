import { textos } from '@/i18n';

/** Unidade em que o preço de um item é definido (€/kg, €/l, €/m, €/un). */
export type UnidadeItem = 'kg' | 'l' | 'm' | 'un';

/** Unidade em que a quantidade usada pode ser introduzida no orçamento. */
export type UnidadeEntrada = 'kg' | 'g' | 'l' | 'ml' | 'm' | 'cm' | 'un';

export const UNIDADES_ITEM: UnidadeItem[] = ['kg', 'l', 'm', 'un'];

/** Unidades de entrada aceites para cada unidade de item, pela ordem em que são mostradas. */
export const UNIDADES_ENTRADA: Record<UnidadeItem, UnidadeEntrada[]> = {
  kg: ['g', 'kg'],
  l: ['ml', 'l'],
  m: ['cm', 'm'],
  un: ['un'],
};

/** Unidade de entrada sugerida por omissão (normalmente mede-se em g, ml e cm). */
export function unidadeEntradaPorOmissao(unidade: UnidadeItem): UnidadeEntrada {
  return UNIDADES_ENTRADA[unidade][0];
}

const FATOR: Record<UnidadeEntrada, number> = {
  kg: 1,
  g: 1 / 1000,
  l: 1,
  ml: 1 / 1000,
  m: 1,
  cm: 1 / 100,
  un: 1,
};

/**
 * Símbolo a mostrar para uma unidade guardada. Na base fica sempre o código ("un"); só o que se
 * mostra muda com o idioma ("un", "pc", "ud", "pce").
 */
export function simboloUnidade(unidade: UnidadeEntrada): string {
  return textos().unidades.simbolo[unidade];
}

function verificarCompatibilidade(unidadeItem: UnidadeItem, entrada: UnidadeEntrada) {
  if (!UNIDADES_ENTRADA[unidadeItem].includes(entrada)) {
    throw new Error(textos().unidades.incompativel(entrada, unidadeItem));
  }
}

/** Converte uma quantidade introduzida (ex.: 250 g) para a unidade do item (0,25 kg). */
export function paraUnidadeItem(
  quantidade: number,
  entrada: UnidadeEntrada,
  unidadeItem: UnidadeItem,
): number {
  verificarCompatibilidade(unidadeItem, entrada);
  return quantidade * FATOR[entrada];
}

/** Converte uma quantidade na unidade do item para a unidade de entrada (0,25 kg → 250 g). */
export function deUnidadeItem(
  quantidade: number,
  entrada: UnidadeEntrada,
  unidadeItem: UnidadeItem,
): number {
  verificarCompatibilidade(unidadeItem, entrada);
  return quantidade / FATOR[entrada];
}
