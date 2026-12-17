import { storyAuthor } from '../../data/projectCredits';
import type { ReaderLocale } from '../../i18n/locales';
import { readerText } from '../../i18n/messages';

// Site público indicado pelo repositório. Nunca copiar host ou query da aba.
export const publicOrigin = 'https://custode-delta.vercel.app';

function estimatedWeight(text: string) {
  // Limite conservador sem twitter-text: contar componentes de emojis separadamente.
  // Reservar pelo menos 23 para cada possível domínio, inclusive sem protocolo;
  // falsos positivos apenas antecipam o aviso, sem bloquear o intent.
  let weight = 0;
  for (const token of text.split(/(\s+)/u)) {
    let tokenWeight = 0;
    for (const char of token) {
      const cp = char.codePointAt(0)!;
      tokenWeight += cp <= 0x10ff || (cp >= 0x2000 && cp <= 0x200d)
        || (cp >= 0x2010 && cp <= 0x201f) || (cp >= 0x2032 && cp <= 0x2037) ? 1 : 2;
    }
    // Preservar também o peso da pontuação/texto adjacente ao possível link.
    const domains = token.match(/[\p{L}\p{N}-]+\.[\p{L}]{2,}/gu) ?? [];
    for (const domain of domains) tokenWeight += Math.max(0, 23 - Array.from(domain).length);
    weight += tokenWeight;
  }
  return weight;
}

export function composeExcerpt(text: string, number: number, locale: ReaderLocale) {
  const url = new URL('/capitulo/' + number, publicOrigin);
  url.searchParams.set('lang', locale);
  const credit = 'Custode — ' + storyAuthor.name + ' · ' + readerText(locale, 'Capítulo {number}', { number });
  const post = `“${text}”\n\n${credit}`;
  const copy = post + '\n' + url.href;
  // Separador antes do link + peso t.co da URL canônica.
  // Atalho apenas para entradas grandes: a estimativa abaixo nunca atribui
  // menos de uma unidade por ponto de código NFC (até duas unidades UTF-16).
  const normalized = post.normalize('NFC');
  const exceedsStandardLimit = normalized.length > 2 * 280 || estimatedWeight(normalized) + 1 + 23 > 280;
  const intent = new URL('https://twitter.com/intent/tweet');
  intent.searchParams.set('text', post);
  intent.searchParams.set('url', url.href);
  return { copy, intent: intent.href, exceedsStandardLimit };
}
