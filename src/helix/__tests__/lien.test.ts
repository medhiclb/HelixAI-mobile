import {adresseValide, estLienHelix, lireLien} from '../lien';

const E = 'a'.repeat(64);
const lien = (p: string) => `helixai://relier#${p}`;
const BON = `v=1&c=ABCD-EFGH-JKMN-PQRS&n=Mac%20de%20Zo%C3%A9&e=${E}&a=https%3A%2F%2Fhelix.local%3A8443&a=https%3A%2F%2F192.168.1.4%3A8443`;

describe('le lien du QR code', () => {
  it('se lit en entier, adresses dans leur ordre', () => {
    expect(lireLien(`  ${lien(BON)}\n`)).toEqual({
      ok: true,
      lien: {
        code: 'ABCD-EFGH-JKMN-PQRS',
        machine: 'Mac de Zoé',
        empreinte: E,
        adresses: ['https://helix.local:8443', 'https://192.168.1.4:8443'],
      },
    });
  });

  it('sans empreinte, le certificat devra être reconnu par le système', () => {
    const lu = lireLien(lien('v=1&c=ABCD-EFGH-JKMN-PQRS&n=x&a=https://h.test'));
    expect(lu.ok && lu.lien.empreinte).toBeNull();
  });

  it.each([
    ['pas-un-lien', 'https://exemple.test/#' + BON],
    ['pas-un-lien', 'helixai://autre#' + BON],
    ['pas-un-lien', lien('v=1&c=%E0%A4%A')],
    ['pas-un-lien', lien(BON + '&n=' + 'x'.repeat(4000))],
    ['version', lien(BON.replace('v=1', 'v=2'))],
    ['code', lien(BON.replace('ABCD-', ''))],
    // Une empreinte illisible ne vaut pas « pas d'empreinte ».
    ['empreinte', lien(BON.replace(E, 'a'.repeat(63)))],
    ['empreinte', lien(BON.replace(E, ''))],
    ['adresse', lien(BON.replace(/&a=.*/, ''))],
    ['adresse', lien(BON + '&a=http%3A%2F%2F192.168.1.5')],
    [
      'adresse',
      lien(BON + '&a=https://1.test&a=https://2.test&a=https://3.test'),
    ],
  ])('refuse (%s) %s', (raison, texte) => {
    expect(lireLien(texte)).toEqual({ok: false, raison});
  });

  it('nettoie le nom de la machine, qui s’affiche', () => {
    const lu = lireLien(
      lien(
        BON.replace(
          /n=[^&]*/,
          `n=${encodeURIComponent('Mac\u202e\n' + 'x'.repeat(90))}`,
        ),
      ),
    );
    expect(lu.ok && lu.lien.machine).toMatch(/^Mac {2}x{35}$/);
  });

  it.each([
    ['https://Helix.Local:8443/', 'https://helix.local:8443'],
    ['https://[fd7a::1]:8443', 'https://[fd7a::1]:8443'],
    ['http://127.0.0.1:4100', 'http://127.0.0.1:4100'],
    ['http://192.168.1.4', null],
    ['https://moi@pirate.test', null],
    ['https://h.test/chemin', null],
    ['https://h.test:99999', null],
    ['javascript:alert(1)', null],
  ])('adresse %s', (brute, attendue) => {
    expect(adresseValide(brute)).toBe(attendue);
  });

  it('reconnaît un lien de Helix, bon ou mauvais', () => {
    expect(estLienHelix('helixai://relier#rien')).toBe(true);
    expect(estLienHelix('helixai://chat?palId=1')).toBe(false);
    expect(estLienHelix(null)).toBe(false);
  });
});
