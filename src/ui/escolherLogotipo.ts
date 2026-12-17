import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { textos } from '@/i18n';
import { dataUriLogotipo, formatoLogotipo, LADO_MAX_LOGOTIPO } from '@/pdf/logotipo';

/**
 * Abre a galeria e devolve a imagem escolhida, reduzida e pronta a guardar em
 * `definicoes.logotipo`, ou `null` se cancelar. Não precisa de permissões: o seletor do Android
 * só dá acesso à imagem escolhida.
 */
export async function escolherLogotipo(): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
  if (r.canceled) return null;
  const { uri, mimeType } = r.assets[0];
  const formato = formatoLogotipo(mimeType);

  let base64: string | undefined;
  try {
    // Os limites só reduzem: uma imagem mais pequena fica como está.
    const contexto = ImageManipulator.manipulate(uri, {
      maxWidth: LADO_MAX_LOGOTIPO,
      maxHeight: LADO_MAX_LOGOTIPO,
    });
    const imagem = await contexto.renderAsync();
    ({ base64 } = await imagem.saveAsync({
      format: formato === 'png' ? SaveFormat.PNG : SaveFormat.JPEG,
      compress: 0.9,
      base64: true,
    }));
    contexto.release();
    imagem.release();
  } catch {
    base64 = undefined;
  }
  if (!base64) throw new Error(textos().definicoes.logotipoInvalido);
  return dataUriLogotipo(formato, base64);
}
