import { describe, expect, test } from 'vitest';
import { makeZip } from '../test/zip-writer';
import { unzip, ZipError } from './zip';

const enc = new TextEncoder();
const dec = new TextDecoder();

describe('lecture ZIP minimale', () => {
  test('entrées stockées roundtrip', async () => {
    const zip = makeZip([
      { name: '3D/3dmodel.model', data: enc.encode('<model/>') },
      { name: '_rels/.rels', data: enc.encode('<Relationships/>') },
    ]);
    const entries = await unzip(zip);
    expect(dec.decode(entries.get('3D/3dmodel.model'))).toBe('<model/>');
    expect(dec.decode(entries.get('_rels/.rels'))).toBe('<Relationships/>');
  });

  test('entrées déflates roundtrip', async () => {
    const data = enc.encode('contenu '.repeat(500));
    const zip = makeZip([{ name: 'a.bin', data }], { deflate: true });
    const entries = await unzip(zip);
    expect([...entries.get('a.bin')!]).toEqual([...data]);
  });

  test('commentaire de fin toléré', async () => {
    const zip = makeZip([{ name: 'a', data: enc.encode('x') }], { comment: 'un commentaire' });
    expect(dec.decode((await unzip(zip)).get('a'))).toBe('x');
  });

  test('dossiers ignorés', async () => {
    const zip = makeZip([{ name: '3D/', data: new Uint8Array(0) }, { name: '3D/a', data: enc.encode('x') }]);
    const entries = await unzip(zip);
    expect(entries.has('3D/')).toBe(false);
    expect(dec.decode(entries.get('3D/a'))).toBe('x');
  });

  test('archive invalide → ZipError', async () => {
    await expect(unzip(enc.encode('pas un zip'))).rejects.toBeInstanceOf(ZipError);
    await expect(unzip(new Uint8Array(0))).rejects.toBeInstanceOf(ZipError);
  });
});
