// Hashing helpers. Pure JS (node-forge) so there's no native dependency — modules never import
// node-forge directly; they use these via @core/security.
import forge from 'node-forge';

/** Hex MD5 digest of a string. Used to build the push-device id (see @core/push). */
export const md5Hex = (input: string): string =>
  forge.md.md5.create().update(input).digest().toHex();
