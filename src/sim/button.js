export function createButtonLatch() {
  let prevLevel = false;
  let queue = [];
  let swallowUps = 0;

  function push(edge) {
    queue.push(edge);
    while (queue.length > 8) {
      queue.shift();
      if (queue.length) queue.shift();
    }
  }

  return {
    latch({ level, anyPressed = false, anyReleased = false }) {
      level = Boolean(level);
      if (level !== prevLevel) {
        const edge = level ? 'DOWN' : 'UP';
        if (!(edge === 'UP' && swallowUps > 0)) {
          push(edge);
        } else {
          swallowUps -= 1;
        }
      } else if (anyPressed && anyReleased) {
        const edges = level ? ['UP', 'DOWN'] : ['DOWN', 'UP'];
        for (const edge of edges) {
          if (!(edge === 'UP' && swallowUps > 0)) {
            push(edge);
          } else {
            swallowUps -= 1;
          }
        }
      }
      prevLevel = level;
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
    swallowNextUp() {
      swallowUps += 1;
    },
    get length() {
      return queue.length;
    },
    get prevLevel() {
      return prevLevel;
    },
    snapshot() {
      return { prevLevel, queue: [...queue], swallowUps };
    },
  };
}
