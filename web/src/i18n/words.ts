import { msg, t } from './index';

/** Single words the server sends as a state, kind or role, and that people see. */
export const WIRE_WORDS = [
  msg('running'),
  msg('done'),
  msg('ok'),
  msg('quiet'),
  msg('failed'),
  msg('denied'),
  msg('refused'),
  msg('cancelled'),
  msg('skipped'),
  msg('missed'),
  msg('limit'),
  msg('pending'),
  msg('in progress'),
  msg('completed'),
  msg('asking'),
  msg('saved'),
  msg('sent'),
  msg('answered'),
  msg('expired'),
  msg('not now'),
  msg('password'),
  msg('key'),
  msg('card'),
  msg('note'),
  msg('tool'),
  msg('secret'),
  msg('approval'),
  msg('browser'),
  msg('routine'),
  msg('agent'),
  msg('owner'),
  msg('admin'),
  msg('member'),
  msg('web'),
  msg('phone'),
  msg('desktop'),
  msg('day'),
  msg('week'),
  msg('month'),
];

/** Shows such a word in the chosen language. A word we do not know stays as the server sent it. */
export function word(value: string | undefined | null): string {
  return value ? t(value.replace(/_/g, ' ')) : '';
}

/** The names of the thread colors, read out by screen readers. */
export const COLOR_WORDS = [
  msg('apricot'),
  msg('mint'),
  msg('periwinkle'),
  msg('gold'),
  msg('coral'),
  msg('sky'),
  msg('lavender'),
  msg('teal'),
  msg('pink'),
  msg('moss'),
  msg('plum'),
  msg('grey'),
];
