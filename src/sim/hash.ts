/** FNV-1a over the exact bits of numbers, so two runs match only if every float matches. */
export function createHasher() {
  const view = new DataView(new ArrayBuffer(8));
  let h = 0x811c9dc5;
  const byte = (b: number) => {
    h = Math.imul(h ^ b, 0x01000193);
  };
  return {
    num(v: number) {
      view.setFloat64(0, v);
      for (let i = 0; i < 8; i++) byte(view.getUint8(i));
    },
    value: () => h >>> 0,
  };
}
