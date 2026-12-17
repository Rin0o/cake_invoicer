/**
 * Formulários de linhas, partilhados pelos bolos do orçamento e pelas receitas:
 * escolher um item do catálogo, indicar a quantidade, e linha livre (descrição + valor).
 * Depois de guardar ou remover, voltam ao ecrã anterior.
 */
import { router, Stack } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Divider, HelperText, List, Searchbar, SegmentedButtons, Text, TextInput } from 'react-native-paper';

import { listarItens, type Item, type TipoItem } from '@/db/repo';
import {
  centParaTexto,
  formatarDecimal,
  formatarEuro,
  formatarPrecoUnidade,
  lerDecimal,
  lerEurosParaCent,
} from '@/domain/format';
import { valorLinha } from '@/domain/pricing';
import {
  deUnidadeItem,
  paraUnidadeItem,
  simboloUnidade,
  UNIDADES_ENTRADA,
  unidadeEntradaPorOmissao,
  type UnidadeEntrada,
  type UnidadeItem,
} from '@/domain/units';
import { textos } from '@/i18n';
import { confirmar, mostrarErro } from '@/ui/confirmar';
import { avisar } from '@/ui/Guardar';
import { espaco, tema } from '@/ui/theme';

async function executarEVoltar(fn: () => Promise<void>, mensagem: string) {
  try {
    await fn();
    avisar(mensagem);
    router.back();
  } catch (e) {
    mostrarErro(e);
  }
}

function BotaoRemover({ nome, aoRemover }: { nome: string; aoRemover: () => Promise<void> }) {
  const t = textos();
  async function remover() {
    if (!(await confirmar(t.linhas.removerTitulo(nome), t.linhas.removerMensagem, t.comum.remover))) return;
    await executarEVoltar(aoRemover, t.linhas.removida);
  }
  return (
    <Button mode="text" textColor={tema.colors.error} onPress={remover}>
      {t.linhas.removerLinha}
    </Button>
  );
}

// ---------- Escolher item do catálogo ----------

/**
 * Último separador usado, para adicionar vários itens seguidos da mesma categoria. Só em memória:
 * ao abrir a app começa nos ingredientes.
 */
let ultimoTipo: TipoItem = 'ingrediente';

/** Ingredientes e materiais em separadores; a pesquisa procura no separador aberto. */
export function EscolherItem({ aoEscolher }: { aoEscolher: (item: Item) => void }) {
  const db = useSQLiteContext();
  const [itens, setItens] = useState<Item[]>([]);
  const [tipo, setTipo] = useState<TipoItem>(ultimoTipo);
  const [pesquisa, setPesquisa] = useState('');
  const t = textos();

  useEffect(() => {
    listarItens(db, { soAtivos: true }).then(setItens).catch(mostrarErro);
  }, [db]);

  function mudarTipo(novo: TipoItem) {
    ultimoTipo = novo;
    setTipo(novo);
  }

  /** Itens das duas categorias que correspondem à pesquisa. */
  const encontrados = useMemo(() => {
    const p = pesquisa.trim().toLocaleLowerCase(t.locale);
    return p ? itens.filter((i) => i.nome.toLocaleLowerCase(t.locale).includes(p)) : itens;
  }, [itens, pesquisa, t.locale]);

  const filtrados = encontrados.filter((i) => i.tipo === tipo);
  const outroTipo: TipoItem = tipo === 'ingrediente' ? 'material' : 'ingrediente';
  const noOutro = encontrados.length - filtrados.length;
  const nomeTipo = { ingrediente: t.catalogo.ingredientes, material: t.catalogo.materiais };

  return (
    <View style={styles.flex}>
      <Stack.Screen options={{ title: t.linhas.escolherItem }} />
      <SegmentedButtons
        value={tipo}
        onValueChange={(v) => mudarTipo(v as TipoItem)}
        style={styles.segmentos}
        buttons={[
          { value: 'ingrediente', label: nomeTipo.ingrediente },
          { value: 'material', label: nomeTipo.material },
        ]}
      />
      <Searchbar
        placeholder={t.comum.pesquisar}
        value={pesquisa}
        onChangeText={setPesquisa}
        autoFocus
        style={styles.pesquisa}
      />
      <FlatList
        key={tipo}
        data={filtrados}
        keyExtractor={(i) => String(i.id)}
        keyboardShouldPersistTaps="handled"
        ItemSeparatorComponent={Divider}
        ListEmptyComponent={
          <View>
            <Text style={styles.vazio}>
              {itens.length === 0 ? t.linhas.catalogoVazio : t.comum.nadaEncontrado}
            </Text>
            {noOutro > 0 ? (
              <Button mode="contained-tonal" onPress={() => mudarTipo(outroTipo)} style={styles.centro}>
                {t.linhas.verNoOutro(noOutro, nomeTipo[outroTipo])}
              </Button>
            ) : null}
          </View>
        }
        renderItem={({ item: i }) => (
          <List.Item
            title={i.nome}
            onPress={() => aoEscolher(i)}
            right={() => <Text style={styles.centro}>{formatarPrecoUnidade(i.preco_unidade_cent, i.unidade)}</Text>}
          />
        )}
      />
    </View>
  );
}

// ---------- Quantidade de um item ----------

interface PropsQuantidade {
  titulo: string;
  nome: string;
  unidade: UnidadeItem;
  precoUnitCent: number;
  /** Texto a seguir ao preço (ex.: "preço no momento em que foi adicionado"). */
  notaPreco?: string;
  /** Linha existente: quantidade na unidade do item e unidade em que foi escrita. */
  inicial?: { quantidade: number; unidadeEntrada: UnidadeEntrada };
  aoGuardar: (quantidadeNaUnidadeDoItem: number, unidadeEntrada: UnidadeEntrada) => Promise<void>;
  aoVoltar?: () => void;
  aoRemover?: () => Promise<void>;
}

export function FormQuantidade(p: PropsQuantidade) {
  const [unidadeEntrada, setUnidadeEntrada] = useState<UnidadeEntrada>(
    p.inicial?.unidadeEntrada ?? unidadeEntradaPorOmissao(p.unidade),
  );
  const [texto, setTexto] = useState(
    p.inicial ? formatarDecimal(deUnidadeItem(p.inicial.quantidade, p.inicial.unidadeEntrada, p.unidade)) : '',
  );
  const [tentou, setTentou] = useState(false);
  const t = textos();

  const q = lerDecimal(texto);
  const valida = q !== null && q > 0;
  const qItem = valida ? paraUnidadeItem(q, unidadeEntrada, p.unidade) : 0;
  const valor = valorLinha({ quantidade: qItem, precoUnitCent: p.precoUnitCent });
  const opcoes = UNIDADES_ENTRADA[p.unidade];

  function guardar() {
    setTentou(true);
    if (valida) {
      executarEVoltar(() => p.aoGuardar(qItem, unidadeEntrada), p.inicial ? t.linhas.guardada : t.linhas.adicionada);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: p.titulo }} />
      <View>
        <Text variant="titleLarge">{p.nome}</Text>
        <Text variant="bodyMedium" style={styles.secundario}>
          {formatarPrecoUnidade(p.precoUnitCent, p.unidade)}
          {p.notaPreco ? ` (${p.notaPreco})` : ''}
        </Text>
      </View>

      {opcoes.length > 1 ? (
        <SegmentedButtons
          value={unidadeEntrada}
          onValueChange={(v) => setUnidadeEntrada(v as UnidadeEntrada)}
          buttons={opcoes.map((u) => ({ value: u, label: simboloUnidade(u) }))}
        />
      ) : null}

      <View>
        <TextInput
          mode="outlined"
          label={t.linhas.quantidadeUsada}
          value={texto}
          onChangeText={setTexto}
          keyboardType="decimal-pad"
          autoFocus
          right={<TextInput.Affix text={simboloUnidade(unidadeEntrada)} />}
          error={tentou && !valida}
          onSubmitEditing={guardar}
        />
        {tentou && !valida ? <HelperText type="error">{t.linhas.quantidadeInvalida}</HelperText> : null}
      </View>

      <Text variant="headlineSmall">= {formatarEuro(valor)}</Text>

      <Button mode="contained" onPress={guardar}>
        {p.inicial ? t.comum.guardar : t.comum.adicionar}
      </Button>
      {p.aoVoltar ? (
        <Button mode="text" onPress={p.aoVoltar}>
          {t.linhas.escolherOutroItem}
        </Button>
      ) : null}
      {p.aoRemover ? <BotaoRemover nome={p.nome} aoRemover={p.aoRemover} /> : null}
    </ScrollView>
  );
}

// ---------- Linha livre ----------

interface PropsLivre {
  titulo: string;
  inicial?: { descricao: string; valorCent: number };
  aoGuardar: (descricao: string, valorCent: number) => Promise<void>;
  aoRemover?: () => Promise<void>;
}

export function FormLivre(p: PropsLivre) {
  const [descricao, setDescricao] = useState(p.inicial?.descricao ?? '');
  const [valor, setValor] = useState(p.inicial ? centParaTexto(p.inicial.valorCent) : '');
  const [tentou, setTentou] = useState(false);
  const t = textos();

  const cent = lerEurosParaCent(valor);
  const erroDescricao = descricao.trim() === '' ? t.linhas.indiqueDescricao : null;
  const erroValor = cent === null || cent < 0 ? t.linhas.valorInvalido(centParaTexto(350)) : null;

  function guardar() {
    setTentou(true);
    if (!erroDescricao && !erroValor) {
      executarEVoltar(
        () => p.aoGuardar(descricao.trim(), cent!),
        p.inicial ? t.linhas.guardada : t.linhas.adicionada,
      );
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: p.titulo }} />
      <Text variant="bodyMedium" style={styles.secundario}>
        {t.linhas.ajudaLivre}
      </Text>
      <View>
        <TextInput
          mode="outlined"
          label={t.linhas.descricao}
          value={descricao}
          onChangeText={setDescricao}
          autoFocus={!p.inicial}
          error={tentou && !!erroDescricao}
        />
        {tentou && erroDescricao ? <HelperText type="error">{erroDescricao}</HelperText> : null}
      </View>
      <View>
        <TextInput
          mode="outlined"
          label={t.linhas.valor}
          value={valor}
          onChangeText={setValor}
          keyboardType="decimal-pad"
          right={<TextInput.Affix text="€" />}
          error={tentou && !!erroValor}
        />
        {tentou && erroValor ? <HelperText type="error">{erroValor}</HelperText> : null}
      </View>
      <Text variant="bodySmall" style={styles.secundario}>
        {t.linhas.notaLivre}
      </Text>
      <Button mode="contained" onPress={guardar}>
        {p.inicial ? t.comum.guardar : t.comum.adicionar}
      </Button>
      {p.aoRemover ? <BotaoRemover nome={descricao || t.linhas.semDescricao} aoRemover={p.aoRemover} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  segmentos: { marginHorizontal: espaco.m, marginTop: espaco.m },
  pesquisa: { margin: espaco.m, marginBottom: espaco.s },
  vazio: { textAlign: 'center', margin: espaco.l, color: tema.colors.onSurfaceVariant },
  centro: { alignSelf: 'center' },
  form: { padding: espaco.m, gap: espaco.m },
  secundario: { color: tema.colors.onSurfaceVariant },
});
