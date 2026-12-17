import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';

import { textos } from '@/i18n';
import { mostrarErro } from '@/ui/confirmar';
import { escolherLogotipo } from '@/ui/escolherLogotipo';
import { espaco, tema } from '@/ui/theme';

/** Logótipo do PDF: pré-visualização sobre branco (como no papel) e botões de escolher e remover. */
export function CampoLogotipo({ valor, aoMudar }: { valor: string; aoMudar: (logotipo: string) => void }) {
  const t = textos().definicoes;
  const [aEscolher, setAEscolher] = useState(false);

  async function escolher() {
    setAEscolher(true);
    try {
      const novo = await escolherLogotipo();
      if (novo) aoMudar(novo);
    } catch (e) {
      mostrarErro(e);
    } finally {
      setAEscolher(false);
    }
  }

  return (
    <View style={styles.grupo}>
      <Text variant="titleSmall">{t.logotipo}</Text>
      <Text variant="bodySmall" style={styles.secundario}>
        {t.ajudaLogotipo}
      </Text>
      {valor ? (
        <View style={styles.papel}>
          <Image
            source={{ uri: valor }}
            style={styles.imagem}
            resizeMode="contain"
            accessible
            accessibilityLabel={t.logotipo}
            accessibilityIgnoresInvertColors
          />
        </View>
      ) : null}
      <View style={styles.botoes}>
        <Button mode="outlined" icon="image-outline" onPress={escolher} loading={aEscolher} disabled={aEscolher}>
          {valor ? t.trocarLogotipo : t.escolherLogotipo}
        </Button>
        {valor ? (
          <Button mode="text" icon="close" onPress={() => aoMudar('')} disabled={aEscolher}>
            {textos().comum.remover}
          </Button>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grupo: { gap: espaco.s },
  secundario: { color: tema.colors.onSurfaceVariant },
  papel: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: tema.colors.outlineVariant,
    padding: espaco.m,
  },
  imagem: { width: '100%', height: 120 },
  botoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco.s },
});
