/// <reference lib="es2022.intl" />
import { storyAuthor } from '../../data/projectCredits';
import { readerText } from '../../i18n/messages';
import type { ReaderLocale } from '../../i18n/locales';
import { publicOrigin } from './shareText';
import trevoFolhas from './trevo-folhas.svg';

export interface CardExcerpt { text: string; chapter: number; locale: ReaderLocale }
const serif = 'Georgia, "Times New Roman", serif';
const quoteFont = '116px ' + serif;
const quoteGap = 16;
const closingGap = 8;
const sans = '"Custode Reading DM Sans", sans-serif';
export const cardStyles = {
  editorial: { label: 'Editorial', paper: '#faf5ea', ink: '#243d30', detail: '#58715a', rule: '#bfcaaf', font: serif, frame: true, stripes: false },
  ivy: { label: 'English Ivy', paper: '#20392d', ink: '#fff9ec', detail: '#d0dec5', rule: '#718d76', font: serif, frame: true, stripes: false },
  tailoring: { label: 'Alfaiataria', paper: '#ede7d8', ink: '#293d32', detail: '#536651', rule: '#bac1ac', font: serif, frame: false, stripes: true },
  minimal: { label: 'Minimalista', paper: '#fafaf6', ink: '#222d26', detail: '#4b6351', rule: '#d2d8cd', font: sans, frame: false, stripes: false },
} as const;
export const cardFormats = { adaptive: 'Adaptável', square: 'Quadrado (1:1)', portrait: 'Retrato (4:5)' } as const;
export interface CardOptions { style: keyof typeof cardStyles; format: keyof typeof cardFormats; spoiler: boolean }
const width = 1080;
const margin = 90;
// Até 4,42 MP (~16,9 MiB RGBA por superfície); mede em 1×1 antes de alocar.
// Reserva fixa para marca e créditos. Nunca encolher a fonte para caber.
const maxHeight = 4096;
const tooTall = 'O trecho excede o tamanho seguro da imagem. Selecione um trecho menor.';
const fixedOverflow = 'O texto não cabe neste formato. Experimente o formato adaptável.';
export class CardLayoutError extends Error {}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxLines: number, overflow: string, locale: ReaderLocale) {
  const lines: string[] = [];
  const fits = (s: string) => ctx.measureText(s).width <= width - 2 * margin;
  function push(line: string) {
    if (lines.length >= maxLines) throw new CardLayoutError(overflow);
    lines.push(line);
  }
  for (const paragraph of text.split(/\r\n|[\n\r\u2028\u2029]/u)) {
    let line = '';
    for (const token of paragraph.match(/\s+|\S+/gu) ?? []) {
      if (fits(line + token)) { line += token; continue; }
      if (line) push(line);
      line = token;
      if (fits(line)) continue;
      // Não recorrer a unidades UTF-16 em navegadores sem segmentação segura.
      if (!Intl.Segmenter) throw new CardLayoutError('Este navegador não consegue dividir uma palavra longa com segurança.');
      line = '';
      for (const { segment } of new Intl.Segmenter(locale, { granularity: 'grapheme' }).segment(token)) {
        if (!fits(segment)) throw new CardLayoutError(tooTall);
        if (line && !fits(line + segment)) { push(line); line = ''; }
        line += segment;
      }
    }
    push(line);
  }
  return lines;
}


export async function generateCard(excerpt: CardExcerpt, options: CardOptions, signal: AbortSignal): Promise<Blob> {
  const theme = cardStyles[options.style];
  const fixedHeight = { adaptive: 0, square: width, portrait: 1350 }[options.format];
  const limit = fixedHeight || maxHeight;
  const furniture = 320;
  // Limite adicional para medição (inclusive sequências Unicode sem largura).
  if (excerpt.text.length > 64000) throw new CardLayoutError(tooTall);
  const logo = new Image();
  logo.src = trevoFolhas;
  const preferredSize = { adaptive: 43, square: 54, portrait: 60 }[options.format];
  await Promise.all([logo.decode(), document.fonts.load('26px ' + sans),
    document.fonts.load(preferredSize + 'px ' + theme.font), document.fonts.load(quoteFont, '“”')]);
  signal.throwIfAborted();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Canvas');
  ctx.font = quoteFont;
  const opening = ctx.measureText('“');
  const closing = ctx.measureText('”');
  const aboveText = opening.actualBoundingBoxAscent + opening.actualBoundingBoxDescent + quoteGap;
  const belowText = closing.actualBoundingBoxAscent + closing.actualBoundingBoxDescent + closingGap;
  const reserved = furniture + aboveText + belowText;
  function layout(size: number) {
    const leading = Math.round(size * 1.37);
    const bodyFont = size + 'px ' + theme.font;
    ctx!.font = bodyFont;
    const lines = wrap(ctx!, excerpt.text, Math.floor((limit - reserved) / leading),
      fixedHeight ? fixedOverflow : tooTall, excerpt.locale);
    return { fontSize: size, leading, bodyFont, lines };
  }
  let measured;
  try {
    measured = layout(preferredSize);
  } catch (error) {
    if (!fixedHeight || !(error instanceof CardLayoutError) || error.message !== fixedOverflow) throw error;
    // Manter a capacidade anterior dos formatos fixos, sem reduzir a fonte indefinidamente.
    measured = layout(options.format === 'square' ? 50 : 54);
  }
  const { fontSize, leading, bodyFont, lines } = measured;
  const textHeight = lines.length * leading;
  const height = fixedHeight || Math.max(600, reserved + textHeight);
  canvas.width = width;
  canvas.height = height;
  try {
    ctx.fillStyle = theme.paper;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = theme.rule;
    ctx.lineWidth = 2;
    if (theme.frame) ctx.strokeRect(30, 30, width - 60, height - 60);
    if (theme.stripes) {
      for (let x = 10; x < 52; x += 8) {
        ctx.fillStyle = theme.rule;
        ctx.fillRect(x, 0, 2, height);
        ctx.fillRect(width - x, 0, 2, height);
      }
    }
    if (options.style === 'ivy') {
      ctx.fillStyle = '#e3ebda';
      ctx.beginPath();
      ctx.arc(margin + 26, 92, 35, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.drawImage(logo, margin + 5, 71, 42, 42);
    ctx.fillStyle = theme.ink;
    ctx.font = '48px ' + serif;
    ctx.fillText('Custode', margin + 80, 111);
    const blockTop = (height - aboveText - textHeight - belowText) / 2;
    const textTop = blockTop + aboveText;
    const firstBaseline = textTop + fontSize + 3;
    if (options.spoiler) {
      const label = readerText(excerpt.locale, 'Contém spoiler');
      const top = 68;
      ctx.font = '28px ' + sans;
      const iconSize = 24;
      const iconGap = 8;
      const labelMetrics = ctx.measureText(label);
      const badgeWidth = Math.ceil(labelMetrics.width) + iconSize + iconGap + 40;
      const left = width - margin - badgeWidth;
      ctx.fillStyle = theme.detail;
      ctx.beginPath();
      ctx.roundRect(left, top, badgeWidth, 48, 12);
      ctx.fill();
      ctx.fillStyle = theme.paper;
      const labelBaseline = top + (48 + labelMetrics.actualBoundingBoxAscent - labelMetrics.actualBoundingBoxDescent) / 2;
      ctx.save();
      // A base do triângulo está em y=22, com mais 1 px de traço.
      ctx.translate(left + 20, labelBaseline - 23);
      ctx.strokeStyle = theme.paper;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(12, 2);
      ctx.lineTo(23, 22);
      ctx.lineTo(1, 22);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12, 9);
      ctx.lineTo(12, 14);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, 18, 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillText(label, left + 20 + iconSize + iconGap, labelBaseline);
    }
    ctx.textAlign = 'left';
    ctx.font = bodyFont;
    const lineStarts = lines.map(line => (width - ctx.measureText(line.trimEnd()).width) / 2);
    const firstVisible = lines.findIndex(line => line.trim());
    ctx.font = quoteFont;
    ctx.fillStyle = theme.detail;
    ctx.fillText('“', lineStarts[Math.max(0, firstVisible)] + opening.actualBoundingBoxLeft, blockTop + opening.actualBoundingBoxAscent);
    ctx.fillStyle = theme.ink;
    ctx.font = bodyFont;
    lines.forEach((line, i) => ctx.fillText(line, lineStarts[i], firstBaseline + i * leading));
    // Uma quebra ou espaço final da seleção não deve afastar a aspa da última palavra.
    let last = lines.length - 1;
    while (last > 0 && !lines[last].trim()) last--;
    const lastInk = ctx.measureText(lines[last].trimEnd());
    const endX = lineStarts[last] + lastInk.actualBoundingBoxRight;
    const bottom = firstBaseline + last * leading + lastInk.actualBoundingBoxDescent;
    ctx.font = quoteFont;
    ctx.fillStyle = theme.detail;
    ctx.fillText('”', Math.min(endX + closingGap + closing.actualBoundingBoxLeft, width - margin - closing.actualBoundingBoxRight),
      bottom + closingGap + closing.actualBoundingBoxAscent);
    ctx.fillStyle = theme.rule;
    ctx.fillRect(margin, height - 137, width - 2 * margin, 2);
    ctx.fillStyle = theme.detail;
    ctx.font = '29px ' + sans;
    ctx.fillText(storyAuthor.name + '  ·  ' + readerText(excerpt.locale, 'Capítulo {number}', { number: excerpt.chapter }), margin, height - 81);
    ctx.textAlign = 'right';
    ctx.font = '24px ' + sans;
    ctx.fillText(new URL(publicOrigin).host, width - margin, height - 81);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob =>
      blob?.size ? resolve(blob) : reject(Error('PNG')), 'image/png'));
  } finally {
    canvas.width = canvas.height = 1;
  }
}
