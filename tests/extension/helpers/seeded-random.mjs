export function seededRandom(seed) {
  let state = seed >>> 0;
  function integer(limit) {
    state = (state + 0x6d2b79f5) >>> 0;
    let bits = Math.imul(state ^ (state >>> 15), state | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return Math.floor(((bits ^ (bits >>> 14)) >>> 0) / 2 ** 32 * limit);
  }
  return {
    integer,
    pick: values => values[integer(values.length)]
  };
}
