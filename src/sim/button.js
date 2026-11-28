export function createButtonLatch() {
  let prevLevel = false;
  let queue = [];

  function push(edge) {
    queue.push(edge);
    while (queue.length > 8) {
      queue.shift();
      if (queue.length) queue.shift();
    }
  }

  return {
    pushEdge(edge) {
      if (edge !== 'DOWN' && edge !== 'UP') return false;
      push(edge);
      prevLevel = edge === 'DOWN';
      return true;
    },
    consume() {
      return queue.length ? queue.shift() : null;
    },
    peek() {
      return queue.length ? queue[0] : null;
    },
    clear(level = false) {
      queue = [];
      prevLevel = Boolean(level);
    },
    get length() {
      return queue.length;
    },
    get prevLevel() {
      return prevLevel;
    },
    snapshot() {
      return { prevLevel, queue: [...queue] };
    },
  };
}
