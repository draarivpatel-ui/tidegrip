import { bootGame } from '../boot.js';
import {
  createBotEdgeProvider,
  createDebugController,
  installHarnessStatus,
  installDebugHooks,
} from './debug.js';

const params = new URLSearchParams(window.location.search);
const botControl = createBotEdgeProvider();
let runtime = null;

await bootGame({
  seed: Number.parseInt(params.get('seed') ?? '', 10) || undefined,
  reducedMotion: params.get('reduced') === '1',
  edgeProvider: (game) => botControl.edge(game),
  onRuntime: (internalRuntime) => {
    runtime = internalRuntime;
  },
});

if (!runtime) {
  throw new Error('local runtime was not exposed');
}

const controller = createDebugController(runtime, botControl);

if (params.get('zone')) {
  const zone = Math.max(1, Math.min(5, Number.parseInt(params.get('zone'), 10) || 1));
  controller.startAt(zone);
}
if (params.get('bot')) {
  controller.bot(params.get('bot'));
}

installHarnessStatus(() => ({
  ready: controller.ready(),
  frames: controller.frames(),
  state: controller.state().mode,
  zone: controller.state().zone,
  heightM: controller.state().heightM,
}));

installDebugHooks(params.get('debug') === '1', {
  seed: controller.seed,
  state: controller.state,
  events: controller.events,
  startAt: controller.startAt,
  bot: controller.bot,
  pauseInfo: controller.pauseInfo,
  forceHide: controller.forceHide,
  audioState: controller.audioState,
  forceGameOver: controller.forceGameOver,
});
