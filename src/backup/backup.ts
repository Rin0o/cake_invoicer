/**
 * Backup e restauro de toda a base em JSON.
 *
 * - Exportar: grava um ficheiro e abre a folha de partilha (Drive, WhatsApp, email,
 *   Transferências…), para o backup ficar fora do telemóvel ou pelo menos fora da app.
 * - Automático: antes de cada migração grava uma cópia na pasta da app (protege
 *   contra falhas de migração, não contra desinstalar a app).
 * - Importar: substitui todos os dados pelos do ficheiro.
 */
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { SQLiteDatabase } from 'expo-sqlite';

import { numerarPorAno, ultimosPorAno, type NumeroOrcamento } from '@/domain/numero';
import { textos } from '@/i18n';
import { COR_PDF_POR_OMISSAO } from '@/pdf/cores';

/**
 * Identifica o formato do ficheiro de backup, não o nome da app (que agora é CakeForCash).
 * Não mudar: os backups já exportados deixariam de ser aceites no restauro.
 */
const APP_ID = 'orcamentos-bolos';
const MAX_BACKUPS_AUTOMATICOS = 10;

/** Tabelas e colunas incluídas no backup, pela ordem de inserção (respeita as chaves estrangeiras). */
export const TABELAS: Record<string, string[]> = {
  definicoes: [
    'id', 'valor_hora_cent', 'custo_indireto_pct', 'margem_pct', 'moeda', 'nome_negocio', 'pdf_cor',
    'contacto_telefone', 'contacto_email', 'contacto_instagram', 'contacto_facebook', 'contacto_tiktok',
    'contacto_site', 'idioma', 'logotipo', 'pdf_mostrar_nome',
  ],
  items: ['id', 'tipo', 'nome', 'unidade', 'preco_unidade_cent', 'ativo', 'atualizado_em'],
  receitas: ['id', 'nome', 'notas', 'atualizado_em'],
  receita_linhas: [
    'id', 'receita_id', 'item_id', 'livre', 'descricao', 'unidade_entrada', 'quantidade', 'valor_cent', 'ordem',
  ],
  orcamentos: [
    'id', 'numero_ano', 'numero_seq', 'cliente', 'titulo', 'contacto', 'data_entrega', 'estado', 'notas',
    'valor_hora_cent', 'indireto_pct', 'margem_pct', 'total_calc_cent', 'total_cent', 'criado_em',
    'atualizado_em', 'estado_em',
  ],
  numeracao: ['ano', 'ultimo'],
  orcamento_bolos: ['id', 'orcamento_id', 'nome', 'ordem', 'tempo_min', 'preco_final_cent', 'preco_calc_no_ajuste_cent'],
  orcamento_linhas: [
    'id', 'bolo_id', 'item_id', 'livre', 'descricao', 'unidade', 'unidade_entrada', 'quantidade',
    'preco_unit_cent', 'ordem',
  ],
};

export interface Backup {
  app: typeof APP_ID;
  versao_schema: number;
  exportado_em: string;
  tabelas: Record<string, Record<string, unknown>[]>;
}

async function versaoSchema(db: SQLiteDatabase) {
  const r = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  return r?.user_version ?? 0;
}

/**
 * Exporta todas as tabelas que existem na base, com todas as colunas, tal como estão.
 * Não usa `TABELAS` de propósito: o backup automático antes de uma migração corre sobre o
 * schema antigo, onde as tabelas novas ainda não existem. A versão gravada é a da base,
 * e `validarBackup` converte-o ao importar.
 */
export async function gerarBackup(db: SQLiteDatabase): Promise<Backup> {
  const existentes = await db.getAllAsync<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`,
  );
  const tabelas: Backup['tabelas'] = {};
  for (const { name } of existentes) {
    tabelas[name] = await db.getAllAsync(`SELECT * FROM "${name}"`);
  }
  return {
    app: APP_ID,
    versao_schema: await versaoSchema(db),
    exportado_em: new Date().toISOString(),
    tabelas,
  };
}

function carimbo() {
  return new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
}

async function gravar(dir: Directory, nome: string, conteudo: string) {
  if (!dir.exists) dir.create({ intermediates: true });
  const f = new File(dir, nome);
  f.create({ overwrite: true });
  await f.write(conteudo);
  return f;
}

/** Grava o backup num ficheiro e abre a folha de partilha. */
export async function exportarBackup(db: SQLiteDatabase) {
  const backup = await gerarBackup(db);
  const f = await gravar(new Directory(Paths.cache, 'export'), `cakeforcash-${carimbo()}.json`, JSON.stringify(backup));
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error(textos().comum.partilhaIndisponivel);
  }
  await Sharing.shareAsync(f.uri, { mimeType: 'application/json', dialogTitle: textos().backup.guardar });
}

/** Backup automático na pasta da app; mantém só os mais recentes. */
export async function guardarBackupAutomatico(db: SQLiteDatabase, motivo: string) {
  const dir = new Directory(Paths.document, 'backups');
  const backup = await gerarBackup(db);
  await gravar(dir, `${carimbo()}-${motivo}.json`, JSON.stringify(backup));

  const ficheiros = dir
    .list()
    .filter((e): e is File => e instanceof File && e.name.endsWith('.json'))
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const antigo of ficheiros.slice(0, Math.max(0, ficheiros.length - MAX_BACKUPS_AUTOMATICOS))) {
    antigo.delete();
  }
}

/**
 * Passos para trazer um backup de uma versão antiga do schema para a seguinte.
 * `ATUALIZAR_BACKUP[v]` converte um backup da versão v + 1 para a v + 2 (o índice 0 converte
 * v1 → v2). Colunas que deixaram de existir são ignoradas ao restaurar; só é preciso
 * acrescentar tabelas novas e preencher colunas novas obrigatórias.
 * Ao acrescentar uma migration, acrescentar aqui o passo correspondente.
 */
const ATUALIZAR_BACKUP: ((t: Backup['tabelas']) => void)[] = [
  // v1 → v2: receitas
  (t) => {
    t.receitas = [];
    t.receita_linhas = [];
  },
  // v2 → v3: número do orçamento (mesma regra da migração) e título
  (t) => {
    const orcamentos = (t.orcamentos ?? []) as { id: number; criado_em: string }[];
    t.orcamentos = numerarPorAno(orcamentos).map((o) => ({ titulo: '', ...o }));
    t.numeracao = ultimosPorAno(t.orcamentos as unknown as NumeroOrcamento[]);
  },
  // v3 → v4: cor e contactos do PDF (mesma regra da migração)
  (t) => {
    const pdf_cor = corInicialPdf((t.orcamentos ?? []).length > 0);
    t.definicoes = (t.definicoes ?? []).map((d) => ({
      contacto_telefone: '', contacto_email: '', contacto_instagram: '', contacto_facebook: '',
      contacto_tiktok: '', contacto_site: '', pdf_cor, ...d,
    }));
  },
  // v4 → v5: data do estado = última alteração (mesma regra da migração)
  (t) => {
    t.orcamentos = (t.orcamentos ?? []).map((o) => ({ estado_em: o.atualizado_em, ...o }));
  },
  // v5 → v6: idioma. Até aqui a app só existia em português (mesma regra da migração).
  (t) => {
    t.definicoes = (t.definicoes ?? []).map((d) => ({ idioma: 'pt', ...d }));
  },
  // v6 → v7: unidade 'm' nos itens. Os dados antigos continuam válidos.
  () => {},
  // v7 → v8: logótipo. Um backup v1 pode trazer uma coluna antiga com o mesmo nome (a null):
  // por isso substitui-se, em vez de só preencher.
  (t) => {
    t.definicoes = (t.definicoes ?? []).map((d) => ({ ...d, logotipo: '' }));
  },
  // v8 → v9: mostrar o nome no PDF (mesma regra da migração)
  (t) => {
    t.definicoes = (t.definicoes ?? []).map((d) => ({ pdf_mostrar_nome: 1, ...d }));
  },
];

/**
 * Cor do PDF ao chegar à v4: quem já tinha orçamentos mantém a framboesa (a cor do PDF até
 * à versão 0.2); uma base sem orçamentos fica com a cor por omissão. Igual à migração v4.
 */
export function corInicialPdf(temOrcamentos: boolean): string {
  return temOrcamentos ? 'framboesa' : COR_PDF_POR_OMISSAO;
}

/** Valida a estrutura de um backup. Lança erro com mensagem legível se não for válido. */
export function validarBackup(dados: unknown, versaoAtual: number): Backup {
  const t = textos().backup;
  const b = dados as Partial<Backup> | null;
  if (!b || typeof b !== 'object' || b.app !== APP_ID || typeof b.tabelas !== 'object' || !b.tabelas) {
    throw new Error(t.naoEBackup);
  }
  const versao = b.versao_schema;
  if (typeof versao !== 'number' || !Number.isInteger(versao) || versao < 1) {
    throw new Error(t.versaoInvalida);
  }
  if (versao > versaoAtual) {
    throw new Error(t.versaoMaisRecente(versao, versaoAtual));
  }
  let tabelas = b.tabelas;
  if (versao < versaoAtual) {
    tabelas = JSON.parse(JSON.stringify(tabelas)) as Backup['tabelas'];
    for (let v = versao; v < versaoAtual; v++) ATUALIZAR_BACKUP[v - 1](tabelas);
  }
  for (const nome of Object.keys(TABELAS)) {
    if (!Array.isArray(tabelas[nome])) throw new Error(t.semTabela(nome));
  }
  if (tabelas.definicoes.length !== 1) throw new Error(t.definicoesInvalidas);
  return { app: APP_ID, versao_schema: versaoAtual, exportado_em: String(b.exportado_em ?? ''), tabelas };
}

/** Substitui todos os dados pelos do backup, numa só transação. */
export async function restaurarBackup(db: SQLiteDatabase, backup: Backup) {
  await db.withTransactionAsync(async () => {
    const nomes = Object.keys(TABELAS);
    for (const nome of [...nomes].reverse()) {
      await db.runAsync(`DELETE FROM ${nome}`);
    }
    for (const nome of nomes) {
      const colunas = TABELAS[nome];
      const sql = `INSERT INTO ${nome} (${colunas.join(', ')}) VALUES (${colunas.map(() => '?').join(', ')})`;
      for (const linha of backup.tabelas[nome]) {
        await db.runAsync(sql, colunas.map((c) => (linha[c] ?? null) as string | number | null));
      }
    }
  });
}

/**
 * Pede um ficheiro ao utilizador e devolve o backup validado, ou `null` se cancelar.
 * Não altera dados: quem chama confirma e depois chama `restaurarBackup`.
 */
export async function escolherBackup(db: SQLiteDatabase): Promise<Backup | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (r.canceled) return null;
  let dados: unknown;
  try {
    dados = JSON.parse(await new File(r.assets[0].uri).text());
  } catch {
    throw new Error(textos().backup.naoFoiPossivelLer);
  }
  return validarBackup(dados, await versaoSchema(db));
}
